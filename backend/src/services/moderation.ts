// Random Vibz Backend - Automated Multi-Report Moderation & Sanitization Helpers
import crypto from 'crypto';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

export const AUTO_SUSPEND_REPORT_THRESHOLD = 3;
export const REPORT_LOOKBACK_HOURS = 24;
export const TEMP_BAN_COOLDOWN_SECONDS = 86400;
export const REPORT_COOLDOWN_PREFIX = 'user:report_cooldown';
export const IP_COOLDOWN_PREFIX = 'ip:report_cooldown';
export const CHAT_STRIKE_PREFIX = 'user:mod_strikes';

const BLOCKED_CHAT_PATTERNS: RegExp[] = [
  /\b(kill\s*your\s*self|kys|i\s*will\s*kill\s*you|murder\s*you|rape\s*you)\b/i,
  /\b(nigg(?:er|a)s?|fagg?(?:ot)?s?|chink|kike|spic|wetback|tranny)\b/i,
  /\b(send\s*nudes|show\s*boobs|show\s*dick|show\s*pussy|cum\s*on\s*cam|masterbat|porn\s*link|onlyfans\.com)\b/i,
  /\b(whore|slut|bitch|cunt|motherfucker)\b/i,
];

function normalizeForModeration(input: string): string {
  return input
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/([a-z])\1{2,}/g, '$1$1')
    .replace(/[^\p{L}\p{N}\s.]/gu, ' ');
}

export function moderateChatMessage(input: string): {
  allowed: boolean;
  reason?: string;
  severity?: 'warning' | 'severe';
} {
  const clean = sanitizeChatText(input);
  if (!clean) {
    return { allowed: false, reason: 'Empty message' };
  }

  const normalized = normalizeForModeration(clean);
  for (const pattern of BLOCKED_CHAT_PATTERNS) {
    if (pattern.test(clean) || pattern.test(normalized)) {
      const isSevere = /kill|murder|rape|nigg|fagg|kike/.test(normalized);
      return {
        allowed: false,
        severity: isSevere ? 'severe' : 'warning',
        reason:
          'Message blocked by RandomVibz safety rules: hate speech, harassment, explicit solicitation, and threats are not allowed.',
      };
    }
  }

  return { allowed: true };
}

export async function recordModerationStrike(
  redis: Redis | undefined | null,
  userId: string,
  ipHash?: string | null,
  severity: 'warning' | 'severe' = 'warning'
): Promise<{ strikes: number; tempBanned: boolean }> {
  if (!redis || typeof redis.incr !== 'function') {
    return { strikes: severity === 'severe' ? 3 : 1, tempBanned: severity === 'severe' };
  }
  try {
    const key = `${CHAT_STRIKE_PREFIX}:${userId}`;
    const strikes = severity === 'severe' ? await redis.incrby?.(key, 3) ?? (await redis.incr(key)) : await redis.incr(key);
    if (strikes <= 3) {
      await redis.expire?.(key, 3600);
    }
    const tempBanned = strikes >= 3;
    if (tempBanned) {
      await redis.set(`${REPORT_COOLDOWN_PREFIX}:${userId}`, '1', 'EX', TEMP_BAN_COOLDOWN_SECONDS);
      if (ipHash) {
        await redis.set(`${IP_COOLDOWN_PREFIX}:${ipHash}`, '1', 'EX', TEMP_BAN_COOLDOWN_SECONDS);
      }
    }
    return { strikes, tempBanned };
  } catch {
    return { strikes: 1, tempBanned: false };
  }
}

export function sanitizeChatText(input: string): string {
  // Strip unsafe control & HTML angle characters while preserving emojis & Unicode scripts.
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[<>]/g, '').trim();
}

export function sanitizeVibeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F<>"'`&]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 32);
}

export function sanitizeDisplayName(raw: string): string {
  return raw
    .trim()
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F<>"'`&]/g, '')
    .slice(0, 50);
}

export function hashIpAddress(ip?: string | null): string | null {
  const clean = ip?.trim();
  if (!clean) return null;
  return crypto
    .createHmac('sha256', config.JWT_SECRET)
    .update(clean)
    .digest('hex')
    .slice(0, 32);
}

export async function isUserTempBanned(
  redis: Redis | undefined | null,
  userId: string,
  ipHash?: string | null
): Promise<boolean> {
  if (!redis || typeof redis.get !== 'function') return false;
  try {
    const val = await redis.get(`${REPORT_COOLDOWN_PREFIX}:${userId}`);
    if (val === '1') return true;
    if (ipHash) {
      const ipVal = await redis.get(`${IP_COOLDOWN_PREFIX}:${ipHash}`);
      if (ipVal === '1') return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Evaluates recent distinct reporters against a target user and triggers a temporary
 * safety suspension + Redis user/IP cooldown if abuse thresholds are crossed.
 */
export async function evaluateReportThreshold(
  prisma: PrismaClient,
  targetUserId: string,
  redis?: Redis | null,
  targetIpHash?: string | null
): Promise<{ autoSuspended: boolean; uniqueReporters: number }> {
  if (!prisma.report?.findMany || !prisma.user?.update) {
    return { autoSuspended: false, uniqueReporters: 0 };
  }

  try {
    const windowStart = new Date(Date.now() - REPORT_LOOKBACK_HOURS * 60 * 60 * 1000);
    const recentReports = await prisma.report.findMany({
      where: {
        reportedId: targetUserId,
        createdAt: { gte: windowStart },
      },
      select: { reporterId: true, ipHash: true },
    });

    const uniqueReporters = new Set(recentReports.map((r) => r.reporterId)).size;
    if (uniqueReporters >= AUTO_SUSPEND_REPORT_THRESHOLD) {
      await prisma.user.update({
        where: { id: targetUserId },
        data: {
          isSuspended: true,
          suspendedAt: new Date(),
          suspendedReason: 'AUTO_MODERATION_COOLDOWN',
        },
      });

      if (redis && typeof redis.set === 'function') {
        await redis
          .set(`${REPORT_COOLDOWN_PREFIX}:${targetUserId}`, '1', 'EX', TEMP_BAN_COOLDOWN_SECONDS)
          .catch(() => {});
        if (targetIpHash) {
          await redis
            .set(`${IP_COOLDOWN_PREFIX}:${targetIpHash}`, '1', 'EX', TEMP_BAN_COOLDOWN_SECONDS)
            .catch(() => {});
        }
      }

      await prisma.systemLog?.create?.({
        data: {
          level: 'WARN',
          source: 'auto-moderation',
          message: `Auto-suspended user after ${uniqueReporters} distinct reports in ${REPORT_LOOKBACK_HOURS}h`,
          context: { targetUserId, uniqueReporters },
        },
      });

      logger.warn({ targetUserId, uniqueReporters }, 'Auto-moderation cooldown applied');
      return { autoSuspended: true, uniqueReporters };
    }

    return { autoSuspended: false, uniqueReporters };
  } catch (err) {
    logger.warn({ err, targetUserId }, 'Failed evaluating multi-report threshold');
    return { autoSuspended: false, uniqueReporters: 0 };
  }
}

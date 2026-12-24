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

/**
 * Strip unsafe control & HTML angle characters from chat text while preserving emojis & Unicode scripts.
 */
export function sanitizeChatText(input: string): string {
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

export async function isUserTempBanned(redis: Redis | undefined | null, userId: string): Promise<boolean> {
  if (!redis || typeof redis.get !== 'function') return false;
  try {
    const val = await redis.get(`${REPORT_COOLDOWN_PREFIX}:${userId}`);
    return val === '1';
  } catch {
    return false;
  }
}

/**
 * Evaluates recent distinct reporters against a target user and triggers a temporary
 * safety suspension + Redis cooldown if abuse thresholds are crossed.
 */
export async function evaluateReportThreshold(
  prisma: PrismaClient,
  targetUserId: string,
  redis?: Redis | null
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
      select: { reporterId: true },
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

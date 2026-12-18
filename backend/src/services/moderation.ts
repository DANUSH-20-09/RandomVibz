// Random Vibz Backend - Automated Multi-Report Moderation & Sanitization Helpers
import type { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger.js';

export const AUTO_SUSPEND_REPORT_THRESHOLD = 3;
export const REPORT_LOOKBACK_HOURS = 24;

/**
 * Strip unsafe control characters from chat text while preserving emojis, Unicode scripts, and newlines.
 */
export function sanitizeChatText(input: string): string {
  // Remove ASCII C0/DEL control bytes except newline and tab
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

/**
 * Evaluates recent distinct reporters against a target user and triggers a temporary
 * safety suspension if abuse thresholds are crossed.
 */
export async function evaluateReportThreshold(
  prisma: PrismaClient,
  targetUserId: string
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

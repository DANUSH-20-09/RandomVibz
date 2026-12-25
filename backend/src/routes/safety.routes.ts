// Random Vibz Backend - Safety, Blocking, Reporting & Contact Routes
import { FastifyInstance } from 'fastify';
import {
  ReportUserSchema,
  BlockUserSchema,
  ContactSubmissionSchema,
  type ReportUserInput,
  type BlockUserInput,
  type ContactSubmissionInput,
} from '@randomvibz/shared';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { evaluateReportThreshold, hashIpAddress } from '../services/moderation.js';
import { consumeRateLimit } from '../utils/rate-limiter.js';

export async function registerSafetyRoutes(app: FastifyInstance) {
  // Report user
  app.post<{ Body: ReportUserInput }>(
    '/api/safety/report',
    {
      preHandler: authenticate,
      schema: { body: ReportUserSchema },
    },
    async (request, reply) => {
      const reporterId = request.user!.sub;
      const { targetId, reason, description } = request.body;

      const rate = await consumeRateLimit({
        redis: app.redis,
        key: `report:${reporterId}`,
        max: 10,
        windowSeconds: 3600,
      });
      if (!rate.allowed) {
        return reply.status(429).send({
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many reports submitted recently. Please try again later.',
          },
        });
      }

      if (reporterId === targetId) {
        return reply.status(400).send({
          success: false,
          error: { code: 'SELF_REPORT', message: 'Cannot report yourself' },
        });
      }

      const targetIpHash = hashIpAddress(request.ip);
      const report = await app.prisma.report.create({
        data: {
          reporterId,
          reportedId: targetId,
          reason,
          description,
          ipHash: targetIpHash,
        },
      });

      const modResult = await evaluateReportThreshold(app.prisma, targetId, app.redis);

      await app.prisma.systemLog.create({
        data: {
          level: 'WARN',
          source: 'safety',
          message: `User report filed (${reason})`,
          context: {
            reportId: report.id,
            reporterId,
            reportedId: targetId,
            autoSuspended: modResult.autoSuspended,
          },
        },
      });

      return { success: true, data: { reportId: report.id, autoSuspended: modResult.autoSuspended } };
    }
  );

  // Block user (DB + Redis + terminate active shared session if any)
  app.post<{ Body: BlockUserInput }>(
    '/api/safety/block',
    {
      preHandler: authenticate,
      schema: { body: BlockUserSchema },
    },
    async (request, reply) => {
      const blockerId = request.user!.sub;
      const { targetId } = request.body;

      if (blockerId === targetId) {
        return reply.status(400).send({
          success: false,
          error: { code: 'SELF_BLOCK', message: 'Cannot block yourself' },
        });
      }

      await app.prisma.block
        .create({ data: { blockerId, blockedId: targetId } })
        .catch(() => {});

      await Promise.all([
        app.redis.sadd(`user:blocked:${blockerId}`, targetId),
        app.redis.sadd(`user:blocked_by:${targetId}`, blockerId),
      ]);

      return { success: true, data: { message: 'User blocked' } };
    }
  );

  // Unblock user
  app.delete('/api/safety/block/:targetId', { preHandler: authenticate }, async (request) => {
    const blockerId = request.user!.sub;
    const { targetId } = request.params as { targetId: string };

    await app.prisma.block.deleteMany({
      where: { blockerId, blockedId: targetId },
    });

    await Promise.all([
      app.redis.srem(`user:blocked:${blockerId}`, targetId),
      app.redis.srem(`user:blocked_by:${targetId}`, blockerId),
    ]);

    return { success: true, data: { message: 'User unblocked' } };
  });

  // List blocked users
  app.get('/api/safety/blocked', { preHandler: authenticate }, async (request) => {
    const userId = request.user!.sub;

    const blocks = await app.prisma.block.findMany({
      where: { blockerId: userId },
      include: {
        blocked: {
          select: { id: true, username: true, displayName: true, avatarUrl: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      data: { blocked: blocks.map((b) => b.blocked) },
    };
  });

  // Submit Contact Us inquiry
  app.post<{ Body: ContactSubmissionInput }>(
    '/api/contact',
    {
      preHandler: optionalAuth,
      schema: { body: ContactSubmissionSchema },
    },
    async (request) => {
      const { name, email, subject, message } = request.body;
      const submission = await app.prisma.contactSubmission.create({
        data: {
          userId: request.user?.sub ?? null,
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim(),
          message: message.trim(),
        },
      });

      return {
        success: true,
        data: { submissionId: submission.id, createdAt: submission.createdAt.toISOString() },
      };
    }
  );
}

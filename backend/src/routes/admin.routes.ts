// Random Vibz Backend - Admin & Moderation Dashboard Routes
import { FastifyInstance } from 'fastify';
import {
  UserRole,
  UserStatus,
  MembershipStatus,
  PaymentStatus,
  UpdateMembershipConfigSchema,
  type UpdateMembershipConfigInput,
} from '@randomvibz/shared';
import { Prisma } from '@prisma/client';
import { requireRole } from '../middleware/auth.js';
import { getOrCreateMembershipConfig } from '../services/payment.service.js';

export async function registerAdminRoutes(app: FastifyInstance) {
  const adminOrMod = requireRole(UserRole.ADMIN, UserRole.MODERATOR);
  const adminOnly = requireRole(UserRole.ADMIN);

  // Dashboard statistics (users, active sessions, memberships, revenue, blocks, reports)
  app.get('/api/admin/stats', { preHandler: adminOrMod }, async () => {
    const [
      totalUsers,
      activeUsers,
      activeTextSessions,
      activeVideoSessions,
      pendingReports,
      suspendedUsers,
      activeMemberships,
      totalBlocks,
      usdRevenueAgg,
      inrRevenueAgg,
    ] = await Promise.all([
      app.prisma.user.count(),
      app.prisma.user.count({
        where: {
          status: { in: [UserStatus.ONLINE, UserStatus.IN_TEXT_CHAT, UserStatus.IN_VIDEO_CHAT] },
        },
      }),
      app.prisma.textSession.count({ where: { status: 'ACTIVE' } }),
      app.prisma.videoSession.count({ where: { status: { in: ['CONNECTING', 'ACTIVE'] } } }),
      app.prisma.report.count({ where: { status: 'PENDING' } }),
      app.prisma.user.count({ where: { isSuspended: true } }),
      app.prisma.membership.count({
        where: { status: MembershipStatus.ACTIVE, currentPeriodEnd: { gte: new Date() } },
      }),
      app.prisma.block.count(),
      app.prisma.paymentTransaction.aggregate({
        where: { status: PaymentStatus.SUCCEEDED, currency: 'USD' },
        _sum: { amountCents: true },
      }),
      app.prisma.paymentTransaction.aggregate({
        where: { status: PaymentStatus.SUCCEEDED, currency: 'INR' },
        _sum: { amountCents: true },
      }),
    ]);

    return {
      success: true,
      data: {
        totalUsers,
        activeUsers,
        activeTextSessions,
        activeVideoSessions,
        pendingReports,
        suspendedUsers,
        activeMemberships,
        totalBlocks,
        revenueCentsUsd: usdRevenueAgg._sum.amountCents ?? 0,
        revenuePaiseInr: inrRevenueAgg._sum.amountCents ?? 0,
      },
    };
  });

  // List reports
  app.get('/api/admin/reports', { preHandler: adminOrMod }, async (request) => {
    const { page = '1', pageSize = '20', status } = request.query as {
      page?: string;
      pageSize?: string;
      status?: string;
    };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
    const where: Prisma.ReportWhereInput = status ? { status: status as never } : {};

    const [reports, total] = await Promise.all([
      app.prisma.report.findMany({
        where,
        include: {
          reporter: { select: { id: true, username: true, displayName: true } },
          reported: { select: { id: true, username: true, displayName: true, isSuspended: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * size,
        take: size,
      }),
      app.prisma.report.count({ where }),
    ]);

    return { success: true, data: { reports, total, page: pageNum, pageSize: size } };
  });

  // Resolve report + optional moderation action
  app.patch('/api/admin/reports/:id', { preHandler: adminOrMod }, async (request) => {
    const { id } = request.params as { id: string };
    const { status, action } = request.body as {
      status: 'REVIEWED' | 'RESOLVED' | 'DISMISSED';
      action?: 'suspend' | 'ban' | 'warn';
    };

    const report = await app.prisma.report.update({
      where: { id },
      data: { status, resolvedAt: new Date(), resolvedBy: request.user!.sub },
    });

    if (action === 'suspend' || action === 'ban') {
      await app.prisma.user.update({
        where: { id: report.reportedId },
        data: {
          isSuspended: true,
          suspendedAt: new Date(),
          suspendedReason: action.toUpperCase(),
        },
      });
    }

    await app.prisma.systemLog.create({
      data: {
        level: 'INFO',
        source: 'admin-moderation',
        message: `Report ${id} marked ${status}${action ? ` with action ${action}` : ''}`,
        context: { adminId: request.user!.sub, targetUserId: report.reportedId },
      },
    });

    return { success: true, data: { report } };
  });

  // List users
  app.get('/api/admin/users', { preHandler: adminOnly }, async (request) => {
    const { page = '1', pageSize = '20', search, status } = request.query as {
      page?: string;
      pageSize?: string;
      search?: string;
      status?: string;
    };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
    const where: Prisma.UserWhereInput = {};

    if (search) {
      where.OR = [
        { username: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { displayName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status === 'suspended') where.isSuspended = true;
    if (status === 'active') where.isActive = true;

    const [users, total] = await Promise.all([
      app.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          country: true,
          language: true,
          status: true,
          role: true,
          isSuspended: true,
          isAdult: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * size,
        take: size,
      }),
      app.prisma.user.count({ where }),
    ]);

    return { success: true, data: { users, total, page: pageNum, pageSize: size } };
  });

  // Suspend or unsuspend user
  app.patch('/api/admin/users/:id/suspend', { preHandler: adminOnly }, async (request) => {
    const { id } = request.params as { id: string };
    const { suspended, reason } = request.body as { suspended: boolean; reason?: string };

    const user = await app.prisma.user.update({
      where: { id },
      data: {
        isSuspended: suspended,
        suspendedAt: suspended ? new Date() : null,
        suspendedReason: suspended ? reason ?? 'ADMIN_ACTION' : null,
      },
      select: { id: true, username: true, isSuspended: true, suspendedReason: true },
    });

    await app.prisma.systemLog.create({
      data: {
        level: 'WARN',
        source: 'admin-users',
        message: `User ${id} ${suspended ? 'suspended' : 'unsuspended'}`,
        context: { adminId: request.user!.sub, reason },
      },
    });

    return { success: true, data: { user } };
  });

  // Admin: Memberships & Payment Transactions
  app.get('/api/admin/memberships', { preHandler: adminOnly }, async () => {
    const [memberships, transactions] = await Promise.all([
      app.prisma.membership.findMany({
        include: {
          user: { select: { id: true, username: true, email: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      }),
      app.prisma.paymentTransaction.findMany({
        include: {
          user: { select: { id: true, username: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    return { success: true, data: { memberships, transactions } };
  });

  // Admin: Configurable single membership pricing & benefits
  app.get('/api/admin/membership-config', { preHandler: adminOnly }, async () => {
    const config = await getOrCreateMembershipConfig(app.prisma);
    return { success: true, data: { config } };
  });

  app.patch<{ Body: UpdateMembershipConfigInput }>(
    '/api/admin/membership-config',
    {
      preHandler: adminOnly,
      schema: { body: UpdateMembershipConfigSchema },
    },
    async (request) => {
      const existing = await getOrCreateMembershipConfig(app.prisma);
      const updated = await app.prisma.membershipConfig.update({
        where: { id: existing.id },
        data: {
          ...request.body,
          updatedBy: request.user!.sub,
        },
      });

      await app.prisma.systemLog.create({
        data: {
          level: 'INFO',
          source: 'admin-billing',
          message: 'Updated membership configuration',
          context: { adminId: request.user!.sub, priceCentsUsd: updated.priceCentsUsd },
        },
      });

      return { success: true, data: { config: updated } };
    }
  );

  // Admin: Blocked pairs view
  app.get('/api/admin/blocks', { preHandler: adminOrMod }, async () => {
    const blocks = await app.prisma.block.findMany({
      include: {
        blocker: { select: { id: true, username: true } },
        blocked: { select: { id: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { success: true, data: { blocks } };
  });

  // Admin: System health & recent error/audit logs
  app.get('/api/admin/logs', { preHandler: adminOnly }, async () => {
    let redisOk: boolean;
    let dbOk: boolean;

    try {
      const pong = await app.redis.ping();
      redisOk = pong === 'PONG';
    } catch {
      redisOk = false;
    }

    try {
      await app.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    const logs = await app.prisma.systemLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return {
      success: true,
      data: {
        health: {
          database: dbOk ? 'ok' : 'degraded',
          redis: redisOk ? 'ok' : 'degraded',
          uptimeSeconds: Math.floor(process.uptime()),
          memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        },
        logs,
      },
    };
  });
}

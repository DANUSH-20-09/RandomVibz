// Random Vibz Backend - User Profile, Stats, Export & Account Deletion Routes
import { FastifyInstance } from 'fastify';
import { UpdateProfileSchema, type UpdateProfileInput } from '@randomvibz/shared';
import { authenticate, optionalAuth, requireAdult } from '../middleware/auth.js';
import { clearAuthCookies } from '../services/auth-tokens.js';
import { getMembershipStatusForUser } from '../services/payment.service.js';
import { sanitizeChatText, sanitizeDisplayName } from '../services/moderation.js';

export async function registerUserRoutes(app: FastifyInstance) {
  // Update authenticated user's profile and privacy settings
  app.patch<{ Body: UpdateProfileInput }>(
    '/api/user/profile',
    {
      preHandler: authenticate,
      schema: { body: UpdateProfileSchema },
    },
    async (request, reply) => {
      const userId = request.user!.sub;
      const data = request.body;

      if (data.username) {
        const existing = await app.prisma.user.findFirst({
          where: { username: data.username, NOT: { id: userId } },
        });
        if (existing) {
          return reply.status(409).send({
            success: false,
            error: { code: 'USERNAME_TAKEN', message: 'Username already taken' },
          });
        }
      }

      const updatePayload: Record<string, unknown> = { ...data };
      if (typeof data.displayName === 'string') {
        const cleanName = sanitizeDisplayName(data.displayName);
        updatePayload.displayName = cleanName.length >= 2 ? cleanName : null;
      }
      if (typeof data.bio === 'string') {
        updatePayload.bio = sanitizeChatText(data.bio);
      }
      if (data.gender && data.gender !== 'UNSPECIFIED') {
        updatePayload.genderConsentAt = new Date();
      } else if (data.gender === 'UNSPECIFIED') {
        updatePayload.genderConsentAt = null;
      }

      const updated = await app.prisma.user.update({
        where: { id: userId },
        data: updatePayload,
        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          bio: true,
          avatarUrl: true,
          country: true,
          language: true,
          status: true,
          role: true,
          isAdult: true,
          onboardingCompleted: true,
          gender: true,
          showCountry: true,
          showLanguage: true,
          allowRandomMatch: true,
          createdAt: true,
        },
      });

      const membershipStatus = await getMembershipStatusForUser(app.prisma, userId);

      return {
        success: true,
        data: {
          user: {
            ...updated,
            isPremium: membershipStatus.isActive,
            premiumBadge: membershipStatus.entitlements.premiumBadge,
            isPlus: membershipStatus.isPlus,
            plusTier: membershipStatus.plusTier,
            plusExpiresAt: membershipStatus.plusExpiresAt,
            createdAt: updated.createdAt.toISOString(),
          },
        },
      };
    }
  );

  // Real aggregated user activity statistics
  app.get('/api/user/stats', { preHandler: requireAdult }, async (request) => {
    const userId = request.user!.sub;

    const [textSessions, videoSessions, blockedCount] = await Promise.all([
      app.prisma.textSession.findMany({
        where: { OR: [{ user1Id: userId }, { user2Id: userId }] },
        select: {
          user1Id: true,
          user2Id: true,
          user1: { select: { country: true } },
          user2: { select: { country: true } },
        },
      }),
      app.prisma.videoSession.findMany({
        where: { OR: [{ user1Id: userId }, { user2Id: userId }] },
        select: {
          user1Id: true,
          user2Id: true,
          user1: { select: { country: true } },
          user2: { select: { country: true } },
        },
      }),
      app.prisma.block.count({ where: { blockerId: userId } }),
    ]);

    const partnerIds = new Set<string>();
    const countries = new Set<string>();

    for (const s of [...textSessions, ...videoSessions]) {
      const partnerId = s.user1Id === userId ? s.user2Id : s.user1Id;
      const partnerCountry = s.user1Id === userId ? s.user2.country : s.user1.country;
      partnerIds.add(partnerId);
      if (partnerCountry) countries.add(partnerCountry);
    }

    return {
      success: true,
      data: {
        textChats: textSessions.length,
        videoCalls: videoSessions.length,
        uniqueConnections: partnerIds.size,
        countriesMet: countries.size,
        blockedUsers: blockedCount,
      },
    };
  });

  // Export account data JSON
  app.get('/api/user/export', { preHandler: authenticate }, async (request, reply) => {
    const userId = request.user!.sub;

    const [user, textSessionCount, videoSessionCount, blocks, reports, payments] =
      await Promise.all([
        app.prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            email: true,
            username: true,
            displayName: true,
            bio: true,
            country: true,
            language: true,
            isAdult: true,
            onboardingCompleted: true,
            showCountry: true,
            showLanguage: true,
            allowRandomMatch: true,
            createdAt: true,
          },
        }),
        app.prisma.textSession.count({ where: { OR: [{ user1Id: userId }, { user2Id: userId }] } }),
        app.prisma.videoSession.count({ where: { OR: [{ user1Id: userId }, { user2Id: userId }] } }),
        app.prisma.block.findMany({
          where: { blockerId: userId },
          select: { blockedId: true, createdAt: true },
        }),
        app.prisma.report.findMany({
          where: { reporterId: userId },
          select: { id: true, reason: true, status: true, createdAt: true },
        }),
        app.prisma.paymentTransaction.findMany({
          where: { userId },
          select: {
            id: true,
            provider: true,
            amountCents: true,
            currency: true,
            status: true,
            createdAt: true,
          },
        }),
      ]);

    reply.header('Content-Disposition', 'attachment; filename="randomvibz-account-export.json"');
    return {
      success: true,
      data: {
        exportedAt: new Date().toISOString(),
        profile: user,
        activitySummary: { textSessionCount, videoSessionCount },
        blockedCount: blocks.length,
        submittedReports: reports,
        paymentTransactions: payments,
      },
    };
  });

  // Public profile lookup (respects privacy settings and never leaks email/DOB)
  app.get('/api/user/:id', { preHandler: optionalAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const currentUserId = request.user?.sub;

    const user = await app.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        displayName: true,
        bio: true,
        avatarUrl: true,
        country: true,
        language: true,
        showCountry: true,
        showLanguage: true,
        status: true,
        isActive: true,
        isSuspended: true,
        createdAt: true,
      },
    });

    if (!user || !user.isActive || user.isSuspended) {
      return reply.status(404).send({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found' },
      });
    }

    let isBlocked = false;
    if (currentUserId) {
      const block = await app.prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: currentUserId, blockedId: id },
            { blockerId: id, blockedId: currentUserId },
          ],
        },
      });
      isBlocked = Boolean(block);
    }

    const membershipStatus = await getMembershipStatusForUser(app.prisma, id);

    return {
      success: true,
      data: {
        user: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          bio: user.bio,
          avatarUrl: user.avatarUrl,
          country: user.showCountry ? user.country : null,
          language: user.showLanguage ? user.language : 'hidden',
          status: user.status,
          createdAt: user.createdAt.toISOString(),
          isBlocked,
          isPremium: membershipStatus.isActive,
          premiumBadge: membershipStatus.entitlements.premiumBadge,
        },
      },
    };
  });

  // Delete / anonymize account
  app.delete('/api/user/account', { preHandler: authenticate }, async (request, reply) => {
    const userId = request.user!.sub;

    await app.prisma.$transaction([
      app.prisma.refreshToken.deleteMany({ where: { userId } }),
      app.prisma.user.update({
        where: { id: userId },
        data: {
          email: `deleted_${userId}@deleted.local`,
          username: `deleted_${userId}`,
          displayName: null,
          bio: null,
          passwordHash: null,
          googleId: null,
          avatarUrl: null,
          dateOfBirth: null,
          isAdult: false,
          onboardingCompleted: false,
          isActive: false,
          isSuspended: true,
          suspendedReason: 'ACCOUNT_DELETED',
        },
      }),
    ]);

    clearAuthCookies(reply);
    return { success: true, data: { message: 'Account deleted' } };
  });
}

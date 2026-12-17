// Random Vibz Backend - Google-Only Authentication & Onboarding Routes
import crypto from 'crypto';
import { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import {
  GoogleAuthSchema,
  OnboardingSchema,
  GuestAuthSchema,
  type GoogleAuthInput,
  type OnboardingInput,
  type GuestAuthInput,
} from '@randomvibz/shared';
import { UserStatus } from '@prisma/client';
import { config, isGoogleOAuthConfigured } from '../config.js';
import { authenticate, requireAdult } from '../middleware/auth.js';
import { googleOAuthService } from '../services/google-oauth.js';
import {
  issueSessionTokens,
  setAuthCookies,
  clearAuthCookies,
  generateAccessToken,
  buildRefreshToken,
  generateWsTicket,
  hashRefreshToken,
  generateUsernameFromEmail,
} from '../services/auth-tokens.js';
import { isAtLeast18 } from '../utils/age.js';
import { getMembershipStatusForUser } from '../services/payment.service.js';
import { logger } from '../utils/logger.js';

export async function registerAuthRoutes(app: FastifyInstance) {
  // Public Google OAuth client configuration (never exposes secret)
  app.get('/api/auth/config', async () => ({
    success: true,
    data: {
      googleConfigured: isGoogleOAuthConfigured(),
      googleClientId: isGoogleOAuthConfigured() ? config.GOOGLE_CLIENT_ID : null,
      minimumAge: 18,
    },
  }));

  // Instant 18+ Guest Session (no mandatory signup required to start Video/Text chat)
  app.post<{ Body: GuestAuthInput }>(
    '/api/auth/guest',
    { schema: { body: GuestAuthSchema } },
    async (request, reply) => {
      const { language, country, displayName } = request.body;

      // Reuse existing authenticated user session cleanly if cookie is already valid
      const existingToken = request.cookies?.accessToken;
      let user = null;
      if (existingToken) {
        try {
          const decoded = jwt.verify(existingToken, config.JWT_SECRET) as { sub: string };
          const found = await app.prisma.user.findUnique({ where: { id: decoded.sub } });
          if (found && found.isActive && !found.isSuspended) {
            user = await app.prisma.user.update({
              where: { id: found.id },
              data: {
                isAdult: true,
                onboardingCompleted: true,
                termsAcceptedAt: found.termsAcceptedAt ?? new Date(),
                language,
                country: country ?? found.country,
                displayName: displayName ?? found.displayName,
                status: UserStatus.ONLINE,
                lastActiveAt: new Date(),
              },
            });
          }
        } catch {
          user = null;
        }
      }

      if (!user) {
        const guestCode = crypto.randomBytes(4).toString('hex');
        user = await app.prisma.user.create({
          data: {
            email: `guest_${guestCode}@guest.randomvibz.local`,
            username: `guest_${guestCode}`,
            displayName: displayName ?? 'Stranger',
            isAdult: true,
            onboardingCompleted: true,
            termsAcceptedAt: new Date(),
            language,
            country: country ?? null,
            status: UserStatus.ONLINE,
          },
        });
      }

      const tokens = await issueSessionTokens(user, app.prisma);
      setAuthCookies(reply, tokens);
      const wsToken = generateWsTicket(user);
      const membershipStatus = await getMembershipStatusForUser(app.prisma, user.id);

      return {
        success: true,
        data: {
          user: {
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            bio: user.bio,
            avatarUrl: user.avatarUrl,
            country: user.country,
            language: user.language,
            status: user.status,
            role: user.role,
            isAdult: user.isAdult,
            onboardingCompleted: user.onboardingCompleted,
            gender: user.gender,
            showCountry: user.showCountry,
            showLanguage: user.showLanguage,
            allowRandomMatch: user.allowRandomMatch,
            isPremium: membershipStatus.isActive,
            premiumBadge: membershipStatus.entitlements.premiumBadge,
            createdAt: user.createdAt.toISOString(),
          },
          wsToken,
        },
      };
    }
  );

  // Continue with Google (register or sign in seamlessly without duplicate accounts)
  app.post<{ Body: GoogleAuthInput }>(
    '/api/auth/google',
    { schema: { body: GoogleAuthSchema } },
    async (request, reply) => {
      const { credential } = request.body;

      const googleUser = await googleOAuthService.verifyIdToken(credential);
      if (!googleUser) {
        return reply.status(401).send({
          success: false,
          error: { code: 'INVALID_GOOGLE_TOKEN', message: 'Invalid Google credential' },
        });
      }

      const { email, sub: googleId, name, picture, email_verified } = googleUser;
      if (!email_verified) {
        return reply.status(401).send({
          success: false,
          error: { code: 'EMAIL_NOT_VERIFIED', message: 'Google email address must be verified' },
        });
      }

      let user = await app.prisma.user.findFirst({
        where: { OR: [{ googleId }, { email }] },
      });

      if (!user) {
        user = await app.prisma.user.create({
          data: {
            email,
            username: generateUsernameFromEmail(email),
            displayName: name?.slice(0, 50) || null,
            googleId,
            dateOfBirth: null,
            isAdult: false,
            onboardingCompleted: false,
            avatarUrl: picture || null,
          },
        });
      } else {
        if (!user.isActive || user.isSuspended) {
          return reply.status(403).send({
            success: false,
            error: { code: 'ACCOUNT_DISABLED', message: 'Account is disabled or suspended' },
          });
        }

        user = await app.prisma.user.update({
          where: { id: user.id },
          data: {
            googleId: user.googleId ?? googleId,
            avatarUrl: picture || user.avatarUrl,
            displayName: user.displayName || name?.slice(0, 50) || null,
            lastActiveAt: new Date(),
            status: UserStatus.ONLINE,
          },
        });
      }

      if (!user.isActive || user.isSuspended) {
        return reply.status(403).send({
          success: false,
          error: { code: 'ACCOUNT_DISABLED', message: 'Account is disabled or suspended' },
        });
      }

      const tokens = await issueSessionTokens(user, app.prisma);
      setAuthCookies(reply, tokens);

      const membershipStatus = await getMembershipStatusForUser(app.prisma, user.id);

      logger.info({ userId: user.id }, 'Google authentication succeeded');
      return {
        success: true,
        data: {
          user: {
            id: user.id,
            email: user.email,
            username: user.username,
            displayName: user.displayName,
            bio: user.bio,
            avatarUrl: user.avatarUrl,
            country: user.country,
            language: user.language,
            status: user.status,
            role: user.role,
            isAdult: user.isAdult,
            onboardingCompleted: user.onboardingCompleted,
            gender: user.gender,
            showCountry: user.showCountry,
            showLanguage: user.showLanguage,
            allowRandomMatch: user.allowRandomMatch,
            isPremium: membershipStatus.isActive,
            premiumBadge: membershipStatus.entitlements.premiumBadge,
            createdAt: user.createdAt.toISOString(),
          },
          tokens: {
            accessToken: tokens.accessToken,
            expiresIn: config.JWT_ACCESS_EXPIRY,
          },
        },
      };
    }
  );

  // Mandatory 18+ age verification & Terms onboarding
  app.post<{ Body: OnboardingInput }>(
    '/api/auth/onboarding',
    {
      preHandler: authenticate,
      schema: { body: OnboardingSchema },
    },
    async (request, reply) => {
      const userId = request.user!.sub;
      const { dateOfBirth, displayName, country, language, gender } = request.body;

      const dob = new Date(dateOfBirth);
      if (!isAtLeast18(dob)) {
        await app.prisma.user.update({
          where: { id: userId },
          data: { dateOfBirth: dob, isAdult: false, onboardingCompleted: false },
        });

        return reply.status(403).send({
          success: false,
          error: {
            code: 'UNDERAGE',
            message: 'You must be at least 18 years old to use RandomVibz',
          },
        });
      }

      const updated = await app.prisma.user.update({
        where: { id: userId },
        data: {
          dateOfBirth: dob,
          isAdult: true,
          onboardingCompleted: true,
          termsAcceptedAt: new Date(),
          displayName: displayName?.trim() || undefined,
          country: country ?? undefined,
          language,
          gender: gender ?? undefined,
          genderConsentAt: gender && gender !== 'UNSPECIFIED' ? new Date() : undefined,
        },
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
            createdAt: updated.createdAt.toISOString(),
          },
        },
      };
    }
  );

  // Rotate refresh token cleanly inside DB transaction
  app.post('/api/auth/refresh', async (request, reply) => {
    const refreshToken = request.cookies?.refreshToken;

    if (!refreshToken) {
      return reply.status(401).send({
        success: false,
        error: { code: 'NO_REFRESH_TOKEN', message: 'Refresh token required' },
      });
    }

    try {
      jwt.verify(refreshToken, config.JWT_SECRET) as { sub: string; tokenId: string };
      const hashed = hashRefreshToken(refreshToken);

      const stored = await app.prisma.refreshToken.findFirst({
        where: {
          OR: [{ token: hashed }, { token: refreshToken }],
        },
        include: { user: true },
      });

      if (
        !stored ||
        stored.expiresAt < new Date() ||
        !stored.user.isActive ||
        stored.user.isSuspended
      ) {
        clearAuthCookies(reply);
        return reply.status(401).send({
          success: false,
          error: { code: 'INVALID_REFRESH_TOKEN', message: 'Invalid or expired refresh token' },
        });
      }

      const nextTokenId = crypto.randomUUID();
      const nextRefreshToken = buildRefreshToken(stored.user.id, nextTokenId);
      const nextAccessToken = generateAccessToken(stored.user);
      const nextExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      await app.prisma.$transaction([
        app.prisma.refreshToken.delete({ where: { id: stored.id } }),
        app.prisma.refreshToken.create({
          data: {
            id: nextTokenId,
            userId: stored.user.id,
            token: hashRefreshToken(nextRefreshToken),
            expiresAt: nextExpiresAt,
          },
        }),
      ]);

      setAuthCookies(reply, {
        accessToken: nextAccessToken,
        refreshToken: nextRefreshToken,
      });

      return {
        success: true,
        data: {
          tokens: {
            accessToken: nextAccessToken,
            expiresIn: config.JWT_ACCESS_EXPIRY,
          },
        },
      };
    } catch {
      clearAuthCookies(reply);
      return reply.status(401).send({
        success: false,
        error: { code: 'INVALID_REFRESH_TOKEN', message: 'Invalid refresh token' },
      });
    }
  });

  // Short-lived WebSocket connection ticket for browsers/mobile clients
  app.get('/api/auth/ws-token', { preHandler: requireAdult }, async (request) => {
    const u = request.user!;
    const ticket = generateWsTicket({
      id: u.sub,
      email: u.email,
      username: u.username,
      role: u.role,
    });
    return { success: true, data: { token: ticket, expiresInSeconds: 60 } };
  });

  // Logout current session
  app.post('/api/auth/logout', { preHandler: authenticate }, async (request, reply) => {
    const refreshToken = request.cookies?.refreshToken;
    if (refreshToken) {
      const hashed = hashRefreshToken(refreshToken);
      await app.prisma.refreshToken.deleteMany({
        where: { OR: [{ token: hashed }, { token: refreshToken }] },
      });
    }

    clearAuthCookies(reply);

    await app.prisma.user.update({
      where: { id: request.user!.sub },
      data: { status: UserStatus.OFFLINE },
    });

    return { success: true, data: { message: 'Logged out' } };
  });

  // Logout all devices
  app.post('/api/auth/logout-all', { preHandler: authenticate }, async (request, reply) => {
    const userId = request.user!.sub;

    await app.prisma.refreshToken.deleteMany({ where: { userId } });
    clearAuthCookies(reply);

    await app.prisma.user.update({
      where: { id: userId },
      data: { status: UserStatus.OFFLINE },
    });

    return { success: true, data: { message: 'Signed out from all sessions' } };
  });

  // Current authenticated user
  app.get('/api/auth/me', { preHandler: authenticate }, async (request) => {
    const userId = request.user!.sub;
    const [user, membershipStatus] = await Promise.all([
      app.prisma.user.findUnique({
        where: { id: userId },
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
      }),
      getMembershipStatusForUser(app.prisma, userId),
    ]);

    return {
      success: true,
      data: {
        user: user
          ? {
              ...user,
              isPremium: membershipStatus.isActive,
              premiumBadge: membershipStatus.entitlements.premiumBadge,
              createdAt: user.createdAt.toISOString(),
            }
          : null,
      },
    };
  });
}

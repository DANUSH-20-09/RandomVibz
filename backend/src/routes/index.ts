// Random Vibz Backend - Route Registration
import { FastifyInstance } from 'fastify';
import { authenticate, requireRole, optionalAuth } from '../middleware/auth.js';
import {
  RegisterSchema,
  LoginSchema,
  GoogleAuthSchema,
  UpdateProfileSchema,
  ReportUserSchema,
  BlockUserSchema,
  type RegisterInput,
  type LoginInput,
  type GoogleAuthInput,
  type UpdateProfileInput,
  type ReportUserInput,
  type BlockUserInput,
} from '@randomvibz/shared';
import { PrismaClient, UserStatus, UserRole, SessionStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { googleOAuthService } from '../services/google-oauth.js';
import { TurnCredentialService } from '../services/turn.js';

export async function registerRoutes(app: FastifyInstance) {
  // ============================================
  // Health & Public
  // ============================================
  app.get('/api/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  // ============================================
  // Authentication
  // ============================================

  // Register
  app.post<{ Body: RegisterInput }>('/api/auth/register', {
    schema: { body: RegisterSchema },
  }, async (request, reply) => {
    const { email, username, password, dateOfBirth, country, language } = request.body;

    // Check 18+ eligibility
    const dob = new Date(dateOfBirth);
    const age = Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    const isAdult = age >= 18;

    if (!isAdult) {
      return reply.status(400).send({
        success: false,
        error: { code: 'UNDERAGE', message: 'You must be 18 or older to register' },
      });
    }

    // Check existing
    const existing = await app.prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });

    if (existing) {
      return reply.status(409).send({
        success: false,
        error: { code: 'USER_EXISTS', message: 'Email or username already registered' },
      });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create user
    const user = await app.prisma.user.create({
      data: {
        email,
        username,
        passwordHash,
        dateOfBirth: dob,
        isAdult,
        country,
        language,
      },
      select: { id: true, email: true, username: true, role: true },
    });

    // Generate tokens
    const tokens = await generateTokens(user, app.prisma);

    // Set cookies
    setAuthCookies(reply, tokens);

    logger.info({ userId: user.id }, 'User registered');
    return { success: true, data: { user: { ...user, isAdult }, tokens } };
  });

  // Login
  app.post<{ Body: LoginInput }>('/api/auth/login', {
    schema: { body: LoginSchema },
  }, async (request, reply) => {
    const { email, password } = request.body;

    const user = await app.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.passwordHash) {
      return reply.status(401).send({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
      });
    }

    if (!user.isActive || user.isSuspended) {
      return reply.status(403).send({
        success: false,
        error: { code: 'ACCOUNT_DISABLED', message: 'Account is disabled or suspended' },
      });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return reply.status(401).send({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
      });
    }

    // Update last active
    await app.prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date(), status: UserStatus.ONLINE },
    });

    const tokens = await generateTokens(user, app.prisma);
    setAuthCookies(reply, tokens);

    logger.info({ userId: user.id }, 'User logged in');
    return { success: true, data: { user: sanitizeUser(user), tokens } };
  });

  // Google OAuth
  app.post<{ Body: GoogleAuthInput }>('/api/auth/google', {
    schema: { body: GoogleAuthSchema },
  }, async (request, reply) => {
    const { credential } = request.body;

    // Verify Google ID token using official library
    const googleUser = await googleOAuthService.verifyIdToken(credential);

    if (!googleUser) {
      return reply.status(401).send({
        success: false,
        error: { code: 'INVALID_GOOGLE_TOKEN', message: 'Invalid Google credential' },
      });
    }

    const { email, sub: googleId, name, picture, email_verified } = googleUser;

    // Require verified email
    if (!email_verified) {
      return reply.status(401).send({
        success: false,
        error: { code: 'EMAIL_NOT_VERIFIED', message: 'Google email not verified' },
      });
    }

    // Check 18+ (Google doesn't provide DOB by default - would need additional scope)
    // For now, require user to complete profile with DOB after Google login

    let user = await app.prisma.user.findFirst({
      where: { OR: [{ email }, { googleId }] },
    });

    if (!user) {
      user = await app.prisma.user.create({
        data: {
          email,
          username: generateUsernameFromEmail(email),
          googleId,
          dateOfBirth: new Date('2000-01-01'), // Placeholder - user must update
          isAdult: true, // Placeholder - must be verified in profile setup
          avatarUrl: picture,
        },
      });
    } else if (!user.googleId) {
      // Link Google account
      user = await app.prisma.user.update({
        where: { id: user.id },
        data: { googleId, avatarUrl: user.avatarUrl || picture },
      });
    }

    if (!user.isActive || user.isSuspended) {
      return reply.status(403).send({
        success: false,
        error: { code: 'ACCOUNT_DISABLED', message: 'Account is disabled or suspended' },
      });
    }

    await app.prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date(), status: UserStatus.ONLINE },
    });

    const tokens = await generateTokens(user, app.prisma);
    setAuthCookies(reply, tokens);

    logger.info({ userId: user.id }, 'Google login');
    return { success: true, data: { user: sanitizeUser(user), tokens } };
  });

  // Refresh token
  app.post('/api/auth/refresh', async (request, reply) => {
    const refreshToken = request.cookies?.refreshToken;

    if (!refreshToken) {
      return reply.status(401).send({
        success: false,
        error: { code: 'NO_REFRESH_TOKEN', message: 'Refresh token required' },
      });
    }

    try {
      const decoded = jwt.verify(refreshToken, config.JWT_SECRET) as { sub: string; tokenId: string };

      // Verify refresh token exists and not revoked
      const stored = await app.prisma.refreshToken.findUnique({
        where: { token: refreshToken },
        include: { user: true },
      });

      if (!stored || stored.expiresAt < new Date() || !stored.user.isActive || stored.user.isSuspended) {
        return reply.status(401).send({
          success: false,
          error: { code: 'INVALID_REFRESH_TOKEN', message: 'Invalid or expired refresh token' },
        });
      }

      // Rotate refresh token
      await app.prisma.refreshToken.delete({ where: { id: stored.id } });
      const newRefreshToken = generateRefreshToken(stored.user.id);

      const tokens = {
        accessToken: generateAccessToken(stored.user),
        refreshToken: newRefreshToken,
      };

      setAuthCookies(reply, tokens);

      return { success: true, data: { tokens } };
    } catch (err) {
      return reply.status(401).send({
        success: false,
        error: { code: 'INVALID_REFRESH_TOKEN', message: 'Invalid refresh token' },
      });
    }
  });

  // Logout
  app.post('/api/auth/logout', { preHandler: authenticate }, async (request, reply) => {
    if (request.refreshTokenId) {
      await app.prisma.refreshToken.deleteMany({ where: { id: request.refreshTokenId } });
    }

    clearAuthCookies(reply);

    await app.prisma.user.update({
      where: { id: request.user!.sub },
      data: { status: UserStatus.OFFLINE },
    });

    return { success: true, data: { message: 'Logged out' } };
  });

  // Get current user
  app.get('/api/auth/me', { preHandler: authenticate }, async (request) => {
    const user = await app.prisma.user.findUnique({
      where: { id: request.user!.sub },
      select: {
        id: true, email: true, username: true, avatarUrl: true,
        country: true, language: true, status: true, role: true,
        isAdult: true, createdAt: true,
      },
    });

    return { success: true, data: { user } };
  });

  // ============================================
  // User Profile
  // ============================================

  // Update profile
  app.patch<{ Body: UpdateProfileInput }>('/api/user/profile', {
    preHandler: authenticate,
    schema: { body: UpdateProfileSchema },
  }, async (request, reply) => {
    const userId = request.user!.sub;
    const data = request.body;

    // Check username uniqueness if changing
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

    const user = await app.prisma.user.update({
      where: { id: userId },
      data,
      select: { id: true, username: true, avatarUrl: true, country: true, language: true },
    });

    return { success: true, data: { user } };
  });

  // Get user profile (public)
  app.get('/api/user/:id', { preHandler: optionalAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const currentUserId = request.user?.sub;

    const user = await app.prisma.user.findUnique({
      where: { id },
      select: {
        id: true, username: true, avatarUrl: true,
        country: true, language: true, status: true,
        createdAt: true,
        _count: {
          select: { blocksAsBlocker: true },
        },
      },
    });

    if (!user) {
      return reply.status(404).send({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found' },
      });
    }

    // Check if current user has blocked or is blocked by this user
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
      isBlocked = !!block;
    }

    return { success: true, data: { user: { ...user, isBlocked } } };
  });

  // Delete account
  app.delete('/api/user/account', { preHandler: authenticate }, async (request, reply) => {
    const userId = request.user!.sub;

    // Soft delete - anonymize data
    await app.prisma.user.update({
      where: { id: userId },
      data: {
        email: `deleted_${userId}@deleted.local`,
        username: `deleted_${userId}`,
        passwordHash: null,
        googleId: null,
        avatarUrl: null,
        isActive: false,
        isSuspended: true,
        suspendedReason: 'ACCOUNT_DELETED',
      },
    });

    clearAuthCookies(reply);

    return { success: true, data: { message: 'Account deleted' } };
  });

  // ============================================
  // Matching & Sessions
  // ============================================

  // Get active session
  app.get('/api/sessions/active', { preHandler: authenticate }, async (request) => {
    const userId = request.user!.sub;

    const [textSession, videoSession] = await Promise.all([
      app.prisma.textSession.findFirst({
        where: { OR: [{ user1Id: userId }, { user2Id: userId }], status: 'ACTIVE' },
        include: { user1: true, user2: true, messages: { take: 50, orderBy: { createdAt: 'desc' } } },
      }),
      app.prisma.videoSession.findFirst({
        where: { OR: [{ user1Id: userId }, { user2Id: userId }], status: { in: ['CONNECTING', 'ACTIVE'] } },
        include: { user1: true, user2: true },
      }),
    ]);

    return { success: true, data: { textSession, videoSession } };
  });

  // Get TURN credentials (for WebRTC)
  app.get('/api/webrtc/turn', { preHandler: authenticate }, async (request) => {
    const userId = request.user!.sub;
    const credentials = TurnCredentialService.generateCredentials(userId);

    return {
      success: true,
      data: credentials,
    };
  });

  // ============================================
  // Safety & Moderation
  // ============================================

  // Report user
  app.post<{ Body: ReportUserInput }>('/api/safety/report', {
    preHandler: authenticate,
    schema: { body: ReportUserSchema },
  }, async (request) => {
    const reporterId = request.user!.sub;
    const { targetId, reason, description } = request.body;

    if (reporterId === targetId) {
      return { success: false, error: { code: 'SELF_REPORT', message: 'Cannot report yourself' } };
    }

    const report = await app.prisma.report.create({
      data: { reporterId, reportedId: targetId, reason, description },
    });

    return { success: true, data: { reportId: report.id } };
  });

  // Block user
  app.post<{ Body: BlockUserInput }>('/api/safety/block', {
    preHandler: authenticate,
    schema: { body: BlockUserSchema },
  }, async (request) => {
    const blockerId = request.user!.sub;
    const { targetId } = request.body;

    if (blockerId === targetId) {
      return { success: false, error: { code: 'SELF_BLOCK', message: 'Cannot block yourself' } };
    }

    await app.prisma.block.create({
      data: { blockerId, blockedId: targetId },
    }).catch(() => {}); // Ignore duplicate

    return { success: true, data: { message: 'User blocked' } };
  });

  // Unblock user
  app.delete('/api/safety/block/:targetId', { preHandler: authenticate }, async (request) => {
    const blockerId = request.user!.sub;
    const { targetId } = request.params as { targetId: string };

    await app.prisma.block.deleteMany({
      where: { blockerId, blockedId: targetId },
    });

    return { success: true, data: { message: 'User unblocked' } };
  });

  // Get blocked users
  app.get('/api/safety/blocked', { preHandler: authenticate }, async (request) => {
    const userId = request.user!.sub;

    const blocks = await app.prisma.block.findMany({
      where: { blockerId: userId },
      include: { blocked: { select: { id: true, username: true, avatarUrl: true } } },
    });

    return { success: true, data: { blocked: blocks.map(b => b.blocked) } };
  });

  // ============================================
  // Admin Routes
  // ============================================

  // Admin: Dashboard stats
  app.get('/api/admin/stats', { preHandler: requireRole(UserRole.ADMIN, UserRole.MODERATOR) }, async (request) => {
    const [
      totalUsers,
      activeUsers,
      activeTextSessions,
      activeVideoSessions,
      pendingReports,
      suspendedUsers,
    ] = await Promise.all([
      app.prisma.user.count(),
      app.prisma.user.count({ where: { status: { in: [UserStatus.ONLINE, UserStatus.IN_TEXT_CHAT, UserStatus.IN_VIDEO_CHAT] } } }),
      app.prisma.textSession.count({ where: { status: 'ACTIVE' } }),
      app.prisma.videoSession.count({ where: { status: { in: ['CONNECTING', 'ACTIVE'] } } }),
      app.prisma.report.count({ where: { status: 'PENDING' } }),
      app.prisma.user.count({ where: { isSuspended: true } }),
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
      },
    };
  });

  // Admin: List reports
  app.get('/api/admin/reports', { preHandler: requireRole(UserRole.ADMIN, UserRole.MODERATOR) }, async (request) => {
    const { page = '1', pageSize = '20', status } = request.query as { page?: string; pageSize?: string; status?: string };

    const where = status ? { status: status as any } : {};

    const [reports, total] = await Promise.all([
      app.prisma.report.findMany({
        where,
        include: { reporter: true, reported: true },
        orderBy: { createdAt: 'desc' },
        skip: (parseInt(page) - 1) * parseInt(pageSize),
        take: parseInt(pageSize),
      }),
      app.prisma.report.count({ where }),
    ]);

    return { success: true, data: { reports, total, page: parseInt(page), pageSize: parseInt(pageSize) } };
  });

  // Admin: Resolve report
  app.patch('/api/admin/reports/:id', { preHandler: requireRole(UserRole.ADMIN, UserRole.MODERATOR) }, async (request) => {
    const { id } = request.params as { id: string };
    const { status, action } = request.body as { status: 'REVIEWED' | 'RESOLVED' | 'DISMISSED'; action?: 'suspend' | 'ban' | 'warn' };

    const report = await app.prisma.report.update({
      where: { id },
      data: { status, resolvedAt: new Date(), resolvedBy: request.user!.sub },
    });

    if (action === 'suspend' || action === 'ban') {
      await app.prisma.user.update({
        where: { id: report.reportedId },
        data: { isSuspended: true, suspendedReason: action.toUpperCase() },
      });
    }

    return { success: true, data: { report } };
  });

  // Admin: List users
  app.get('/api/admin/users', { preHandler: requireRole(UserRole.ADMIN) }, async (request) => {
    const { page = '1', pageSize = '20', search, status } = request.query as { page?: string; pageSize?: string; search?: string; status?: string };

    const where: any = {};
    if (search) {
      where.OR = [
        { username: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status === 'suspended') where.isSuspended = true;
    if (status === 'active') where.isActive = true;

    const [users, total] = await Promise.all([
      app.prisma.user.findMany({
        where,
        select: { id: true, email: true, username: true, avatarUrl: true, country: true, status: true, role: true, isSuspended: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        skip: (parseInt(page) - 1) * parseInt(pageSize),
        take: parseInt(pageSize),
      }),
      app.prisma.user.count({ where }),
    ]);

    return { success: true, data: { users, total, page: parseInt(page), pageSize: parseInt(pageSize) } };
  });

  // Admin: Suspend/unsuspend user
  app.patch('/api/admin/users/:id/suspend', { preHandler: requireRole(UserRole.ADMIN) }, async (request) => {
    const { id } = request.params as { id: string };
    const { suspended, reason } = request.body as { suspended: boolean; reason?: string };

    const user = await app.prisma.user.update({
      where: { id },
      data: { isSuspended: suspended, suspendedReason: suspended ? reason : null },
    });

    return { success: true, data: { user } };
  });
}

// ============================================
// Helper Functions
// ============================================

async function generateTokens(user: { id: string; email: string; username: string; role: UserRole }, prisma: PrismaClient) {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user.id);

  // Store refresh token in database
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: refreshToken,
      expiresAt,
    },
  });

  return { accessToken, refreshToken };
}

function generateAccessToken(user: { id: string; email: string; username: string; role: UserRole }): string {
  return jwt.sign(
    { sub: user.id, email: user.email, username: user.username, role: user.role },
    config.JWT_SECRET,
    { expiresIn: config.JWT_ACCESS_EXPIRY as jwt.SignOptions['expiresIn'] }
  );
}

function generateRefreshToken(userId: string): string {
  const tokenId = crypto.randomUUID();
  const token = jwt.sign(
    { sub: userId, tokenId },
    config.JWT_SECRET,
    { expiresIn: config.JWT_REFRESH_EXPIRY as jwt.SignOptions['expiresIn'] }
  );
  return token;
}

function setAuthCookies(reply: any, tokens: { accessToken: string; refreshToken: string }) {
  const isProd = config.NODE_ENV === 'production';

  reply.setCookie('accessToken', tokens.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    maxAge: 15 * 60, // 15 minutes
    path: '/',
  });

  reply.setCookie('refreshToken', tokens.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60, // 7 days
    path: '/api/auth/refresh',
  });
}

function clearAuthCookies(reply: any) {
  reply.clearCookie('accessToken', { path: '/' });
  reply.clearCookie('refreshToken', { path: '/api/auth/refresh' });
}

function sanitizeUser(user: any) {
  const { passwordHash, googleId, suspendedReason, ...safe } = user;
  return safe;
}

function generateUsernameFromEmail(email: string): string {
  const base = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20);
  return `${base}_${Math.random().toString(36).slice(2, 8)}`;
}
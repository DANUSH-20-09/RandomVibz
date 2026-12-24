// Random Vibz Backend - Authentication & Authorization Middleware
import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { JwtPayload, UserRole } from '@randomvibz/shared';

declare module 'fastify' {
  interface FastifyRequest {
    user?: JwtPayload;
    refreshTokenId?: string;
    userContext?: {
      isAdult: boolean;
      onboardingCompleted: boolean;
      email?: string;
      isMailVerified?: boolean;
    };
  }
}

export function extractAccessToken(request: FastifyRequest): string | undefined {
  const authHeader = request.headers.authorization;
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }
  return request.cookies?.accessToken || undefined;
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
) {
  try {
    const token = extractAccessToken(request);

    if (!token) {
      return reply.status(401).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
    }

    const decoded = jwt.verify(token, config.JWT_SECRET) as JwtPayload;

    const user = await request.server.prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        googleId: true,
        passwordHash: true,
        emailVerifiedAt: true,
        isActive: true,
        isSuspended: true,
        role: true,
        isAdult: true,
        onboardingCompleted: true,
      },
    });

    if (!user || !user.isActive || user.isSuspended) {
      return reply.status(401).send({
        success: false,
        error: { code: 'ACCOUNT_DISABLED', message: 'Account is disabled or suspended' },
      });
    }

    request.user = { ...decoded, role: user.role };
    const isGuest = Boolean(user.email?.endsWith('@guest.randomvibz.local'));
    request.userContext = {
      isAdult: user.isAdult,
      onboardingCompleted: user.onboardingCompleted,
      email: user.email,
      isMailVerified:
        !isGuest && Boolean(user.emailVerifiedAt || user.googleId || user.passwordHash),
    };
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return reply.status(401).send({
        success: false,
        error: { code: 'TOKEN_EXPIRED', message: 'Access token expired' },
      });
    }
    if (err instanceof jwt.JsonWebTokenError) {
      return reply.status(401).send({
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'Invalid access token' },
      });
    }
    throw err;
  }
}

export async function requireAdult(
  request: FastifyRequest,
  reply: FastifyReply
) {
  await authenticate(request, reply);
  if (reply.sent) return;

  if (!request.userContext?.isAdult || !request.userContext?.onboardingCompleted) {
    return reply.status(403).send({
      success: false,
      error: {
        code: 'ONBOARDING_REQUIRED',
        message: '18+ age verification and onboarding must be completed before accessing chat',
      },
    });
  }
}

export async function requireVerifiedMailAccount(
  request: FastifyRequest,
  reply: FastifyReply
) {
  await requireAdult(request, reply);
  if (reply.sent) return;

  if (!request.userContext?.isMailVerified) {
    return reply.status(401).send({
      success: false,
      error: {
        code: 'EMAIL_LOGIN_REQUIRED',
        message: 'Mail ID verification is required to purchase, manage, or restore RandomVibz Plus.',
      },
    });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await authenticate(request, reply);
    if (reply.sent) return;

    if (!request.user || !allowedRoles.includes(request.user.role)) {
      return reply.status(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Insufficient permissions' },
      });
    }
  };
}

export async function optionalAuth(
  request: FastifyRequest,
  _reply: FastifyReply
) {
  const token = extractAccessToken(request);

  if (!token) return;

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
    request.user = decoded;
  } catch {
    // Ignore invalid tokens for optional auth
  }
}

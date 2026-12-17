// Random Vibz Backend - Authentication Middleware
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { JwtPayload, UserRole } from '@randomvibz/shared';

declare module 'fastify' {
  interface FastifyRequest {
    user?: JwtPayload;
    refreshTokenId?: string;
  }
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
) {
  try {
    // Get token from cookie (preferred) or Authorization header
    const token = request.cookies?.accessToken ||
      request.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return reply.status(401).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
    }

    const decoded = jwt.verify(token, config.JWT_SECRET) as JwtPayload;

    // Verify user still exists and is active
    const user = await request.server.prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true, isActive: true, isSuspended: true, role: true },
    });

    if (!user || !user.isActive || user.isSuspended) {
      return reply.status(401).send({
        success: false,
        error: { code: 'ACCOUNT_DISABLED', message: 'Account is disabled or suspended' },
      });
    }

    request.user = { ...decoded, role: user.role };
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

export function optionalAuth(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const token = request.cookies?.accessToken ||
    request.headers.authorization?.replace('Bearer ', '');

  if (!token) return;

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
    request.user = decoded;
  } catch {
    // Ignore invalid tokens for optional auth
  }
}
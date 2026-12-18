// Random Vibz Backend - Token & Cookie Lifecycle Helpers
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { FastifyReply } from 'fastify';
import { PrismaClient, UserRole } from '@prisma/client';
import { config } from '../config.js';

export interface TokenUser {
  id: string;
  email: string;
  username: string;
  role: UserRole;
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateAccessToken(user: TokenUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, username: user.username, role: user.role },
    config.JWT_SECRET,
    { expiresIn: config.JWT_ACCESS_EXPIRY as jwt.SignOptions['expiresIn'] }
  );
}

export function generateWsTicket(user: TokenUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, username: user.username, role: user.role, scope: 'ws' },
    config.JWT_SECRET,
    { expiresIn: '60s' }
  );
}

export function buildRefreshToken(userId: string, tokenId: string): string {
  return jwt.sign(
    { sub: userId, tokenId },
    config.JWT_SECRET,
    { expiresIn: config.JWT_REFRESH_EXPIRY as jwt.SignOptions['expiresIn'] }
  );
}

export async function issueSessionTokens(user: TokenUser, prisma: PrismaClient) {
  const tokenId = crypto.randomUUID();
  const accessToken = generateAccessToken(user);
  const refreshToken = buildRefreshToken(user.id, tokenId);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      id: tokenId,
      userId: user.id,
      token: hashRefreshToken(refreshToken),
      expiresAt,
    },
  });

  return { accessToken, refreshToken, tokenId, expiresAt };
}

export function setAuthCookies(
  reply: FastifyReply,
  tokens: { accessToken: string; refreshToken: string }
) {
  const configuredOrigins = config.FRONTEND_URL.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  // Cross-origin Vercel + Render HTTPS requires SameSite=None + Secure; local HTTP uses Lax
  const isHttpsProd =
    config.NODE_ENV === 'production' && configuredOrigins.some((origin) => origin.startsWith('https://'));
  const sameSiteMode: 'lax' | 'none' = isHttpsProd ? 'none' : 'lax';

  reply.setCookie('accessToken', tokens.accessToken, {
    httpOnly: true,
    secure: isHttpsProd,
    sameSite: sameSiteMode,
    maxAge: 15 * 60,
    path: '/',
  });

  reply.setCookie('refreshToken', tokens.refreshToken, {
    httpOnly: true,
    secure: isHttpsProd,
    sameSite: sameSiteMode,
    maxAge: 7 * 24 * 60 * 60,
    path: '/api/auth',
  });
}

export function clearAuthCookies(reply: FastifyReply) {
  reply.clearCookie('accessToken', { path: '/' });
  reply.clearCookie('refreshToken', { path: '/api/auth' });
  reply.clearCookie('refreshToken', { path: '/api/auth/refresh' });
}

export function generateUsernameFromEmail(email: string): string {
  const base = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 18) || 'vibz';
  return `${base}_${crypto.randomBytes(3).toString('hex')}`;
}

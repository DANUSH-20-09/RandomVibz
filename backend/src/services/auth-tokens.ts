// Random Vibz Backend - Token & Cookie Lifecycle Helpers
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { FastifyReply } from 'fastify';
import { PrismaClient, UserRole } from '@prisma/client';
import { config, getAllowedFrontendOrigins } from '../config.js';

export interface TokenUser {
  id: string;
  email: string;
  username: string;
  role: UserRole;
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateAccessToken(
  user: TokenUser,
  expiresIn: jwt.SignOptions['expiresIn'] = config.JWT_ACCESS_EXPIRY as jwt.SignOptions['expiresIn'],
  verifiedHuman = true
): string {
  return jwt.sign(
    { sub: user.id, email: user.email, username: user.username, role: user.role, verifiedHuman },
    config.JWT_SECRET,
    { expiresIn }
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

export async function issueSessionTokens(
  user: TokenUser,
  prisma: PrismaClient,
  accessExpiresIn?: jwt.SignOptions['expiresIn']
) {
  const tokenId = crypto.randomUUID();
  const accessToken = generateAccessToken(user, accessExpiresIn);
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

export function getCookiePolicy() {
  const configuredOrigins = getAllowedFrontendOrigins();
  const isHttpsProd =
    config.NODE_ENV === 'production' &&
    configuredOrigins.some((origin) => origin.startsWith('https://'));
  const domain = config.COOKIE_DOMAIN;
  // Same parent domain (e.g. .randomvibz.com) works cleanly with SameSite=Lax even under Safari ITP;
  // separate public domains (e.g. vercel.app + onrender.com) require SameSite=None + Secure.
  const sameSite: 'lax' | 'none' = isHttpsProd ? (domain ? 'lax' : 'none') : 'lax';
  return {
    httpOnly: true,
    secure: isHttpsProd,
    sameSite,
    ...(domain ? { domain } : {}),
  };
}

export function setAuthCookies(
  reply: FastifyReply,
  tokens: { accessToken: string; refreshToken: string }
) {
  const cookieBase = getCookiePolicy();

  reply.setCookie('accessToken', tokens.accessToken, {
    ...cookieBase,
    maxAge: 15 * 60,
    path: '/',
  });

  reply.setCookie('refreshToken', tokens.refreshToken, {
    ...cookieBase,
    maxAge: 7 * 24 * 60 * 60,
    path: '/api/auth',
  });
}

export function clearAuthCookies(reply: FastifyReply) {
  const { domain } = getCookiePolicy();
  const domainOpt = domain ? { domain } : {};
  reply.clearCookie('accessToken', { path: '/', ...domainOpt });
  reply.clearCookie('refreshToken', { path: '/api/auth', ...domainOpt });
  reply.clearCookie('refreshToken', { path: '/api/auth/refresh', ...domainOpt });
}

export function generateUsernameFromEmail(email: string): string {
  const base = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 18) || 'vibz';
  return `${base}_${crypto.randomBytes(3).toString('hex')}`;
}

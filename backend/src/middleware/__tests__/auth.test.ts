import { describe, it, expect } from 'vitest';
import { FastifyRequest } from 'fastify';
import { extractAccessToken } from '../auth.js';

describe('extractAccessToken (Bearer-first for iOS Safari ITP)', () => {
  it('prefers Authorization Bearer header over stale cookie', () => {
    const req = {
      headers: { authorization: 'Bearer fresh-header-token' },
      cookies: { accessToken: 'stale-cookie-token' },
    } as unknown as FastifyRequest;

    expect(extractAccessToken(req)).toBe('fresh-header-token');
  });

  it('handles case-insensitive bearer prefix and falls back to cookie when header absent', () => {
    const bearerReq = {
      headers: { authorization: 'bearer lower-case-token' },
      cookies: {},
    } as unknown as FastifyRequest;
    expect(extractAccessToken(bearerReq)).toBe('lower-case-token');

    const cookieReq = {
      headers: {},
      cookies: { accessToken: 'cookie-fallback-token' },
    } as unknown as FastifyRequest;
    expect(extractAccessToken(cookieReq)).toBe('cookie-fallback-token');
  });
});

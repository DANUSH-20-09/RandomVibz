import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  resolveApiUrl,
  resolveWsUrl,
  normalizeBaseUrl,
  setStoredAccessToken,
  getStoredAccessToken,
  setStoredTokens,
  getStoredRefreshToken,
  clearStoredTokens,
  isJwtExpiringSoon,
  apiFetch,
  buildAuthHeaders,
} from '../api';
import { buildFallbackIceServers, formatMediaPermissionError } from '../../hooks/useWebRTC';

describe('API / WS cross-origin URL resolution & WebRTC helpers', () => {
  afterEach(() => {
    clearStoredTokens();
    vi.restoreAllMocks();
  });

  it('stores and clears Bearer access tokens cleanly for Safari cross-origin fallback', () => {
    expect(getStoredAccessToken()).toBeNull();
    setStoredAccessToken('jwt_mobile_token_123');
    expect(getStoredAccessToken()).toBe('jwt_mobile_token_123');
    expect(buildAuthHeaders({ 'Content-Type': 'application/json' })).toEqual({
      'content-type': 'application/json',
      Authorization: 'Bearer jwt_mobile_token_123',
    });
    setStoredAccessToken(null);
    expect(getStoredAccessToken()).toBeNull();
  });

  it('detects expiring JWTs and auto-refreshes via refreshToken on 401 without cookies', async () => {
    const expiredPayload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }));
    const futurePayload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 900 }));
    const expiredJwt = `h.${expiredPayload}.s`;
    const freshJwt = `h.${futurePayload}.s`;

    expect(isJwtExpiringSoon(expiredJwt)).toBe(true);
    expect(isJwtExpiringSoon(freshJwt)).toBe(false);

    setStoredTokens({ accessToken: expiredJwt, refreshToken: 'rt_mobile_1' });
    expect(getStoredRefreshToken()).toBe('rt_mobile_1');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { tokens: { accessToken: freshJwt, refreshToken: 'rt_mobile_2' } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { ok: true } }), { status: 200 })
      );

    const res = await apiFetch('/api/user/stats');
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(getStoredAccessToken()).toBe(freshJwt);
    expect(getStoredRefreshToken()).toBe('rt_mobile_2');
  });
  it('keeps relative API paths locally and resolves VITE_API_URL in split deployments', () => {
    expect(normalizeBaseUrl(' https://api.randomvibz.com/ ')).toBe('https://api.randomvibz.com');
    expect(resolveApiUrl('/api/health', '')).toBe('/api/health');
    expect(resolveApiUrl('api/health', 'https://api.randomvibz.com/')).toBe(
      'https://api.randomvibz.com/api/health'
    );
    expect(resolveApiUrl('https://other.example.com/hook', 'https://api.example.com')).toBe(
      'https://other.example.com/hook'
    );
  });

  it('resolves explicit VITE_WS_URL and derives wss:// from HTTPS API URL cleanly', () => {
    expect(resolveWsUrl('/ws', 'wss://api.randomvibz.com/')).toBe('wss://api.randomvibz.com/ws');
    expect(resolveWsUrl('/ws/presence', 'https://api.randomvibz.com/')).toBe(
      'wss://api.randomvibz.com/ws/presence'
    );
  });

  it('builds Google STUN + optional TURN ICE server list and maps permission errors cleanly', () => {
    const stunOnly = buildFallbackIceServers({ turnUrl: '' });
    expect(stunOnly).toHaveLength(1);
    expect(stunOnly[0].urls).toContain('stun:stun.l.google.com:19302');

    const withTurn = buildFallbackIceServers({
      turnUrl: 'turn:turn.randomvibz.com:3478',
      turnUsername: 'rv_user',
      turnCredential: 'rv_secret',
    });
    expect(withTurn).toHaveLength(2);
    expect(withTurn[1]).toEqual({
      urls: 'turn:turn.randomvibz.com:3478',
      username: 'rv_user',
      credential: 'rv_secret',
    });

    const withMultiTurn = buildFallbackIceServers({
      turnUrls: 'turn:relay.metered.ca:80, turns:relay.metered.ca:443?transport=tcp',
      turnUsername: 'u1',
      turnCredential: 'p1',
    });
    expect(withMultiTurn[1]).toEqual({
      urls: ['turn:relay.metered.ca:80', 'turns:relay.metered.ca:443?transport=tcp'],
      username: 'u1',
      credential: 'p1',
    });

    expect(formatMediaPermissionError(new DOMException('Denied', 'NotAllowedError'))).toContain(
      'permission was denied'
    );
    expect(formatMediaPermissionError(new DOMException('Missing', 'NotFoundError'))).toContain(
      'No camera or microphone'
    );
  });
});

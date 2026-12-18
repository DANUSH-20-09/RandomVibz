import { describe, it, expect } from 'vitest';
import { resolveApiUrl, resolveWsUrl, normalizeBaseUrl } from '../api';
import { buildFallbackIceServers, formatMediaPermissionError } from '../../hooks/useWebRTC';

describe('API / WS cross-origin URL resolution & WebRTC helpers', () => {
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

    expect(formatMediaPermissionError(new DOMException('Denied', 'NotAllowedError'))).toContain(
      'permission was denied'
    );
    expect(formatMediaPermissionError(new DOMException('Missing', 'NotFoundError'))).toContain(
      'No camera or microphone'
    );
  });
});

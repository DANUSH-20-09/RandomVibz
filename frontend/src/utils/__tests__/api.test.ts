import { describe, it, expect } from 'vitest';
import { resolveApiUrl, resolveWsUrl, normalizeBackendBase } from '../api';
import { buildFallbackIceServers, formatMediaPermissionError } from '../../hooks/useWebRTC';

describe('API / WS cross-origin URL resolution & WebRTC helpers', () => {
  it('keeps relative API paths locally and prepends VITE_BACKEND_URL in split deployments', () => {
    expect(normalizeBackendBase(' https://api.randomvibz.com/ ')).toBe('https://api.randomvibz.com');
    expect(resolveApiUrl('/api/health', '')).toBe('/api/health');
    expect(resolveApiUrl('api/health', 'https://randomvibz-api.onrender.com/')).toBe(
      'https://randomvibz-api.onrender.com/api/health'
    );
    expect(resolveApiUrl('https://other.example.com/hook', 'https://api.example.com')).toBe(
      'https://other.example.com/hook'
    );
  });

  it('converts https/http backend bases into wss/ws WebSocket URLs cleanly', () => {
    expect(resolveWsUrl('/ws', 'https://randomvibz-api.onrender.com/')).toBe(
      'wss://randomvibz-api.onrender.com/ws'
    );
    expect(resolveWsUrl('/ws/presence', 'http://localhost:3001')).toBe(
      'ws://localhost:3001/ws/presence'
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

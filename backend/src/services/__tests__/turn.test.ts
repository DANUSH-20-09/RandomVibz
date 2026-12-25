// TURN Credential Service Unit Tests
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TurnCredentialService } from '../turn.js';

describe('TurnCredentialService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock config
    vi.mock('../../config.js', () => ({
      config: {
        TURN_CREDENTIAL: 'test-turn-secret',
        TURN_URLS: 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302,turn:turn.example.com:3478?transport=udp',
      },
    }));
  });

  afterEach(() => {
    vi.resetModules();
  });

  describe('generateCredentials', () => {
    it('should generate credentials with correct format', () => {
      const credentials = TurnCredentialService.generateCredentials('user-123');

      expect(credentials).toHaveProperty('urls');
      expect(credentials).toHaveProperty('username');
      expect(credentials).toHaveProperty('credential');
      expect(credentials).toHaveProperty('ttl');
      expect(credentials.ttl).toBe(86400);
    });

    it('should include userId in username', () => {
      const credentials = TurnCredentialService.generateCredentials('user-123');
      expect(credentials.username).toContain('user-123');
    });

    it('should generate valid HMAC credential', () => {
      const credentials = TurnCredentialService.generateCredentials('user-123');
      expect(credentials.credential).toBeDefined();
      expect(typeof credentials.credential).toBe('string');
      expect(credentials.credential.length).toBeGreaterThan(0);
    });

    it('should include STUN servers when configured', () => {
      const credentials = TurnCredentialService.generateCredentials('user-123');
      const stunUrls = credentials.urls.filter(u => u.startsWith('stun:'));
      expect(stunUrls.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('validateCredentials', () => {
    it('should validate correct format', () => {
      const credentials = TurnCredentialService.generateCredentials('user-123');
      const isValid = TurnCredentialService.validateCredentials(credentials.username, credentials.credential);
      expect(isValid).toBe(true);
    });

    it('should reject invalid username', () => {
      const isValid = TurnCredentialService.validateCredentials('invalid', 'credential');
      expect(isValid).toBe(false);
    });

    it('uses static TURN_USERNAME and TURN_CREDENTIAL verbatim when both are configured', async () => {
      vi.resetModules();
      vi.doMock('../../config.js', () => ({
        config: {
          NODE_ENV: 'production',
          TURN_USERNAME: 'openrelay_user_123',
          TURN_CREDENTIAL: 'openrelay_pass_456',
          TURN_URLS: 'turn:relay.metered.ca:80,turns:relay.metered.ca:443?transport=tcp',
        },
      }));
      const { TurnCredentialService: FreshTurn } = await import('../turn.js');
      const creds = FreshTurn.generateCredentials('user-123');
      expect(creds.username).toBe('openrelay_user_123');
      expect(creds.credential).toBe('openrelay_pass_456');
      expect(creds.urls).toContain('turns:relay.metered.ca:443?transport=tcp');

      const iceServers = FreshTurn.toIceServers(creds);
      expect(iceServers).toHaveLength(2);
      expect(iceServers[0]).toEqual({
        urls: [
          'stun:stun.l.google.com:19302',
          'stun:stun1.l.google.com:19302',
          'stun:stun2.l.google.com:19302',
          'stun:stun.cloudflare.com:3478',
        ],
      });
      expect(iceServers[1]).toEqual({
        urls: ['turn:relay.metered.ca:80', 'turns:relay.metered.ca:443?transport=tcp'],
        username: 'openrelay_user_123',
        credential: 'openrelay_pass_456',
      });
    });

    it('mints Baton (getbaton.io) HMAC-SHA1 credentials when BATON_PROJECT and BATON_TURN_SECRET are set', async () => {
      vi.resetModules();
      vi.doMock('../../config.js', () => ({
        config: {
          NODE_ENV: 'production',
          BATON_PROJECT: 'p_demo123.1',
          BATON_TURN_SECRET: 'baton-super-secret',
          BATON_RELAY_HOST: 'global.turn.getbaton.io',
        },
      }));
      const { TurnCredentialService: BatonTurn } = await import('../turn.js');
      const creds = BatonTurn.generateCredentials('anon-caller');
      expect(creds.ttl).toBe(3600);
      expect(creds.username).toMatch(/^\d+:p_demo123\.1$/);
      expect(creds.urls).toContain('turn:global.turn.getbaton.io:3478?transport=udp');
      expect(creds.urls).toContain('turn:global.turn.getbaton.io:3478?transport=tcp');
      expect(creds.urls).toContain('turns:global.turn.getbaton.io:443?transport=tcp');

      const iceServers = BatonTurn.toIceServers(creds);
      expect(BatonTurn.hasTurnRelay(iceServers)).toBe(true);
    });
  });
});
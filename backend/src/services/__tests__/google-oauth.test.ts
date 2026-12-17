// Google OAuth Service Unit Tests
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { googleOAuthService } from '../google-oauth.js';

describe('GoogleOAuthService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('verifyIdToken', () => {
    it('should return null for invalid token', async () => {
      const result = await googleOAuthService.verifyIdToken('invalid-token');
      expect(result).toBeNull();
    });

    it('should return null for expired token', async () => {
      const result = await googleOAuthService.verifyIdToken('expired-token');
      expect(result).toBeNull();
    });
  });

  describe('verifyAccessToken', () => {
    it('should return null for invalid token', async () => {
      const result = await googleOAuthService.verifyAccessToken('invalid-token');
      expect(result).toBeNull();
    });
  });
});
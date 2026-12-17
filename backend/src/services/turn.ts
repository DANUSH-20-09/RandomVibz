// Random Vibz Backend - TURN Credential Service
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import crypto from 'crypto';

export interface TurnCredentials {
  urls: string[];
  username: string;
  credential: string;
  ttl: number;
}

export class TurnCredentialService {
  private static readonly TTL_SECONDS = 86400; // 24 hours
  private static readonly USERNAME_PREFIX = 'rv';

  /**
   * Generate ephemeral TURN credentials for a user session
   * Uses TURN REST API with shared secret (HMAC-SHA1)
   */
  static generateCredentials(userId: string): TurnCredentials {
    const timestamp = Math.floor(Date.now() / 1000) + this.TTL_SECONDS;
    const username = `${this.USERNAME_PREFIX}:${timestamp}:${userId}`;

    // Generate credential using HMAC-SHA1 with TURN secret
    // In production, use the same secret as coturn configuration
    const turnSecret = config.TURN_CREDENTIAL || 'default-turn-secret';
    const credential = crypto
      .createHmac('sha1', turnSecret)
      .update(`${timestamp}:${userId}`)
      .digest('base64');

    const urls = config.TURN_URLS?.split(',') || [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
    ];

    // Add TURN URLs if configured
    const turnUrls = urls.filter(u => u.startsWith('turn:') || u.startsWith('turns:'));
    if (turnUrls.length === 0 && config.TURN_URLS) {
      // Add TURN URLs with credentials
      const turnHost = config.TURN_URLS?.split(',')[0]?.replace('turn:', '').replace('turns:', '').split(':')[0];
      if (turnHost) {
        urls.push(`turn:${turnHost}:3478?transport=udp`);
        urls.push(`turn:${turnHost}:3478?transport=tcp`);
        urls.push(`turns:${turnHost}:5349?transport=tcp`);
      }
    }

    return {
      urls,
      username,
      credential,
      ttl: this.TTL_SECONDS,
    };
  }

  /**
   * Validate TURN credentials
   */
  static validateCredentials(username: string, credential: string): boolean {
    // In production, validate against coturn's user database
    // For now, basic format validation
    return username.startsWith(this.USERNAME_PREFIX) && credential.length > 0;
  }
}
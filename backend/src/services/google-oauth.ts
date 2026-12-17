// Random Vibz Backend - Google OAuth Service
import { OAuth2Client } from 'google-auth-library';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

export interface GoogleUserInfo {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  email_verified: boolean;
}

export class GoogleOAuthService {
  private client: OAuth2Client;

  constructor() {
    this.client = new OAuth2Client(config.GOOGLE_CLIENT_ID);
  }

  /**
   * Verify Google ID token and return user info
   */
  async verifyIdToken(idToken: string): Promise<GoogleUserInfo | null> {
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: config.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload) {
        logger.warn('Google ID token payload is null');
        return null;
      }

      // Verify token is not expired
      if (payload.exp && payload.exp * 1000 < Date.now()) {
        logger.warn('Google ID token expired');
        return null;
      }

      // Verify email is verified
      if (!payload.email_verified) {
        logger.warn('Google email not verified');
        return null;
      }

      return {
        sub: payload.sub,
        email: (payload as any).email ?? '',
        name: (payload as any).name ?? '',
        picture: (payload as any).picture ?? '',
        email_verified: (payload as any).email_verified ?? false,
      };
    } catch (err) {
      logger.error({ err }, 'Failed to verify Google ID token');
      return null;
    }
  }

  /**
   * Verify access token and get user info
   */
  async verifyAccessToken(accessToken: string): Promise<GoogleUserInfo | null> {
    try {
      const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        logger.warn({ status: response.status }, 'Google userinfo request failed');
        return null;
      }

      const data = await response.json() as Record<string, unknown>;
      return {
        sub: (data.sub as string) ?? '',
        email: (data.email as string) ?? '',
        name: (data.name as string) ?? '',
        picture: (data.picture as string) ?? '',
        email_verified: (data.email_verified as boolean) ?? false,
      };
    } catch (err) {
      logger.error({ err }, 'Failed to verify Google access token');
      return null;
    }
  }
}

// Singleton instance
export const googleOAuthService = new GoogleOAuthService();
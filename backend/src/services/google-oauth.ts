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
   * Verify Google ID token and return normalized user info.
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

      if (payload.exp && payload.exp * 1000 < Date.now()) {
        logger.warn('Google ID token expired');
        return null;
      }

      if (!payload.email_verified || !payload.email) {
        logger.warn('Google email not verified');
        return null;
      }

      return {
        sub: payload.sub,
        email: payload.email,
        name: payload.name ?? payload.email.split('@')[0],
        picture: payload.picture,
        email_verified: Boolean(payload.email_verified),
      };
    } catch (err) {
      logger.error({ err }, 'Failed to verify Google ID token');
      return null;
    }
  }

  /**
   * Verify Google OAuth access token via userinfo endpoint.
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

      const data = (await response.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        picture?: string;
        email_verified?: boolean;
      };

      if (!data.sub || !data.email || !data.email_verified) {
        return null;
      }

      return {
        sub: data.sub,
        email: data.email,
        name: data.name ?? data.email.split('@')[0],
        picture: data.picture,
        email_verified: Boolean(data.email_verified),
      };
    } catch (err) {
      logger.error({ err }, 'Failed to verify Google access token');
      return null;
    }
  }
}

export const googleOAuthService = new GoogleOAuthService();

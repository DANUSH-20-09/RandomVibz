// Random Vibz Backend - TURN Credential Service
import crypto from 'crypto';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

export interface TurnCredentials {
  urls: string[];
  username: string;
  credential: string;
  ttl: number;
}

const DEFAULT_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
  'stun:stun2.l.google.com:19302',
  'stun:stun.cloudflare.com:3478',
];

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export class TurnCredentialService {
  private static readonly TTL_SECONDS = 86400; // 24 hours
  private static readonly BATON_TTL_SECONDS = 3600; // 1 hour per Baton docs
  private static readonly USERNAME_PREFIX = 'rv';

  /**
   * Formats TurnCredentials into standard RTCIceServer[] with separate STUN and TURN entries
   * (avoiding credential warnings on stun: URIs in Safari WebKit) supporting UDP and TCP/TLS 443.
   */
  static toIceServers(credentials: TurnCredentials): IceServerEntry[] {
    const stunUrls = credentials.urls.filter((u) => u.startsWith('stun:') || u.startsWith('stuns:'));
    const turnUrls = credentials.urls.filter((u) => u.startsWith('turn:') || u.startsWith('turns:'));

    const iceServers: IceServerEntry[] = [
      { urls: stunUrls.length > 0 ? stunUrls : DEFAULT_STUN_URLS },
    ];

    if (turnUrls.length > 0) {
      iceServers.push({
        urls: turnUrls,
        ...(credentials.username ? { username: credentials.username } : {}),
        ...(credentials.credential ? { credential: credentials.credential } : {}),
      });
    }

    return iceServers;
  }

  /**
   * Generates static TURN credentials (e.g., Metered), Baton (`getbaton.io`) HMAC-SHA1
   * short-lived credentials, or coturn HMAC credentials.
   */
  static generateCredentials(userId: string): TurnCredentials {
    const configuredUrls = (config.TURN_URLS || '')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    const batonProject = config.BATON_PROJECT?.trim();
    const batonSecret = config.BATON_TURN_SECRET?.trim();

    if (configuredUrls.length === 0 && batonProject && batonSecret) {
      const relayHost = (config.BATON_RELAY_HOST?.trim() || 'global.turn.getbaton.io').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
      const expiry = Math.floor(Date.now() / 1000) + this.BATON_TTL_SECONDS;
      const username = `${expiry}:${batonProject}`;
      const credential = crypto
        .createHmac('sha1', batonSecret)
        .update(username)
        .digest('base64');

      return {
        urls: [
          ...new Set([
            ...DEFAULT_STUN_URLS,
            `stun:${relayHost}:3478`,
            `turn:${relayHost}:3478?transport=udp`,
            `turn:${relayHost}:3478?transport=tcp`,
            `turns:${relayHost}:443?transport=tcp`,
          ]),
        ],
        username,
        credential,
        ttl: this.BATON_TTL_SECONDS,
      };
    }

    const configuredUsername = config.TURN_USERNAME?.trim();
    const configuredCredential = config.TURN_CREDENTIAL?.trim();

    let username: string;
    let credential: string;

    if (configuredUsername) {
      username = configuredUsername;
      credential = configuredCredential || '';
    } else {
      const timestamp = Math.floor(Date.now() / 1000) + this.TTL_SECONDS;
      username = `${this.USERNAME_PREFIX}:${timestamp}:${userId}`;

      if (!configuredCredential && config.NODE_ENV === 'production') {
        logger.warn('TURN_CREDENTIAL is missing in production; WebRTC NAT traversal over 5G/CGNAT may be limited');
      }

      credential = crypto
        .createHmac('sha1', configuredCredential || 'dev-turn-secret')
        .update(username)
        .digest('base64');
    }

    const urls = [...new Set([...DEFAULT_STUN_URLS, ...configuredUrls])];

    // If caller configured a bare TURN hostname/IP (not a turn:/turns:/stun: URI), expand UDP/TCP/TLS 443 URIs cleanly
    const hasTurnEntry = configuredUrls.some((u) => u.startsWith('turn:') || u.startsWith('turns:'));
    if (!hasTurnEntry && configuredUrls.length > 0) {
      for (const rawHost of configuredUrls) {
        if (rawHost.startsWith('stun:') || rawHost.startsWith('stuns:')) continue;
        const cleanHost = rawHost.split(':')[0];
        if (cleanHost) {
          urls.push(`turn:${cleanHost}:3478?transport=udp`);
          urls.push(`turn:${cleanHost}:3478?transport=tcp`);
          urls.push(`turns:${cleanHost}:443?transport=tcp`);
          urls.push(`turns:${cleanHost}:5349?transport=tcp`);
        }
      }
    }

    return {
      urls: [...new Set(urls)],
      username,
      credential,
      ttl: this.TTL_SECONDS,
    };
  }

  static hasTurnRelay(iceServers: IceServerEntry[]): boolean {
    return iceServers.some((entry) => {
      const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
      return list.some((u) => u.startsWith('turn:') || u.startsWith('turns:'));
    });
  }

  static validateCredentials(username: string, credential: string): boolean {
    return username.startsWith(`${this.USERNAME_PREFIX}:`) && credential.length > 0;
  }
}

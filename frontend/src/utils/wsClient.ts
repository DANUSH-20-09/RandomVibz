import { getPresenceClientId } from './presence';
import {
  apiFetch,
  getStoredAccessToken,
  isJwtExpiringSoon,
  refreshAccessToken,
  setStoredAccessToken,
  wsUrl,
} from './api';

export class WebSocketAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WebSocketAuthError';
    this.status = status;
  }
}

/**
 * Opens `/ws` directly with optional Bearer token in query
 * so cross-site cookie blocking on iOS Safari / Chrome never blocks matchmaking or video signaling.
 */
export function connectDirectAnonymousWebSocket(language?: string, bearerToken?: string): WebSocket {
  const presenceId = encodeURIComponent(getPresenceClientId());
  const langQuery = language ? `&lang=${encodeURIComponent(language)}` : '';
  const token = bearerToken || getStoredAccessToken();
  const tokenQuery = token ? `&token=${encodeURIComponent(token)}` : '';
  return new WebSocket(wsUrl(`/ws?presenceId=${presenceId}${langQuery}${tokenQuery}`));
}

/**
 * Resolves a valid non-expired Bearer token if possible by transparently rotating
 * expired JWTs via `/api/auth/refresh` (crucial on mobile Safari when cookies are blocked).
 */
async function resolveFreshAccessToken(): Promise<string | null> {
  const stored = getStoredAccessToken();
  if (!stored) return null;
  if (!isJwtExpiringSoon(stored, 15)) return stored;
  const refreshed = await refreshAccessToken();
  return refreshed ?? null;
}

/**
 * Acquires a short-lived signed WebSocket ticket using Bearer auth and/or cookies,
 * stores any returned guest token for Safari ITP safety, and opens `/ws`.
 */
export async function createAuthenticatedWebSocket(preloadedWsToken?: string): Promise<WebSocket> {
  const presenceId = encodeURIComponent(getPresenceClientId());

  if (preloadedWsToken) {
    const endpoint = wsUrl(
      `/ws?token=${encodeURIComponent(preloadedWsToken)}&presenceId=${presenceId}`
    );
    return new WebSocket(endpoint);
  }

  const freshAccess = await resolveFreshAccessToken();
  if (freshAccess) {
    return connectDirectAnonymousWebSocket(undefined, freshAccess);
  }

  const res = await apiFetch('/api/auth/ws-token');
  const data = await res.json();

  if (!res.ok || !data?.success || !data?.data?.token) {
    throw new WebSocketAuthError(
      data?.error?.message || 'Unable to establish live socket session',
      res.status
    );
  }

  if (data.data.guestToken) {
    setStoredAccessToken(data.data.guestToken);
  }

  const endpoint = wsUrl(`/ws?token=${encodeURIComponent(data.data.token)}&presenceId=${presenceId}`);
  return new WebSocket(endpoint);
}

/**
 * Opens `/ws` using stored/refreshed Bearer token, preloaded WS ticket, silent guest renewal,
 * or direct anonymous WebSocket handshake without ever surfacing "Authentication required".
 */
export async function connectChatWebSocketWithGuestFallback(options: {
  preloadedWsToken?: string;
  canUseGuestFallback: boolean;
  language?: string;
  createGuestSession: () => Promise<{ wsToken?: string }>;
}): Promise<WebSocket> {
  if (options.preloadedWsToken) {
    return createAuthenticatedWebSocket(options.preloadedWsToken);
  }

  const freshAccess = await resolveFreshAccessToken();
  if (freshAccess) {
    return connectDirectAnonymousWebSocket(options.language, freshAccess);
  }

  if (options.canUseGuestFallback) {
    try {
      const created = await options.createGuestSession();
      if (created.wsToken) {
        return createAuthenticatedWebSocket(created.wsToken);
      }
      const nextStored = getStoredAccessToken();
      if (nextStored) {
        return connectDirectAnonymousWebSocket(options.language, nextStored);
      }
    } catch {
      // Fall through cleanly to /api/auth/ws-token or zero-auth direct WebSocket
    }
  }

  try {
    return await createAuthenticatedWebSocket();
  } catch {
    return connectDirectAnonymousWebSocket(options.language);
  }
}

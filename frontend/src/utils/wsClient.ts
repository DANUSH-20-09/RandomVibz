import { getPresenceClientId } from './presence';
import { apiFetch, getStoredAccessToken, setStoredAccessToken, wsUrl } from './api';

export class WebSocketAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WebSocketAuthError';
    this.status = status;
  }
}

/**
 * Opens `/ws` directly with optional Bearer token in query (plus optional first AUTH message)
 * so cross-site cookie blocking on iOS Safari never blocks matchmaking or video signaling.
 */
export function connectDirectAnonymousWebSocket(language?: string, bearerToken?: string): WebSocket {
  const presenceId = encodeURIComponent(getPresenceClientId());
  const langQuery = language ? `&lang=${encodeURIComponent(language)}` : '';
  const token = bearerToken || getStoredAccessToken();
  const tokenQuery = token ? `&token=${encodeURIComponent(token)}` : '';
  return new WebSocket(wsUrl(`/ws?presenceId=${presenceId}${langQuery}${tokenQuery}`));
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

  // If we already hold a stored JWT access token in localStorage/memory, connect directly without extra roundtrip
  const storedAccess = getStoredAccessToken();
  if (storedAccess) {
    return connectDirectAnonymousWebSocket(undefined, storedAccess);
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
 * Opens `/ws` using stored Bearer token, preloaded WS ticket, silent guest renewal,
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

  const stored = getStoredAccessToken();
  if (stored) {
    return connectDirectAnonymousWebSocket(options.language, stored);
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
      // Fall through cleanly to zero-auth anonymous WebSocket connection
    }
  }

  try {
    return await createAuthenticatedWebSocket();
  } catch {
    return connectDirectAnonymousWebSocket(options.language);
  }
}

import { getPresenceClientId } from './presence';
import { apiFetch, wsUrl } from './api';

export class WebSocketAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WebSocketAuthError';
    this.status = status;
  }
}

/**
 * Opens `/ws` directly as an anonymous visitor when zero-auth talking is enabled
 * or when cross-origin mobile cookies/tickets are unavailable.
 */
export function connectDirectAnonymousWebSocket(language?: string): WebSocket {
  const presenceId = encodeURIComponent(getPresenceClientId());
  const langQuery = language ? `&lang=${encodeURIComponent(language)}` : '';
  return new WebSocket(wsUrl(`/ws?presenceId=${presenceId}${langQuery}`));
}

/**
 * Acquires a short-lived signed WebSocket ticket using HttpOnly cookies and/or
 * Bearer auth (for iPhone Safari / cross-site cookie blocking) and opens `/ws`.
 */
export async function createAuthenticatedWebSocket(preloadedWsToken?: string): Promise<WebSocket> {
  const presenceId = encodeURIComponent(getPresenceClientId());

  if (preloadedWsToken) {
    const endpoint = wsUrl(
      `/ws?token=${encodeURIComponent(preloadedWsToken)}&presenceId=${presenceId}`
    );
    return new WebSocket(endpoint);
  }

  const res = await apiFetch('/api/auth/ws-token');
  const data = await res.json();

  if (!res.ok || !data?.success || !data?.data?.token) {
    throw new WebSocketAuthError(
      data?.error?.message || 'Unable to authenticate WebSocket connection',
      res.status
    );
  }

  const endpoint = wsUrl(`/ws?token=${encodeURIComponent(data.data.token)}&presenceId=${presenceId}`);
  return new WebSocket(endpoint);
}

/**
 * Opens `/ws` using an already-minted ticket when present, otherwise attempts
 * guest session renewal, and falls back directly to zero-auth anonymous `/ws`
 * so talking/chatting never blocks behind "Authentication required".
 */
export async function connectChatWebSocketWithGuestFallback(options: {
  preloadedWsToken?: string;
  canUseGuestFallback: boolean;
  language?: string;
  createGuestSession: () => Promise<{ wsToken?: string }>;
}): Promise<WebSocket> {
  try {
    return await createAuthenticatedWebSocket(options.preloadedWsToken);
  } catch (err) {
    if (err instanceof WebSocketAuthError && options.canUseGuestFallback) {
      try {
        const refreshed = await options.createGuestSession();
        if (refreshed.wsToken) {
          return createAuthenticatedWebSocket(refreshed.wsToken);
        }
      } catch {
        // Fall through cleanly to zero-auth anonymous WebSocket connection
      }
    }
    return connectDirectAnonymousWebSocket(options.language);
  }
}

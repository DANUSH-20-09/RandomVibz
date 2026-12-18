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
 * Opens `/ws` using an already-minted guest ticket when present, and automatically
 * refreshes an anonymous guest session once if Safari/mobile dropped cross-site cookies
 * or a stored guest token expired.
 */
export async function connectChatWebSocketWithGuestFallback(options: {
  preloadedWsToken?: string;
  canUseGuestFallback: boolean;
  createGuestSession: () => Promise<{ wsToken?: string }>;
}): Promise<WebSocket> {
  try {
    return await createAuthenticatedWebSocket(options.preloadedWsToken);
  } catch (err) {
    if (err instanceof WebSocketAuthError && err.status === 401 && options.canUseGuestFallback) {
      const refreshed = await options.createGuestSession();
      return createAuthenticatedWebSocket(refreshed.wsToken);
    }
    throw err;
  }
}

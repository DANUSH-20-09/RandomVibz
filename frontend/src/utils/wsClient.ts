import { getPresenceClientId } from './presence';

/**
 * Acquires a short-lived signed WebSocket ticket over HttpOnly session auth
 * and builds the WebSocket endpoint URL without accessing document.cookie.
 */
export async function createAuthenticatedWebSocket(): Promise<WebSocket> {
  const res = await fetch('/api/auth/ws-token', { credentials: 'include' });
  const data = await res.json();

  if (!res.ok || !data?.success || !data?.data?.token) {
    throw new Error(data?.error?.message || 'Unable to authenticate WebSocket connection');
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const presenceId = encodeURIComponent(getPresenceClientId());
  const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(data.data.token)}&presenceId=${presenceId}`;
  return new WebSocket(wsUrl);
}

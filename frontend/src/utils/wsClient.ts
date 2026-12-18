import { getPresenceClientId } from './presence';
import { apiUrl, wsUrl } from './api';

/**
 * Acquires a short-lived signed WebSocket ticket over HttpOnly session auth
 * and builds the WebSocket endpoint URL without accessing document.cookie.
 */
export async function createAuthenticatedWebSocket(): Promise<WebSocket> {
  const res = await fetch(apiUrl('/api/auth/ws-token'), { credentials: 'include' });
  const data = await res.json();

  if (!res.ok || !data?.success || !data?.data?.token) {
    throw new Error(data?.error?.message || 'Unable to authenticate WebSocket connection');
  }

  const presenceId = encodeURIComponent(getPresenceClientId());
  const endpoint = wsUrl(`/ws?token=${encodeURIComponent(data.data.token)}&presenceId=${presenceId}`);
  return new WebSocket(endpoint);
}

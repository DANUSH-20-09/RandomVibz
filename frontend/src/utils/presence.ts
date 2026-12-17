const tabPresenceId = (() => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
})();

/**
 * Stable per-tab identifier shared between the Navbar presence socket and chat WebSocket
 * so a single open browser tab is never double-counted across /ws/presence and /ws.
 */
export function getPresenceClientId(): string {
  return tabPresenceId;
}

// RandomVibz Frontend - Cross-Origin API & WebSocket URL Resolver

const rawApiUrl =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  (import.meta.env.VITE_BACKEND_URL as string | undefined) ||
  '';

const rawWsUrl = (import.meta.env.VITE_WS_URL as string | undefined) || '';

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

const DEFAULT_API_BASE = normalizeBaseUrl(rawApiUrl);
const DEFAULT_WS_BASE = normalizeBaseUrl(rawWsUrl);

/**
 * Resolves a backend API path (e.g. '/api/health') against VITE_API_URL
 * (or legacy VITE_BACKEND_URL fallback) in split-origin cloud deployments,
 * or preserves relative paths for local Vite proxy / same-origin hosting.
 */
export function resolveApiUrl(path: string, apiBase = DEFAULT_API_BASE): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const cleanBase = normalizeBaseUrl(apiBase);
  if (!cleanBase) return normalizedPath;
  return `${cleanBase}${normalizedPath}`;
}

export function apiUrl(path: string): string {
  return resolveApiUrl(path);
}

/**
 * Resolves a WebSocket endpoint path (e.g. '/ws', '/ws/presence') against
 * VITE_WS_URL, falling back to VITE_API_URL (https -> wss) or current origin.
 */
export function resolveWsUrl(
  path: string,
  wsOrApiBase = DEFAULT_WS_BASE || DEFAULT_API_BASE
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const cleanBase = normalizeBaseUrl(wsOrApiBase);
  if (cleanBase) {
    const wsBase = cleanBase
      .replace(/^https:\/\//i, 'wss://')
      .replace(/^http:\/\//i, 'ws://');
    return `${wsBase}${normalizedPath}`;
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${normalizedPath}`;
  }
  return normalizedPath;
}

export function wsUrl(path: string): string {
  return resolveWsUrl(path);
}

// RandomVibz Frontend - Cross-Origin API & WebSocket URL Resolver

const rawBackendUrl = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim() || '';

export function normalizeBackendBase(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

const DEFAULT_BACKEND_BASE = normalizeBackendBase(rawBackendUrl);

/**
 * Resolves a backend API path (e.g. '/api/health') against VITE_BACKEND_URL
 * when frontend and backend are deployed on separate origins (Vercel + Render),
 * or keeps relative paths for local Vite proxy / same-origin deployments.
 */
export function resolveApiUrl(path: string, backendBase = DEFAULT_BACKEND_BASE): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const cleanBase = normalizeBackendBase(backendBase);
  if (!cleanBase) return normalizedPath;
  return `${cleanBase}${normalizedPath}`;
}

export function apiUrl(path: string): string {
  return resolveApiUrl(path);
}

/**
 * Resolves a WebSocket endpoint path (e.g. '/ws', '/ws/presence') to wss:// or ws://.
 */
export function resolveWsUrl(path: string, backendBase = DEFAULT_BACKEND_BASE): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const cleanBase = normalizeBackendBase(backendBase);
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
  return `ws://localhost:3000${normalizedPath}`;
}

export function wsUrl(path: string): string {
  return resolveWsUrl(path);
}

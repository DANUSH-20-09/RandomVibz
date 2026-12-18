// RandomVibz Frontend - Cross-Origin API & WebSocket URL Resolver + Mobile-Safe Bearer Auth

const rawApiUrl =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  (import.meta.env.VITE_BACKEND_URL as string | undefined) ||
  '';

const rawWsUrl = (import.meta.env.VITE_WS_URL as string | undefined) || '';
const ACCESS_TOKEN_STORAGE_KEY = 'randomvibz_access_token';
let memoryAccessToken: string | null = null;

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

const DEFAULT_API_BASE = normalizeBaseUrl(rawApiUrl);
const DEFAULT_WS_BASE = normalizeBaseUrl(rawWsUrl);

export function getStoredAccessToken(): string | null {
  if (memoryAccessToken) return memoryAccessToken;
  if (typeof window === 'undefined') return null;
  try {
    const fromLocal = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    if (fromLocal) {
      memoryAccessToken = fromLocal;
      return fromLocal;
    }
    const fromSession = window.sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    if (fromSession) {
      memoryAccessToken = fromSession;
      return fromSession;
    }
  } catch {
    // Ignore Safari storage restrictions; keep memoryAccessToken fallback active
  }
  return memoryAccessToken;
}

export function setStoredAccessToken(token: string | null | undefined): void {
  memoryAccessToken = token || null;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
      window.sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      window.sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore Safari storage restrictions; memoryAccessToken still serves active session
  }
}

export function buildAuthHeaders(extra?: HeadersInit): Record<string, string> {
  const merged: Record<string, string> = {};
  if (extra) {
    new Headers(extra).forEach((value, key) => {
      merged[key] = value;
    });
  }
  const token = getStoredAccessToken();
  if (token && !merged.Authorization && !merged.authorization) {
    merged.Authorization = `Bearer ${token}`;
  }
  return merged;
}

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
 * Authenticated fetch wrapper that includes both HttpOnly cookies (first-party / same-site)
 * and Bearer access token headers (required for Safari ITP when frontend & backend are on
 * separate public domains such as *.vercel.app and *.onrender.com).
 */
export function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(path), {
    ...options,
    credentials: options.credentials ?? 'include',
    headers: buildAuthHeaders(options.headers),
  });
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

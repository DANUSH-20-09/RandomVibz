// RandomVibz Frontend - Cross-Origin API & WebSocket URL Resolver + Mobile-Safe Bearer Auth

const rawApiUrl =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  (import.meta.env.VITE_BACKEND_URL as string | undefined) ||
  '';

const rawWsUrl = (import.meta.env.VITE_WS_URL as string | undefined) || '';
const ACCESS_TOKEN_STORAGE_KEY = 'randomvibz_access_token';
const REFRESH_TOKEN_STORAGE_KEY = 'randomvibz_refresh_token';
const SESSION_MODE_STORAGE_KEY = 'randomvibz_session_mode';

export type SessionMode = 'guest' | 'membership';

let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;
let memorySessionMode: SessionMode | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

const DEFAULT_API_BASE = normalizeBaseUrl(rawApiUrl);
const DEFAULT_WS_BASE = normalizeBaseUrl(rawWsUrl);

function readStorageToken(storageKey: string, currentMemory: string | null): string | null {
  if (currentMemory) return currentMemory;
  if (typeof window === 'undefined') return null;
  try {
    const fromLocal = window.localStorage.getItem(storageKey);
    if (fromLocal) return fromLocal;
    const fromSession = window.sessionStorage.getItem(storageKey);
    if (fromSession) return fromSession;
  } catch {
    // Ignore Safari Private / ITP storage restrictions; rely on memory fallback
  }
  return null;
}

function writeStorageToken(storageKey: string, token: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(storageKey, token);
      window.sessionStorage.setItem(storageKey, token);
    } else {
      window.localStorage.removeItem(storageKey);
      window.sessionStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore Safari storage restrictions; memory fallback stays populated
  }
}

export function getStoredAccessToken(): string | null {
  const token = readStorageToken(ACCESS_TOKEN_STORAGE_KEY, memoryAccessToken);
  if (token) memoryAccessToken = token;
  return token;
}

export function setStoredAccessToken(token: string | null | undefined): void {
  memoryAccessToken = token || null;
  writeStorageToken(ACCESS_TOKEN_STORAGE_KEY, token);
}

export function getStoredRefreshToken(): string | null {
  const token = readStorageToken(REFRESH_TOKEN_STORAGE_KEY, memoryRefreshToken);
  if (token) memoryRefreshToken = token;
  return token;
}

export function setStoredRefreshToken(token: string | null | undefined): void {
  memoryRefreshToken = token || null;
  writeStorageToken(REFRESH_TOKEN_STORAGE_KEY, token);
}

export function setStoredTokens(tokens?: {
  accessToken?: string | null;
  refreshToken?: string | null;
}): void {
  if (!tokens) return;
  if (tokens.accessToken !== undefined) {
    setStoredAccessToken(tokens.accessToken);
  }
  if (tokens.refreshToken !== undefined) {
    setStoredRefreshToken(tokens.refreshToken);
  }
}

export function clearStoredTokens(): void {
  setStoredAccessToken(null);
  setStoredRefreshToken(null);
  setSessionMode(null);
}

export function getSessionMode(): SessionMode | null {
  if (memorySessionMode) return memorySessionMode;
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(SESSION_MODE_STORAGE_KEY);
    if (val === 'guest' || val === 'membership') {
      memorySessionMode = val;
      return val;
    }
  } catch {
    // Ignore storage restrictions
  }
  return null;
}

export function setSessionMode(mode: SessionMode | null): void {
  memorySessionMode = mode;
  if (typeof window === 'undefined') return;
  try {
    if (mode) {
      window.localStorage.setItem(SESSION_MODE_STORAGE_KEY, mode);
    } else {
      window.localStorage.removeItem(SESSION_MODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

/**
 * Checks whether a JWT token is expired or within `skewSeconds` of expiring
 * using client-side base64url inspection (signature verification always happens on backend).
 */
export function isJwtExpiringSoon(token: string | null | undefined, skewSeconds = 30): boolean {
  if (!token) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp <= Math.floor(Date.now() / 1000) + skewSeconds;
  } catch {
    return false;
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
 * Single-flight token refresh supporting both cross-origin JSON refreshToken (iOS Safari ITP)
 * and HttpOnly refreshToken cookies (desktop/same-site).
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const storedRefresh = getStoredRefreshToken();
  if (!storedRefresh && !getStoredAccessToken()) {
    return null;
  }

  refreshInFlight = (async () => {
    try {
      const res = await fetch(apiUrl('/api/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: storedRefresh ? { 'Content-Type': 'application/json' } : undefined,
        body: storedRefresh ? JSON.stringify({ refreshToken: storedRefresh }) : undefined,
      });

      if (!res.ok) {
        if (res.status === 401) {
          setStoredRefreshToken(null);
        }
        return null;
      }

      const data = (await res.json()) as {
        success?: boolean;
        data?: { tokens?: { accessToken?: string; refreshToken?: string } };
      };
      const nextAccess = data?.data?.tokens?.accessToken;
      const nextRefresh = data?.data?.tokens?.refreshToken;
      if (!nextAccess) return null;

      setStoredTokens({
        accessToken: nextAccess,
        ...(nextRefresh ? { refreshToken: nextRefresh } : {}),
      });
      return nextAccess;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function isNonRefreshableAuthPath(path: string): boolean {
  return (
    path.includes('/api/auth/refresh') ||
    path.includes('/api/auth/google') ||
    path.includes('/api/auth/email/') ||
    path.includes('/api/auth/guest')
  );
}

/**
 * Authenticated fetch wrapper that includes both HttpOnly cookies (first-party / same-site)
 * and Bearer access token headers (required for Safari ITP / mobile Chrome), with automatic
 * single-flight token refresh when an access token expires.
 */
export async function apiFetch(
  path: string,
  options: RequestInit = {},
  skipAuthRetry = false
): Promise<Response> {
  const canRefresh = !skipAuthRetry && !isNonRefreshableAuthPath(path);
  const currentAccess = getStoredAccessToken();
  if (canRefresh && currentAccess && isJwtExpiringSoon(currentAccess) && getStoredRefreshToken()) {
    await refreshAccessToken();
  }

  const response = await fetch(apiUrl(path), {
    ...options,
    credentials: options.credentials ?? 'include',
    headers: buildAuthHeaders(options.headers),
  });

  if (response.status === 401 && canRefresh && getStoredRefreshToken()) {
    const renewed = await refreshAccessToken();
    if (renewed) {
      return fetch(apiUrl(path), {
        ...options,
        credentials: options.credentials ?? 'include',
        headers: buildAuthHeaders(options.headers),
      });
    }
  }

  return response;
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

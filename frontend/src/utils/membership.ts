import type { UserProfile } from '@randomvibz/shared';

/**
 * Checks strictly server-verified RandomVibz Plus status returned by `/api/auth/me`
 * or verified payment responses. Never reads or trusts client storage for `isPlus`.
 */
export function isVerifiedPlusActive(user?: UserProfile | null): boolean {
  if (!user || user.username.startsWith('guest_')) return false;
  if (user.isPlus !== true || !user.plusExpiresAt) return false;
  const expiresMs = new Date(user.plusExpiresAt).getTime();
  return Number.isFinite(expiresMs) && expiresMs > Date.now();
}

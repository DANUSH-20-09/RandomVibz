import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { AuthProvider, useAuth } from '../useAuth';
import { clearStoredTokens } from '../../utils/api';
import { isVerifiedPlusActive } from '../../utils/membership';

const mockFetch = vi.fn();
global.fetch = mockFetch;

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
};

describe('useAuth (Google-only + onboarding)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockReset();
    clearStoredTokens();
    window.localStorage.clear();
  });

  it('starts unauthenticated while /auth/me resolves to null', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: { user: null } }),
    });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
  });

  it('authenticates via googleLogin and stores user in state', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { user: null } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'u1',
              username: 'aarav_12',
              email: 'aarav@gmail.com',
              isAdult: true,
              onboardingCompleted: true,
              role: 'USER',
              language: 'en',
              country: 'IN',
              avatarUrl: null,
              status: 'ONLINE',
            },
          },
        }),
      });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.googleLogin('valid-google-id-token');
    });

    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    expect(result.current.user?.username).toBe('aarav_12');
  });

  it('completes 18+ onboarding and updates user flags', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'u1',
              username: 'aarav_12',
              isAdult: false,
              onboardingCompleted: false,
              language: 'en',
              country: null,
              avatarUrl: null,
              status: 'ONLINE',
            },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'u1',
              username: 'aarav_12',
              isAdult: true,
              onboardingCompleted: true,
              language: 'te',
              country: 'IN',
              avatarUrl: null,
              status: 'ONLINE',
            },
          },
        }),
      });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

    await act(async () => {
      await result.current.completeOnboarding({
        dateOfBirth: '1999-04-10',
        acceptTerms: true,
        language: 'te',
        country: 'IN',
      });
    });

    await waitFor(() => expect(result.current.user?.isAdult).toBe(true));
    expect(result.current.user?.onboardingCompleted).toBe(true);
  });

  it('clears user cleanly on logout', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { user: { id: 'u1', username: 'aarav_12', status: 'ONLINE', language: 'en', country: null, avatarUrl: null } },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { message: 'Logged out' } }),
      });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

    await act(async () => {
      await result.current.logout();
    });

    await waitFor(() => expect(result.current.isAuthenticated).toBe(false));
    expect(result.current.user).toBeNull();
  });

  it('starts an instant 18+ guest session without mandatory Google login', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { user: null } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            wsToken: 'ws_guest_tok',
            user: {
              id: 'g1',
              username: 'guest_9f2a11c0',
              displayName: 'Guest',
              isAdult: true,
              onboardingCompleted: true,
              language: 'te',
              country: null,
              avatarUrl: null,
              status: 'ONLINE',
            },
          },
        }),
      });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      const res = await result.current.startGuestSession({
        confirmAdult: true,
        acceptTerms: true,
        language: 'te',
      });
      expect(res.wsToken).toBe('ws_guest_tok');
    });

    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    expect(result.current.user?.username).toBe('guest_9f2a11c0');
    expect(result.current.user?.isAdult).toBe(true);
  });

  it('requests and verifies a 6-digit Mail ID OTP cleanly', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { user: null } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { message: 'We sent a 6-digit verification code to plus@randomvibz.com.', expiresInSeconds: 600 },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'm1',
              email: 'plus@randomvibz.com',
              username: 'plus_ab12',
              displayName: 'Plus User',
              isAdult: true,
              onboardingCompleted: true,
              isPlus: true,
              plusTier: '1M',
              language: 'en',
              country: 'IN',
              avatarUrl: null,
              status: 'ONLINE',
            },
            tokens: {
              accessToken: 'mail-access-tok',
              refreshToken: 'mail-refresh-tok',
            },
          },
        }),
      });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      const otpRes = await result.current.requestEmailOtp({
        email: 'plus@randomvibz.com',
        turnstileToken: 'dev-turnstile-token',
      });
      expect(otpRes.expiresInSeconds).toBe(600);
    });

    await act(async () => {
      const verified = await result.current.verifyEmailOtp({
        email: 'plus@randomvibz.com',
        code: '123456',
        confirmAdult: true,
        country: 'IN',
        language: 'en',
      });
      expect(verified.email).toBe('plus@randomvibz.com');
      expect(verified.isPlus).toBe(true);
    });

    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    expect(result.current.user?.plusTier).toBe('1M');
    expect(result.current.isMembershipSession).toBe(true);
  });

  it('tracks Plus expiry strictly from verified server user and switches legacy sessions cleanly to guest', async () => {
    window.localStorage.setItem('isPlus', 'true');
    expect(
      isVerifiedPlusActive({
        id: 'g1',
        username: 'guest_abc',
        isPlus: true,
        plusExpiresAt: new Date(Date.now() + 60000).toISOString(),
      } as never)
    ).toBe(false);

    expect(
      isVerifiedPlusActive({
        id: 'u1',
        username: 'plus_user',
        isPlus: true,
        plusExpiresAt: new Date(Date.now() - 60000).toISOString(),
      } as never)
    ).toBe(false);

    expect(
      isVerifiedPlusActive({
        id: 'u1',
        username: 'plus_user',
        isPlus: true,
        plusExpiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      } as never)
    ).toBe(true);

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'u_legacy',
              email: 'old@example.com',
              username: 'danush_old',
              displayName: 'Danush',
              isAdult: true,
              isPlus: false,
              language: 'en',
              country: 'IN',
              avatarUrl: null,
              status: 'ONLINE',
            },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { message: 'Logged out' } }),
      });

    clearStoredTokens();
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.hasLegacyNonGuestSession).toBe(true);
    expect(result.current.isMembershipSession).toBe(false);
    expect(result.current.isPlusActive).toBe(false);

    await act(async () => {
      await result.current.switchToAnonymousGuest();
    });

    await waitFor(() => expect(result.current.user).toBeNull());
    expect(result.current.hasLegacyNonGuestSession).toBe(false);
  });
});

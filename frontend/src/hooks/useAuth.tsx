import { createContext, useContext, ReactNode, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  UserProfile,
  ApiResponse,
  OnboardingInput,
  UpdateProfileInput,
  GuestAuthInput,
  EmailLoginInput,
  EmailRegisterInput,
  RequestEmailOtpInput,
  VerifyEmailOtpInput,
} from '@randomvibz/shared';
import { getSavedDisplayName } from '../utils/displayName';
import { isVerifiedPlusActive } from '../utils/membership';
import {
  apiFetch,
  clearStoredTokens,
  getSessionMode,
  getStoredAccessToken,
  getStoredRefreshToken,
  setSessionMode,
  setStoredAccessToken,
  setStoredTokens,
} from '../utils/api';

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isPlusActive: boolean;
  isMembershipSession: boolean;
  hasLegacyNonGuestSession: boolean;
  googleLogin: (credential: string) => Promise<UserProfile>;
  emailLogin: (data: EmailLoginInput) => Promise<UserProfile>;
  emailRegister: (data: EmailRegisterInput) => Promise<UserProfile>;
  requestEmailOtp: (data: RequestEmailOtpInput) => Promise<{ message: string; expiresInSeconds: number }>;
  verifyEmailOtp: (data: VerifyEmailOtpInput) => Promise<UserProfile>;
  startGuestSession: (data: GuestAuthInput) => Promise<{ user: UserProfile; wsToken?: string }>;
  completeOnboarding: (data: OnboardingInput) => Promise<UserProfile>;
  logout: () => Promise<void>;
  switchToAnonymousGuest: () => Promise<void>;
  logoutAll: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (data: UpdateProfileInput) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const API_BASE = '/api';

interface AuthTokenPayload {
  tokens?: { accessToken?: string; refreshToken?: string };
}

async function fetchApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const tokenBefore = getStoredAccessToken();
  const res = await apiFetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const data = (await res.json()) as ApiResponse<unknown> & T;

  if (!res.ok) {
    if (res.status === 401 && tokenBefore && getStoredAccessToken() === tokenBefore) {
      setStoredAccessToken(null);
    }
    const err = new Error(data.error?.message || 'Request failed') as Error & { code?: string };
    err.code = data.error?.code;
    throw err;
  }

  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const {
    data: user = null,
    isPending,
    refetch,
  } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const tokenBefore = getStoredAccessToken();
      const sessionMode = getSessionMode();
      // Stop auto-loading Mail ID auth from HttpOnly cookies on anonymous chat routes
      if (typeof window !== 'undefined') {
        const path = window.location.pathname;
        const isChatRoute = path.startsWith('/chat/video') || path.startsWith('/chat/text');
        if (isChatRoute && !tokenBefore && sessionMode !== 'membership') {
          return null;
        }
      }
      try {
        const res = await fetchApi<ApiResponse<{ user: UserProfile | null }>>('/auth/me');
        if (!res.data?.user && tokenBefore && getStoredAccessToken() === tokenBefore) {
          setStoredAccessToken(null);
        }
        return res.data?.user ?? null;
      } catch {
        if (tokenBefore && getStoredAccessToken() === tokenBefore) {
          setStoredAccessToken(null);
        }
        return null;
      }
    },
    retry: false,
    staleTime: 1000 * 60 * 5,
  });

  const refreshUser = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const googleLoginMutation = useMutation({
    mutationFn: (credential: string) =>
      fetchApi<ApiResponse<{ user: UserProfile } & AuthTokenPayload>>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential }),
      }),
    onSuccess: (res) => {
      if (res.data?.tokens) {
        setStoredTokens(res.data.tokens);
      }
      setSessionMode('membership');
      if (res.data?.user) {
        queryClient.setQueryData(['auth', 'me'], res.data.user);
      }
    },
  });

  const emailLoginMutation = useMutation({
    mutationFn: (payload: EmailLoginInput) =>
      fetchApi<ApiResponse<{ user: UserProfile } & AuthTokenPayload>>('/auth/email/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      if (res.data?.tokens) {
        setStoredTokens(res.data.tokens);
      }
      setSessionMode('membership');
      if (res.data?.user) {
        queryClient.setQueryData(['auth', 'me'], res.data.user);
      }
    },
  });

  const emailRegisterMutation = useMutation({
    mutationFn: (payload: EmailRegisterInput) =>
      fetchApi<ApiResponse<{ user: UserProfile } & AuthTokenPayload>>('/auth/email/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      if (res.data?.tokens) {
        setStoredTokens(res.data.tokens);
      }
      setSessionMode('membership');
      if (res.data?.user) {
        queryClient.setQueryData(['auth', 'me'], res.data.user);
      }
    },
  });

  const requestOtpMutation = useMutation({
    mutationFn: (payload: RequestEmailOtpInput) =>
      fetchApi<ApiResponse<{ message: string; expiresInSeconds: number }>>('/auth/email/request-otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });

  const verifyOtpMutation = useMutation({
    mutationFn: (payload: VerifyEmailOtpInput) =>
      fetchApi<ApiResponse<{ user: UserProfile } & AuthTokenPayload>>('/auth/email/verify-otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      if (res.data?.tokens) {
        setStoredTokens(res.data.tokens);
      }
      setSessionMode('membership');
      if (res.data?.user) {
        queryClient.setQueryData(['auth', 'me'], res.data.user);
      }
    },
  });

  const guestSessionMutation = useMutation({
    mutationFn: (payload: GuestAuthInput) => {
      const savedName = payload.displayName ?? getSavedDisplayName();
      return fetchApi<ApiResponse<{ user: UserProfile; wsToken?: string } & AuthTokenPayload>>(
        '/auth/guest',
        {
          method: 'POST',
          body: JSON.stringify(savedName ? { ...payload, displayName: savedName } : payload),
        }
      );
    },
    onSuccess: (res) => {
      if (res.data?.tokens) {
        setStoredTokens(res.data.tokens);
      }
      setSessionMode('guest');
      if (res.data?.user) {
        queryClient.setQueryData(['auth', 'me'], res.data.user);
      }
    },
  });

  const onboardingMutation = useMutation({
    mutationFn: (payload: OnboardingInput) =>
      fetchApi<ApiResponse<{ user: UserProfile }>>('/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      if (res.data?.user) {
        queryClient.setQueryData(['auth', 'me'], res.data.user);
      }
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => {
      const refreshToken = getStoredRefreshToken();
      return fetchApi<ApiResponse>('/auth/logout', {
        method: 'POST',
        body: refreshToken ? JSON.stringify({ refreshToken }) : undefined,
      });
    },
    onSettled: () => {
      clearStoredTokens();
      queryClient.setQueryData(['auth', 'me'], null);
      queryClient.clear();
    },
  });

  const logoutAllMutation = useMutation({
    mutationFn: () => fetchApi<ApiResponse>('/auth/logout-all', { method: 'POST' }),
    onSettled: () => {
      clearStoredTokens();
      queryClient.setQueryData(['auth', 'me'], null);
      queryClient.clear();
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => fetchApi<ApiResponse>('/user/account', { method: 'DELETE' }),
    onSuccess: () => {
      clearStoredTokens();
      queryClient.setQueryData(['auth', 'me'], null);
      queryClient.clear();
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (payload: UpdateProfileInput) =>
      fetchApi<ApiResponse<{ user: UserProfile }>>('/user/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      if (res.data?.user) {
        queryClient.setQueryData(['auth', 'me'], res.data.user);
      }
    },
  });

  const googleLogin = useCallback(
    async (credential: string) => {
      const res = await googleLoginMutation.mutateAsync(credential);
      return res.data!.user;
    },
    [googleLoginMutation]
  );

  const emailLogin = useCallback(
    async (data: EmailLoginInput) => {
      const res = await emailLoginMutation.mutateAsync(data);
      return res.data!.user;
    },
    [emailLoginMutation]
  );

  const emailRegister = useCallback(
    async (data: EmailRegisterInput) => {
      const savedName = data.displayName ?? getSavedDisplayName();
      const res = await emailRegisterMutation.mutateAsync(
        savedName ? { ...data, displayName: savedName } : data
      );
      return res.data!.user;
    },
    [emailRegisterMutation]
  );

  const requestEmailOtp = useCallback(
    async (data: RequestEmailOtpInput) => {
      const res = await requestOtpMutation.mutateAsync(data);
      return res.data!;
    },
    [requestOtpMutation]
  );

  const verifyEmailOtp = useCallback(
    async (data: VerifyEmailOtpInput) => {
      const savedName = data.displayName ?? getSavedDisplayName();
      const res = await verifyOtpMutation.mutateAsync(
        savedName ? { ...data, displayName: savedName } : data
      );
      return res.data!.user;
    },
    [verifyOtpMutation]
  );

  const startGuestSession = useCallback(
    async (data: GuestAuthInput) => {
      const res = await guestSessionMutation.mutateAsync(data);
      return res.data!;
    },
    [guestSessionMutation]
  );

  const completeOnboarding = useCallback(
    async (data: OnboardingInput) => {
      const res = await onboardingMutation.mutateAsync(data);
      return res.data!.user;
    },
    [onboardingMutation]
  );

  const logout = useCallback(async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch {
      clearStoredTokens();
      queryClient.setQueryData(['auth', 'me'], null);
    }
    setSessionMode('guest');
  }, [logoutMutation, queryClient]);

  const switchToAnonymousGuest = useCallback(async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch {
      clearStoredTokens();
      queryClient.setQueryData(['auth', 'me'], null);
    }
    setSessionMode('guest');
  }, [logoutMutation, queryClient]);

  const logoutAll = useCallback(async () => {
    await logoutAllMutation.mutateAsync();
    setSessionMode('guest');
  }, [logoutAllMutation]);

  const deleteAccount = useCallback(async () => {
    await deleteAccountMutation.mutateAsync();
    setSessionMode('guest');
  }, [deleteAccountMutation]);

  const updateProfile = useCallback(
    async (data: UpdateProfileInput) => {
      const res = await updateProfileMutation.mutateAsync(data);
      return res.data!.user;
    },
    [updateProfileMutation]
  );

  const isGuestAccount = Boolean(user?.username?.startsWith('guest_'));
  const isPlusActive = isVerifiedPlusActive(user);
  const currentSessionMode = getSessionMode();
  const isMembershipSession = Boolean(
    user && !isGuestAccount && (currentSessionMode === 'membership' || isPlusActive)
  );
  const hasLegacyNonGuestSession = Boolean(
    user && !isGuestAccount && !isMembershipSession
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading: isPending,
        isPlusActive,
        isMembershipSession,
        hasLegacyNonGuestSession,
        googleLogin,
        emailLogin,
        emailRegister,
        requestEmailOtp,
        verifyEmailOtp,
        startGuestSession,
        completeOnboarding,
        logout,
        switchToAnonymousGuest,
        logoutAll,
        deleteAccount,
        refreshUser,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

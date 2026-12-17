import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserProfile, ApiResponse } from '@randomvibz/shared';

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (data: SignupData) => Promise<void>;
  googleLogin: (credential: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
}

interface SignupData {
  email: string;
  username: string;
  password: string;
  dateOfBirth: string;
  country?: string;
  language?: string;
}

const AuthContext = createContext<AuthContextType | null>(null);

const API_BASE = '/api';

async function fetchApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include',
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error?.message || 'Request failed');
  }

  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  // Fetch current user on mount
  const { data: userData, refetch } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => fetchApi<ApiResponse<{ user: UserProfile }>>('/auth/me').then(r => r.data?.user || null),
    retry: false,
    staleTime: 1000 * 60 * 5,
  });

  useEffect(() => {
    if (userData) {
      setUser(userData);
    }
    setIsLoading(false);
  }, [userData]);

  const refreshUser = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const loginMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      fetchApi<ApiResponse<{ user: UserProfile; tokens: any }>>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    onSuccess: (data) => {
      if (data.data?.user) {
        setUser(data.data.user);
        queryClient.setQueryData(['auth', 'me'], data.data.user);
      }
    },
  });

  const signupMutation = useMutation({
    mutationFn: (data: SignupData) =>
      fetchApi<ApiResponse<{ user: UserProfile; tokens: any }>>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: (data) => {
      if (data.data?.user) {
        setUser(data.data.user);
        queryClient.setQueryData(['auth', 'me'], data.data.user);
      }
    },
  });

  const googleLoginMutation = useMutation({
    mutationFn: (credential: string) =>
      fetchApi<ApiResponse<{ user: UserProfile; tokens: any }>>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential }),
      }),
    onSuccess: (data) => {
      if (data.data?.user) {
        setUser(data.data.user);
        queryClient.setQueryData(['auth', 'me'], data.data.user);
      }
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => fetchApi<ApiResponse>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      setUser(null);
      queryClient.setQueryData(['auth', 'me'], null);
      queryClient.clear();
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (data: Partial<UserProfile>) =>
      fetchApi<ApiResponse<{ user: UserProfile }>>('/user/profile', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: (data) => {
      if (data.data?.user) {
        setUser(data.data.user);
        queryClient.setQueryData(['auth', 'me'], data.data.user);
      }
    },
  });

  const login = useCallback(async (email: string, password: string) => {
    await loginMutation.mutateAsync({ email, password });
  }, [loginMutation]);

  const signup = useCallback(async (data: SignupData) => {
    await signupMutation.mutateAsync(data);
  }, [signupMutation]);

  const googleLogin = useCallback(async (credential: string) => {
    await googleLoginMutation.mutateAsync(credential);
  }, [googleLoginMutation]);

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
  }, [logoutMutation]);

  const updateProfile = useCallback(async (data: Partial<UserProfile>) => {
    await updateProfileMutation.mutateAsync(data);
  }, [updateProfileMutation]);

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    signup,
    googleLogin,
    logout,
    refreshUser,
    updateProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
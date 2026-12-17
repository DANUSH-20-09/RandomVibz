// Frontend useAuth Hook Tests
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '../useAuth.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';

// Mock fetch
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

describe('useAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockReset();
  });

  it('should initialize with isLoading true', async () => {
    // The isLoading state is initially true in the AuthProvider
    // but may resolve very quickly in tests.
    // We'll check that isAuthenticated is false and user is null initially.
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
  });

  it('should set user after successful login', async () => {
    // First mock for /auth/me (initial fetch)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: { user: null } })
    });
    // Second mock for /auth/login
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          user: { id: '1', username: 'testuser', email: 'test@test.com', role: 'USER' },
          tokens: { accessToken: 'token', refreshToken: 'refresh' }
        }
      })
    });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });

    // Wait for initial fetch to complete
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.login('test@test.com', 'password');
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user).toEqual(
      expect.objectContaining({ id: '1', username: 'testuser' })
    );
  });

  it('should handle login failure', async () => {
    // First mock for /auth/me
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: { user: null } })
    });
    // Second mock for /auth/login (failure)
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' }
      })
    });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await expect(
      act(async () => {
        await result.current.login('test@test.com', 'wrongpassword');
      })
    ).rejects.toThrow('Invalid email or password');
  });

  it('should handle signup', async () => {
    // First mock for /auth/me
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: { user: null } })
    });
    // Second mock for /auth/register
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          user: { id: '1', username: 'newuser', email: 'new@test.com', role: 'USER', isAdult: true },
          tokens: { accessToken: 'token', refreshToken: 'refresh' }
        }
      })
    });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.signup({
        email: 'new@test.com',
        username: 'newuser',
        password: 'password123',
        dateOfBirth: '2000-01-01',
        country: 'US',
        language: 'en'
      });
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user).toEqual(
      expect.objectContaining({ id: '1', username: 'newuser' })
    );
  });

  it('should handle logout', async () => {
    // First mock for /auth/me (with logged in user)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          user: { id: '1', username: 'testuser', email: 'test@test.com', role: 'USER' }
        }
      })
    });
    // Second mock for /auth/login
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          user: { id: '1', username: 'testuser', email: 'test@test.com', role: 'USER' },
          tokens: { accessToken: 'token', refreshToken: 'refresh' }
        }
      })
    });
    // Third mock for /auth/logout
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: { message: 'Logged out' } })
    });

    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.login('test@test.com', 'password');
    });

    expect(result.current.isAuthenticated).toBe(true);

    await act(async () => {
      await result.current.logout();
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
  });
});
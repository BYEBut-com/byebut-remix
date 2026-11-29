/**
 * Auth Store — integration tests (flujo login/logout/updateUserProfile
 * contra fetch + Supabase mockeados). Complementa auth-store.test.ts.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: {
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      setSession: vi.fn(() =>
        Promise.resolve({ data: { session: null, user: null }, error: null })
      ),
      signOut: vi.fn(() => Promise.resolve({ error: null })),
      signInWithPassword: vi.fn(() =>
        Promise.resolve({ data: { session: null, user: null }, error: null })
      ),
      signUp: vi.fn(() => Promise.resolve({ data: { session: null, user: null }, error: null })),
      updateUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
  })),
}));

import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/contexts/auth-store';

// Mock fetch globally
global.fetch = vi.fn();

const mockSession = {
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
  user: {
    id: 'user-123',
    email: 'test@example.com',
    app_metadata: {},
    user_metadata: { displayName: 'Test User' },
    aud: 'authenticated',
    created_at: new Date().toISOString(),
  },
};

const mockAuthUser = {
  id: 'user-123',
  email: 'test@example.com',
  app_metadata: {},
  user_metadata: { displayName: 'Test User' },
  aud: 'authenticated',
  created_at: new Date().toISOString(),
};

const mockAuthPayload = {
  message: 'Login successful',
  userId: 'user-123',
  email: 'test@example.com',
  displayName: 'Test User',
  user: mockAuthUser,
  token: 'access-token',
  refreshToken: 'refresh-token',
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
};

describe('Auth Store (integration flow)', () => {
  beforeEach(() => {
    // Reset store before each test
    useAuthStore.getState().reset();
    vi.clearAllMocks();
    vi.mocked(supabase!.auth.setSession).mockResolvedValue({
      data: { session: mockSession, user: mockSession.user },
      error: null,
    } as never);
  });

  it('should initialize with no user', () => {
    const { result } = renderHook(() => useAuthStore());

    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('should set user on login', async () => {
    const mockResponse = mockAuthPayload;

    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockResponse,
    });

    const { result } = renderHook(() => useAuthStore());

    await act(async () => {
      await result.current.login('test@example.com', 'password123');
    });

    expect(result.current.user).not.toBeNull();
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('should clear user on logout', async () => {
    const loginResponse = mockAuthPayload;

    const logoutResponse = {
      message: 'Logged out successfully',
    };

    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => loginResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => logoutResponse,
      });

    const { result } = renderHook(() => useAuthStore());

    await act(async () => {
      await result.current.login('test@example.com', 'password123');
    });

    expect(result.current.isAuthenticated).toBe(true);

    await act(async () => {
      await result.current.logout();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('should update user profile', async () => {
    const loginResponse = mockAuthPayload;

    const updateResponse = {
      message: 'Profile updated successfully',
    };

    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => loginResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => updateResponse,
      });

    const { result } = renderHook(() => useAuthStore());

    await act(async () => {
      await result.current.login('test@example.com', 'password123');
    });

    await act(async () => {
      await result.current.updateUserProfile({ displayName: 'Updated Name' });
    });

    expect(result.current.user?.user_metadata?.displayName).toBe('Updated Name');
  });
});

/**
 * Auth Store Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { Session, User } from '@supabase/supabase-js';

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
import { useAuthStore } from './auth-store';

// Mock fetch
global.fetch = vi.fn();

const mockUser = {
  id: 'user-123',
  email: 'test@example.com',
  app_metadata: {},
  user_metadata: { displayName: 'Test User' },
  aud: 'authenticated',
  created_at: new Date().toISOString(),
} as User;
const mockSession = {
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
  user: mockUser,
} satisfies Session;

describe('Auth Store', () => {
  beforeEach(() => {
    // Reset store before each test
    useAuthStore.getState().reset();
    vi.clearAllMocks();
    vi.mocked(supabase.auth.setSession).mockResolvedValue({
      data: { session: mockSession, user: mockUser },
      error: null,
    });
  });

  describe('initial state', () => {
    it('should have correct initial state', () => {
      const { result } = renderHook(() => useAuthStore());

      expect(result.current.user).toBeNull();
      expect(result.current.session).toBeNull();
      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.loading).toBe(false);
    });
  });

  describe('login', () => {
    it('should login successfully with valid credentials', async () => {
      const mockResponse = {
        message: 'Login successful',
        userId: 'user-123',
        email: 'test@example.com',
        displayName: 'Test User',
        user: mockUser,
        token: 'access-token',
        refreshToken: 'refresh-token',
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      };

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const { result } = renderHook(() => useAuthStore());

      await act(async () => {
        await result.current.login('test@example.com', 'password123');
      });

      expect(result.current.isAuthenticated).toBe(true);
      expect(result.current.user).not.toBeNull();
      expect(result.current.user?.email).toBe('test@example.com');
      expect(result.current.actionSuccess).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/auth\/login$/),
        expect.objectContaining({
          method: 'POST',
          credentials: 'include',
          body: JSON.stringify({ email: 'test@example.com', password: 'password123' }),
        })
      );
    });

    it('should handle login failure with invalid credentials', async () => {
      (global.fetch as any).mockResolvedValueOnce({
        ok: false,
        json: async () => ({ message: 'Invalid email or password' }),
      });

      const { result } = renderHook(() => useAuthStore());

      await act(async () => {
        try {
          await result.current.login('test@example.com', 'wrong-password');
        } catch (error) {
          expect(error).toBeInstanceOf(Error);
        }
      });

      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.actionError).toBe('Invalid email or password');
    });
  });

  describe('register', () => {
    it('should register successfully with valid data', async () => {
      const mockResponse = {
        message: 'User registered successfully',
        userId: 'user-123',
        email: 'test@example.com',
        displayName: 'Test User',
        user: mockUser,
        token: 'access-token',
        refreshToken: 'refresh-token',
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      };

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const { result } = renderHook(() => useAuthStore());

      await act(async () => {
        await result.current.register('test@example.com', 'password123', 'Test User');
      });

      expect(result.current.isAuthenticated).toBe(true);
      expect(result.current.user?.email).toBe('test@example.com');
      expect(result.current.actionSuccess).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/auth\/register$/),
        expect.objectContaining({
          method: 'POST',
          credentials: 'include',
          body: JSON.stringify({
            email: 'test@example.com',
            password: 'password123',
            displayName: 'Test User',
            userType: 'family',
          }),
        })
      );
    });

    it('does not authenticate until email confirmation provides a real session', async () => {
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          userId: 'user-123',
          email: 'test@example.com',
          user: mockUser,
          token: null,
          refreshToken: null,
        }),
      });

      const { result } = renderHook(() => useAuthStore());

      await act(async () => {
        await result.current.register('test@example.com', 'password123', 'Test User');
      });

      expect(result.current.actionSuccess).toBe(true);
      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.session).toBeNull();
    });
  });

  describe('logout', () => {
    it('should logout successfully', async () => {
      (global.fetch as any)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            userId: 'user-123',
            email: 'test@example.com',
            user: mockUser,
            token: 'access-token',
            refreshToken: 'refresh-token',
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ message: 'Logged out successfully' }),
        });

      const { result } = renderHook(() => useAuthStore());

      // First login
      await act(async () => {
        await result.current.login('test@example.com', 'password123');
      });

      expect(result.current.isAuthenticated).toBe(true);

      // Then logout
      await act(async () => {
        await result.current.logout();
      });

      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.user).toBeNull();
      expect(result.current.session).toBeNull();
    });
  });

  describe('updateUserProfile', () => {
    it('should update user profile successfully', async () => {
      const loginResponse = {
        message: 'Login successful',
        userId: 'user-123',
        email: 'test@example.com',
        displayName: 'Test User',
        user: mockUser,
        token: 'access-token',
        refreshToken: 'refresh-token',
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      };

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

      // First login
      await act(async () => {
        await result.current.login('test@example.com', 'password123');
      });

      // Then update profile
      await act(async () => {
        await result.current.updateUserProfile({ displayName: 'Updated Name' });
      });

      expect(result.current.user?.user_metadata?.displayName).toBe('Updated Name');
      expect(result.current.actionSuccess).toBe(true);
    });
  });

  describe('setAuthData', () => {
    it('should establish a Supabase session from an external auth response', async () => {
      const { result } = renderHook(() => useAuthStore());

      await act(async () => {
        await result.current.setAuthData({
          token: 'test-token',
          refreshToken: 'test-refresh-token',
          isAuthenticated: true,
        });
      });

      expect(result.current.isAuthenticated).toBe(true);
      expect(result.current.session).not.toBeNull();
      expect(supabase.auth.setSession).toHaveBeenCalledWith({
        access_token: 'test-token',
        refresh_token: 'test-refresh-token',
      });
    });
  });

  describe('clearActionState', () => {
    it('should clear action state', () => {
      const { result } = renderHook(() => useAuthStore());

      act(() => {
        result.current.setActionError('Test error');
      });

      expect(result.current.actionError).toBe('Test error');

      act(() => {
        result.current.clearActionState();
      });

      expect(result.current.actionError).toBeNull();
      expect(result.current.actionLoading).toBe(false);
      expect(result.current.actionSuccess).toBe(false);
    });
  });
});

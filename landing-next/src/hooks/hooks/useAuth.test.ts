// @ts-nocheck
/**
 * useAuth Hook Tests
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAuth } from './useAuth';
import * as supabaseLib from '../../lib/supabase';

// Mock Supabase
vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(),
    },
  },
  getCurrentSession: vi.fn(),
  signUpWithEmail: vi.fn(),
  signInWithEmail: vi.fn(),
  signOut: vi.fn(),
  initialAuthState: {
    session: null,
    user: null,
    loading: true,
  },
}));

// Mock useAuthStore
vi.mock('../../contexts/auth-store', () => ({
  useAuthStore: {
    getState: vi.fn(() => ({
      logout: vi.fn().mockResolvedValue({ error: null }),
    })),
  },
}));

describe('useAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with loading state', () => {
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });

      const { result } = renderHook(() => useAuth());

      expect(result.current.loading).toBe(true);
      expect(result.current.isAuthenticated).toBe(false);
    });

    it('should load session on mount', async () => {
      const mockSession = {
        user: { id: '123', email: 'test@example.com' },
        access_token: 'token',
      };

      vi.mocked(supabaseLib.getCurrentSession).mockResolvedValue(mockSession as any);
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.session).toEqual(mockSession);
      expect(result.current.isAuthenticated).toBe(true);
    });

    it('should handle initialization errors', async () => {
      vi.mocked(supabaseLib.getCurrentSession).mockRejectedValue(new Error('Auth error'));
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.session).toBe(null);
      expect(result.current.isAuthenticated).toBe(false);
    });
  });

  describe('register', () => {
    it('should register successfully', async () => {
      const mockData = {
        user: { id: '123', email: 'test@example.com' },
        session: { access_token: 'token' },
      };

      vi.mocked(supabaseLib.getCurrentSession).mockResolvedValue(null);
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });
      vi.mocked(supabaseLib.signUpWithEmail).mockResolvedValue({ data: mockData, error: null });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const response = await result.current.register(
          'test@example.com',
          'password123',
          'Test User'
        );
        expect(response.data).toEqual(mockData);
        expect(response.error).toBe(null);
      });

      await waitFor(() => {
        expect(result.current.actionState.success).toBe(true);
      });
      expect(result.current.actionState.loading).toBe(false);
    });

    it('should handle registration errors', async () => {
      const mockError = { message: 'Email already exists' };

      vi.mocked(supabaseLib.getCurrentSession).mockResolvedValue(null);
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });
      vi.mocked(supabaseLib.signUpWithEmail).mockResolvedValue({ data: null, error: mockError });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const response = await result.current.register(
          'test@example.com',
          'password123',
          'Test User'
        );
        expect(response.data).toBe(null);
        expect(response.error).toBe('Email already exists');
        expect(result.current.actionState.success).toBe(false);
      });

      await waitFor(() => {
        expect(result.current.actionState.error).toBe('Email already exists');
      });
    });
  });

  describe('login', () => {
    it('should login successfully', async () => {
      const mockData = {
        user: { id: '123', email: 'test@example.com' },
        session: { access_token: 'token' },
      };

      vi.mocked(supabaseLib.getCurrentSession).mockResolvedValue(null);
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });
      vi.mocked(supabaseLib.signInWithEmail).mockResolvedValue({ data: mockData, error: null });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const response = await result.current.login('test@example.com', 'password123');
        expect(response.data).toEqual(mockData);
        expect(response.error).toBe(null);
      });

      await waitFor(() => {
        expect(result.current.actionState.success).toBe(true);
      });
    });

    it('should handle login errors', async () => {
      const mockError = { message: 'Invalid credentials' };

      vi.mocked(supabaseLib.getCurrentSession).mockResolvedValue(null);
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });
      vi.mocked(supabaseLib.signInWithEmail).mockResolvedValue({ data: null, error: mockError });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const response = await result.current.login('test@example.com', 'wrongpassword');

        expect(response.data).toBe(null);
        expect(response.error).toBe('Invalid credentials');
        expect(result.current.actionState.success).toBe(false);
      });
    });
  });

  describe('logout', () => {
    it('should logout successfully', async () => {
      vi.mocked(supabaseLib.getCurrentSession).mockResolvedValue(null);
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const response = await result.current.logout();
        expect(response.error).toBe(null);
      });

      await waitFor(() => {
        expect(result.current.actionState.success).toBe(true);
      });
    });

    it('should handle logout errors', async () => {
      const mockError = new Error('Logout failed');
      const { useAuthStore } = await import('../../contexts/auth-store');
      vi.mocked(useAuthStore.getState).mockReturnValue({
        logout: vi.fn().mockRejectedValue(mockError),
      });

      vi.mocked(supabaseLib.getCurrentSession).mockResolvedValue(null);
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const response = await result.current.logout();

        expect(response.error).toBe('Logout failed');
        expect(result.current.actionState.success).toBe(false);
      });
    });
  });

  describe('clearActionState', () => {
    it('should clear action state', async () => {
      vi.mocked(supabaseLib.getCurrentSession).mockResolvedValue(null);
      vi.mocked(supabaseLib.supabase.auth.onAuthStateChange).mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      // Set some action state
      await act(async () => {
        result.current.actionState = { loading: true, error: 'test error', success: false };
      });

      // Clear it
      act(() => {
        result.current.clearActionState();
      });

      expect(result.current.actionState).toEqual({
        loading: false,
        error: null,
        success: false,
      });
    });
  });
});

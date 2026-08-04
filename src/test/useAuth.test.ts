/**
 * useAuth Hook Tests
 *
 * Tests authentication state management and actions.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAuth } from '../hooks/useAuth';
import * as supabaseModule from '../lib/supabase';

// Mock Supabase module
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      getSession: vi.fn(),
      refreshSession: vi.fn(),
      signOut: vi.fn(),
    },
  },
  initialAuthState: {
    session: null,
    user: null,
    loading: true,
  },
  signUpWithEmail: vi.fn(),
  signInWithEmail: vi.fn(),
  signOut: vi.fn(),
  getCurrentSession: vi.fn(),
}));

describe('useAuth Hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes with loading state', () => {
    const { result } = renderHook(() => useAuth());
    
    expect(result.current.loading).toBe(true);
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('fetches current session on mount', async () => {
    const mockSession = { user: { id: '123', email: 'test@example.com' } };
    (supabaseModule.getCurrentSession as any).mockResolvedValue(mockSession);

    const { result } = renderHook(() => useAuth());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(supabaseModule.getCurrentSession).toHaveBeenCalled();
  });

  it('handles registration successfully', async () => {
    const mockData = { user: { id: '123', email: 'test@example.com' } };
    (supabaseModule.signUpWithEmail as any).mockResolvedValue({ data: mockData, error: null });

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      const response = await result.current.register('test@example.com', 'password123', 'Test User');
      expect(response.error).toBeNull();
      expect(response.data).toEqual(mockData);
    });

    expect(result.current.actionState.success).toBe(true);
    expect(result.current.actionState.loading).toBe(false);
  });

  it('handles registration errors', async () => {
    const mockError = { message: 'Email already exists' };
    (supabaseModule.signUpWithEmail as any).mockResolvedValue({ data: null, error: mockError });

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      const response = await result.current.register('test@example.com', 'password123');
      expect(response.error).toBe('Email already exists');
    });

    expect(result.current.actionState.success).toBe(false);
    expect(result.current.actionState.error).toBe('Email already exists');
  });

  it('handles login successfully', async () => {
    const mockData = { user: { id: '123', email: 'test@example.com' } };
    (supabaseModule.signInWithEmail as any).mockResolvedValue({ data: mockData, error: null });

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      const response = await result.current.login('test@example.com', 'password123');
      expect(response.error).toBeNull();
      expect(response.data).toEqual(mockData);
    });

    expect(result.current.actionState.success).toBe(true);
  });

  it('handles login errors', async () => {
    const mockError = { message: 'Invalid credentials' };
    (supabaseModule.signInWithEmail as any).mockResolvedValue({ data: null, error: mockError });

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      const response = await result.current.login('test@example.com', 'wrongpassword');
      expect(response.error).toBe('Invalid credentials');
    });

    expect(result.current.actionState.success).toBe(false);
  });

  it('handles logout successfully', async () => {
    (supabaseModule.signOut as any).mockResolvedValue({ error: null });

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      const response = await result.current.logout();
      expect(response.error).toBeNull();
    });

    expect(result.current.actionState.success).toBe(true);
    expect(supabaseModule.signOut).toHaveBeenCalled();
  });

  it('clears action state', () => {
    const { result } = renderHook(() => useAuth());

    act(() => {
      result.current.clearActionState();
    });

    expect(result.current.actionState).toEqual({
      loading: false,
      error: null,
      success: false,
    });
  });

  it('sets loading state during actions', async () => {
    (supabaseModule.signInWithEmail as any).mockImplementation(
      () => new Promise(resolve => setTimeout(() => resolve({ data: null, error: null }), 100))
    );

    const { result } = renderHook(() => useAuth());

    act(() => {
      result.current.login('test@example.com', 'password');
    });

    expect(result.current.actionState.loading).toBe(true);

    // Wait for promise to resolve
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 150));
    });
  });
});

/**
 * useAuth Hook Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAuthStore } from '@/contexts/auth-store';

// Mock fetch globally
global.fetch = vi.fn();

describe('useAuth', () => {
  beforeEach(() => {
    // Reset store before each test
    useAuthStore.getState().reset();
    vi.clearAllMocks();
  });

  it('should initialize with no user', () => {
    const { result } = renderHook(() => useAuthStore());

    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('should set user on login', async () => {
    const mockResponse = {
      message: 'Login successful',
      userId: 'user-123',
      email: 'test@example.com',
      displayName: 'Test User',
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

    expect(result.current.user).not.toBeNull();
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('should clear user on logout', async () => {
    const loginResponse = {
      message: 'Login successful',
      userId: 'user-123',
      email: 'test@example.com',
      displayName: 'Test User',
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    };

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
    const loginResponse = {
      message: 'Login successful',
      userId: 'user-123',
      email: 'test@example.com',
      displayName: 'Test User',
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

    await act(async () => {
      await result.current.login('test@example.com', 'password123');
    });

    await act(async () => {
      await result.current.updateUserProfile({ displayName: 'Updated Name' });
    });

    expect(result.current.user?.user_metadata?.displayName).toBe('Updated Name');
  });
});

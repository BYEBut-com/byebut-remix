/**
 * API Client Tests
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import apiClient, { authenticatedFetch } from './api';
import { useAuthStore } from '@/contexts/auth-store';

describe('API Client', () => {
  beforeEach(() => {
    // Reset fetch mock
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().reset();
  });

  it('should have API structure', () => {
    expect(apiClient).toBeDefined();
    expect(apiClient.auth).toBeDefined();
    expect(apiClient.devices).toBeDefined();
  });

  it('should make auth request structure', async () => {
    const mockResponse = { data: { test: 'value' } };
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    });

    // Test structure only, actual functionality would need proper mock
    expect(apiClient.auth).toBeDefined();
  });

  it('sends authenticated IDE requests through the configured API with cookie credentials', async () => {
    useAuthStore.getState().setAuthData({
      token: 'session-token',
      refreshToken: 'refresh-token',
      isAuthenticated: true,
      user: { id: 'test-user', email: 'test@example.com', displayName: 'Test User' },
    });
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true, status: 200 });

    await authenticatedFetch('/api/agent/status', { cache: 'no-store' });

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/agent\/status$/),
      expect.objectContaining({
        credentials: 'include',
        headers: expect.any(Headers),
      })
    );
    const [, request] = vi.mocked(global.fetch).mock.calls[0];
    expect(new Headers(request?.headers).get('Authorization')).toBe('Bearer session-token');
  });
});

/**
 * API Client Tests
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Session, User } from '@supabase/supabase-js';
import apiClient, { authenticatedFetch, buildApiUrl } from './api';
import { useAuthStore } from '@/contexts/auth-store';

describe('API Client', () => {
  beforeEach(() => {
    // Reset fetch mock
    global.fetch = vi.fn();
  });

  it('keeps the API prefix for configured absolute backend URLs', () => {
    expect(buildApiUrl('/api/auth/login', 'https://api.example.test')).toBe(
      'https://api.example.test/api/auth/login'
    );
    expect(buildApiUrl('/api/auth/login', 'http://127.0.0.1:3002')).toBe(
      'http://127.0.0.1:3002/api/auth/login'
    );
  });

  it('avoids duplicating the prefix for the same-origin API rewrite', () => {
    expect(buildApiUrl('/api/auth/login', '/api')).toBe('/api/auth/login');
    expect(buildApiUrl('/api/auth/login', '/api/')).toBe('/api/auth/login');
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
    const user = {
      id: 'test-user',
      email: 'test@example.com',
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    } as User;
    useAuthStore.getState().setSession({
      access_token: 'session-token',
      refresh_token: 'refresh-token',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: 'bearer',
      user,
    } satisfies Session);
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

// @ts-nocheck
/**
 * API Library Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  request,
  getRequestLogs,
  authApi,
  organizationsApi,
  type ApiResponse,
  apiCache,
} from '../api';
import * as supabaseLib from '../supabase';

vi.mock('../supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      refreshSession: vi.fn(),
    },
  },
}));

// Mock fetch
global.fetch = vi.fn();

describe('API Library', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Clear API cache
    apiCache.clear();
    // Mock environment variables (Next.js uses NEXT_PUBLIC_ not VITE_)
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3002');
    // Mock localStorage
    Object.defineProperty(global, 'localStorage', {
      value: {
        getItem: vi.fn(),
        setItem: vi.fn(),
        removeItem: vi.fn(),
      },
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('request function', () => {
    it('should make successful GET request', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      (global.fetch as any).mockResolvedValue(mockResponse);
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });

      const result = await request<{ data: string }>('GET', '/api/test');

      expect(result.data).toEqual({ data: 'test' });
      expect(result.error).toBe(null);
      expect(result.status).toBe(200);
    });

    it('should make successful POST request', async () => {
      const mockResponse = {
        ok: true,
        status: 201,
        json: async () => ({ id: '123', name: 'Test' }),
      };
      
      (global.fetch as any).mockResolvedValue(mockResponse);
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });

      const result = await request<{ id: string; name: string }>(
        'POST',
        '/api/test',
        { name: 'Test' }
      );

      expect(result.data).toEqual({ id: '123', name: 'Test' });
      expect(result.status).toBe(201);
    });

    it('should use localStorage token when available', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      (global as any).localStorage.getItem.mockReturnValue('local-token');
      (global.fetch as any).mockResolvedValue(mockResponse);

      const result = await request('GET', '/api/test');

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3002/api/test',
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': 'Bearer local-token',
          }),
        })
      );
    });

    it('should handle 401 errors with token refresh', async () => {
      const mockResponse401 = {
        ok: false,
        status: 401,
        json: async () => ({ error: 'Unauthorized' }),
      };
      
      const mockResponse200 = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession)
        .mockResolvedValueOnce({
          data: { session: { access_token: 'expired-token' } },
          error: null,
        })
        .mockResolvedValueOnce({
          data: { session: { access_token: 'new-token' } },
          error: null,
        });
      
      vi.mocked(supabaseLib.supabase.auth.refreshSession).mockResolvedValue({
        data: { session: { access_token: 'new-token' } },
        error: null,
      });
      
      (global.fetch as any)
        .mockResolvedValueOnce(mockResponse401)
        .mockResolvedValueOnce(mockResponse200);

      const result = await request('GET', '/api/test');

      expect(result.data).toEqual({ data: 'test' });
      expect(supabaseLib.supabase.auth.refreshSession).toHaveBeenCalled();
    });

    it('should handle 5xx errors with retries', async () => {
      const mockResponse500 = {
        ok: false,
        status: 500,
        json: async () => ({ error: 'Server error' }),
      };
      
      const mockResponse200 = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any)
        .mockResolvedValueOnce(mockResponse500)
        .mockResolvedValueOnce(mockResponse200);

      const result = await request('GET', '/api/test');

      expect(result.data).toEqual({ data: 'test' });
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should handle network errors with retries', async () => {
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any)
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ data: 'test' }),
        });

      const result = await request('GET', '/api/test');

      expect(result.data).toEqual({ data: 'test' });
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should fail after max retries', async () => {
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockRejectedValue(new Error('Network error'));

      const result = await request('GET', '/api/test');

      expect(result.data).toBe(null);
      expect(result.error).toContain('error'); // Contains error message
      expect(result.status).toBe(0);
    });

    it('should handle timeout correctly', async () => {
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      // Mock fetch to reject with timeout/abort error
      (global.fetch as any).mockRejectedValue(new Error('The operation was aborted'));

      const result = await request('GET', '/api/test', null, { timeout: 100 });

      expect(result.data).toBe(null);
      // Accept either timeout or aborted error messages
      expect(result.error).toMatch(/(timeout|aborted)/i);
    });

    it('should include query parameters', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockResolvedValue(mockResponse);

      const result = await request('GET', '/api/test', null, {
        queryParams: { page: 1, limit: 10 },
      });

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3002/api/test?page=1&limit=10',
        expect.any(Object)
      );
    });

    it('should include tenant ID header', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockResolvedValue(mockResponse);

      const result = await request('GET', '/api/test', null, { tenantId: 'tenant-123' });

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3002/api/test',
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Tenant-ID': 'tenant-123',
          }),
        })
      );
    });

    it('should cache GET requests', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockResolvedValue(mockResponse);

      // First request
      await request('GET', '/api/test');
      // Second request (should use cache)
      await request('GET', '/api/test');

      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should skip cache when requested', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockResolvedValue(mockResponse);

      // First request
      await request('GET', '/api/test', null, { cache: false });
      // Second request (should not use cache)
      await request('GET', '/api/test', null, { cache: false });

      expect(global.fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('getRequestLogs', () => {
    it('should return request logs', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ data: 'test' }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockResolvedValue(mockResponse);

      await request('GET', '/api/test');

      const logs = getRequestLogs();

      // Should have at least one log entry from this request
      expect(logs.length).toBeGreaterThanOrEqual(1);
      const logEntry = logs.find(l => l.path === '/api/test');
      expect(logEntry).toBeDefined();
      expect(logEntry?.status).toBe(200);
      expect(logEntry?.timestamp).toBeDefined();
      expect(logEntry?.duration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('authApi', () => {
    it('should have auth methods', () => {
      expect(authApi.register).toBeDefined();
      expect(authApi.login).toBeDefined();
      expect(authApi.me).toBeDefined();
      expect(authApi.logout).toBeDefined();
      expect(authApi.refresh).toBeDefined();
    });
  });

  describe('organizationsApi', () => {
    it('should have organization methods', () => {
      expect(organizationsApi.list).toBeDefined();
      expect(organizationsApi.get).toBeDefined();
      expect(organizationsApi.create).toBeDefined();
      expect(organizationsApi.update).toBeDefined();
      expect(organizationsApi.delete).toBeDefined();
    });
  });
});
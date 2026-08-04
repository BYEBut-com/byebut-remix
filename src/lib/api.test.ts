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
} from './api';
import * as supabaseLib from './supabase';

// Mock Supabase
vi.mock('./supabase', () => ({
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
    // Mock environment variables
    process.env.VITE_API_URL = 'http://localhost:3001';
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
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/test',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-token',
            'Content-Type': 'application/json',
          }),
        })
      );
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
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/test',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'Test' }),
        })
      );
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
        'http://localhost:3001/api/test',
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
      expect(result.error).toBe('Request failed after retries');
      expect(result.status).toBe(0);
    });

    it('should respect timeout', async () => {
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockImplementation(() => 
        new Promise((resolve) => setTimeout(resolve, 10000))
      );

      const result = await request('GET', '/api/test', null, { timeout: 100 });

      expect(result.error).toContain('timeout');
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
        'http://localhost:3001/api/test?page=1&limit=10',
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
        'http://localhost:3001/api/test',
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

      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({
        method: 'GET',
        path: '/api/test',
        status: 200,
      });
      expect(logs[0].timestamp).toBeDefined();
      expect(logs[0].duration).toBeGreaterThanOrEqual(0);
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

    it('should call register endpoint', async () => {
      const mockResponse = {
        ok: true,
        status: 201,
        json: async () => ({ user: { id: '123' }, session: { token: 'abc' } }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: null },
        error: null,
      });
      
      (global.fetch as any).mockResolvedValue(mockResponse);

      const result = await authApi.register('test@example.com', 'password', 'Test User');

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/auth/register',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            email: 'test@example.com',
            password: 'password',
            displayName: 'Test User',
          }),
        })
      );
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

    it('should call list endpoint', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ organizations: [] }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockResolvedValue(mockResponse);

      const result = await organizationsApi.list();

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/organizations',
        expect.objectContaining({
          method: 'GET',
        })
      );
    });

    it('should call get endpoint', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({ organization: { id: '1' } }),
      };
      
      vi.mocked(supabaseLib.supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      });
      
      (global.fetch as any).mockResolvedValue(mockResponse);

      const result = await organizationsApi.get('1');

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/organizations/1',
        expect.objectContaining({
          method: 'GET',
        })
      );
    });
  });
});
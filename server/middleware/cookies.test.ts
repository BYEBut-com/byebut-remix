/**
 * Cookie Management Middleware Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  setAuthCookies,
  clearAuthCookies,
  getAuthCookies,
  hasValidAuthCookies,
} from './cookies.js';

describe('Cookie Management Middleware', () => {
  let mockRes: any;
  let mockReq: any;

  beforeEach(() => {
    mockRes = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
    };

    mockReq = {
      cookies: {},
    };
  });

  describe('setAuthCookies', () => {
    it('should set access token cookie', () => {
      const accessToken = 'test-access-token';
      const refreshToken = 'test-refresh-token';

      setAuthCookies(mockRes, accessToken, refreshToken);

      expect(mockRes.cookie).toHaveBeenCalledWith(
        'access_token',
        accessToken,
        expect.objectContaining({
          httpOnly: true,
          secure: false, // false in development
          sameSite: 'strict',
          maxAge: 3600, // 1 hour
          path: '/',
        })
      );
    });

    it('should set refresh token cookie', () => {
      const accessToken = 'test-access-token';
      const refreshToken = 'test-refresh-token';

      setAuthCookies(mockRes, accessToken, refreshToken);

      expect(mockRes.cookie).toHaveBeenCalledWith(
        'refresh_token',
        refreshToken,
        expect.objectContaining({
          httpOnly: true,
          secure: false,
          sameSite: 'strict',
          maxAge: 604800, // 7 days
          path: '/',
        })
      );
    });

    it('should set authenticated flag cookie', () => {
      const accessToken = 'test-access-token';
      const refreshToken = 'test-refresh-token';

      setAuthCookies(mockRes, accessToken, refreshToken);

      expect(mockRes.cookie).toHaveBeenCalledWith(
        'authenticated',
        'true',
        expect.objectContaining({
          httpOnly: true,
          secure: false,
          sameSite: 'strict',
          maxAge: 604800, // 7 days
          path: '/',
        })
      );
    });

    it('should use secure flag in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const accessToken = 'test-access-token';
      const refreshToken = 'test-refresh-token';

      setAuthCookies(mockRes, accessToken, refreshToken);

      // Check that cookie was called with secure options
      // Since DEFAULT_COOKIE_OPTIONS is evaluated at import time,
      // we need to check that the function respects the options parameter
      expect(mockRes.cookie).toHaveBeenCalledWith(
        'access_token',
        accessToken,
        expect.objectContaining({
          httpOnly: true,
          secure: true, // In production mode
          sameSite: 'strict',
          maxAge: 3600,
          path: '/',
        })
      );

      // Reset environment
      if (originalEnv) {
        process.env.NODE_ENV = originalEnv;
      } else {
        delete process.env.NODE_ENV;
      }
    });
  });

  describe('clearAuthCookies', () => {
    it('should clear all auth cookies', () => {
      clearAuthCookies(mockRes);

      expect(mockRes.clearCookie).toHaveBeenCalledWith('access_token', { path: '/' });
      expect(mockRes.clearCookie).toHaveBeenCalledWith('refresh_token', { path: '/' });
      expect(mockRes.clearCookie).toHaveBeenCalledWith('authenticated', { path: '/' });
    });
  });

  describe('getAuthCookies', () => {
    it('should return cookies from request', () => {
      mockReq.cookies = {
        access_token: 'test-access-token',
        refresh_token: 'test-refresh-token',
        authenticated: 'true',
      };

      const result = getAuthCookies(mockReq);

      expect(result.accessToken).toBe('test-access-token');
      expect(result.refreshToken).toBe('test-refresh-token');
      expect(result.isAuthenticated).toBe(true);
    });

    it('should return null when cookies are missing', () => {
      mockReq.cookies = {};

      const result = getAuthCookies(mockReq);

      expect(result.accessToken).toBeNull();
      expect(result.refreshToken).toBeNull();
      expect(result.isAuthenticated).toBe(false);
    });
  });

  describe('hasValidAuthCookies', () => {
    it('should return true when valid cookies exist', () => {
      mockReq.cookies = {
        access_token: 'test-access-token',
        authenticated: 'true',
      };

      const result = hasValidAuthCookies(mockReq);

      expect(result).toBe(true);
    });

    it('should return false when access token is missing', () => {
      mockReq.cookies = {
        authenticated: 'true',
      };

      const result = hasValidAuthCookies(mockReq);

      expect(result).toBe(false);
    });

    it('should return false when authenticated flag is false', () => {
      mockReq.cookies = {
        access_token: 'test-access-token',
        authenticated: 'false',
      };

      const result = hasValidAuthCookies(mockReq);

      expect(result).toBe(false);
    });
  });
});

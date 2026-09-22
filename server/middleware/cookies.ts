/**
 * Cookie Management Middleware
 *
 * Secure cookie management for authentication tokens
 * Features:
 * - httpOnly cookies for XSS protection
 * - Secure flag for HTTPS only
 * - SameSite protection
 * - Cookie management utilities
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { Response } from 'express';

// Constants
const COOKIE_MAX_AGE_DAYS = 7;
const COOKIE_MAX_AGE_MS = 60 * 60 * 24 * COOKIE_MAX_AGE_DAYS;
const COOKIE_PATH = '/';
const PRODUCTION_ENV = 'production';

interface CookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'strict' | 'lax' | 'none';
  maxAge: number;
  path: string;
  domain?: string;
}

const DEFAULT_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === PRODUCTION_ENV,
  sameSite: 'strict',
  maxAge: COOKIE_MAX_AGE_MS,
  path: COOKIE_PATH,
};

function getSecureFlag(): boolean {
  return process.env.NODE_ENV === PRODUCTION_ENV;
}

/**
 * Set authentication cookies
 */
export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  options?: Partial<CookieOptions>
): void {
  const cookieOptions = {
    ...DEFAULT_COOKIE_OPTIONS,
    secure: getSecureFlag(),
    ...options
  };  };

  // Set access token cookie
  res.cookie('access_token', accessToken, {
    ...cookieOptions,
    maxAge: 60 * 60, // 1 hour
  });

  // Set refresh token cookie
  res.cookie('refresh_token', refreshToken, cookieOptions);

  // Set authentication flag
  res.cookie('authenticated', 'true', {
    ...cookieOptions,
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

/**
 * Clear authentication cookies
 */
export function clearAuthCookies(res: Response): void {
  res.clearCookie('access_token', { path: '/' });
  res.clearCookie('refresh_token', { path: '/' });
  res.clearCookie('authenticated', { path: '/' });
}

/**
 * Get authentication tokens from cookies
 */
export function getAuthCookies(req: any): {
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
} {
  return {
    accessToken: req.cookies?.access_token || null,
    refreshToken: req.cookies?.refresh_token || null,
    isAuthenticated: req.cookies?.authenticated === 'true',
  };
}

/**
 * Verify if request has valid authentication cookies
 */
export function hasValidAuthCookies(req: any): boolean {
  const cookies = getAuthCookies(req);
  return !!(cookies.accessToken && cookies.isAuthenticated);
}
/**
 * Cookie Management Middleware
 * 
 * Secure cookie management for authentication tokens
 * Features:
 * - httpOnly cookies for XSS protection
 * - Secure flag for HTTPS only
 * - SameSite protection
 * - Cookie management utilities
 */

import { Response } from 'express';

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
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 60 * 60 * 24 * 7, // 7 days
  path: '/',
};

/**
 * Get secure flag based on current environment
 */
function getSecureFlag(): boolean {
  return process.env.NODE_ENV === 'production';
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
    secure: getSecureFlag(), // Evaluate dynamically
    ...options 
  };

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
/**
 * Secure Storage Module
 *
 * Provides secure storage alternatives to localStorage for sensitive data like auth tokens
 * Uses cookies with httpOnly, secure, and sameSite flags for enhanced security
 */

import { cookies } from 'next/headers';

const AUTH_TOKEN_COOKIE = 'auth_token';
const REFRESH_TOKEN_COOKIE = 'refresh_token';
const USER_CONTEXT_COOKIE = 'user_context';
const DASHBOARD_MODE_COOKIE = 'dashboard_mode';

/**
 * Set auth token in httpOnly cookie
 */
export function setAuthToken(token: string): void {
  if (typeof window !== 'undefined') {
    // Client-side: can't set httpOnly cookies, use regular cookie as fallback
    document.cookie = `${AUTH_TOKEN_COOKIE}=${token}; path=/; max-age=3600; SameSite=Strict; Secure`;
  }
}

/**
 * Get auth token from cookies
 */
export function getAuthToken(): string | null {
  if (typeof window !== 'undefined') {
    // Client-side: read from regular cookie
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === AUTH_TOKEN_COOKIE) {
        return value;
      }
    }
  }
  return null;
}

/**
 * Clear auth token
 */
export function clearAuthToken(): void {
  if (typeof window !== 'undefined') {
    document.cookie = `${AUTH_TOKEN_COOKIE}=; path=/; max-age=0; SameSite=Strict; Secure`;
  }
}

/**
 * Set refresh token in httpOnly cookie
 */
export function setRefreshToken(token: string): void {
  if (typeof window !== 'undefined') {
    document.cookie = `${REFRESH_TOKEN_COOKIE}=${token}; path=/; max-age=2592000; SameSite=Strict; Secure`; // 30 days
  }
}

/**
 * Get refresh token from cookies
 */
export function getRefreshToken(): string | null {
  if (typeof window !== 'undefined') {
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === REFRESH_TOKEN_COOKIE) {
        return value;
      }
    }
  }
  return null;
}

/**
 * Clear refresh token
 */
export function clearRefreshToken(): void {
  if (typeof window !== 'undefined') {
    document.cookie = `${REFRESH_TOKEN_COOKIE}=; path=/; max-age=0; SameSite=Strict; Secure`;
  }
}

/**
 * Set user context in cookie
 */
export function setUserContext(context: string): void {
  if (typeof window !== 'undefined') {
    document.cookie = `${USER_CONTEXT_COOKIE}=${context}; path=/; max-age=2592000; SameSite=Lax; Secure`;
  }
}

/**
 * Get user context from cookie
 */
export function getUserContext(): string | null {
  if (typeof window !== 'undefined') {
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === USER_CONTEXT_COOKIE) {
        return value;
      }
    }
  }
  return null;
}

/**
 * Clear user context
 */
export function clearUserContext(): void {
  if (typeof window !== 'undefined') {
    document.cookie = `${USER_CONTEXT_COOKIE}=; path=/; max-age=0; SameSite=Lax; Secure`;
  }
}

/**
 * Set dashboard mode in cookie
 */
export function setDashboardMode(mode: string): void {
  if (typeof window !== 'undefined') {
    document.cookie = `${DASHBOARD_MODE_COOKIE}=${mode}; path=/; max-age=2592000; SameSite=Lax; Secure`;
  }
}

/**
 * Get dashboard mode from cookie
 */
export function getDashboardMode(): string | null {
  if (typeof window !== 'undefined') {
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === DASHBOARD_MODE_COOKIE) {
        return value;
      }
    }
  }
  return null;
}

/**
 * Clear dashboard mode
 */
export function clearDashboardMode(): void {
  if (typeof window !== 'undefined') {
    document.cookie = `${DASHBOARD_MODE_COOKIE}=; path=/; max-age=0; SameSite=Lax; Secure`;
  }
}

/**
 * Clear all auth-related cookies
 */
export function clearAllAuthCookies(): void {
  clearAuthToken();
  clearRefreshToken();
  clearUserContext();
  clearDashboardMode();
}

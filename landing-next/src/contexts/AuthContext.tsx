/**
 * Auth Context — adapter sobre el store Zustand (`useAuthStore`).
 *
 * Fuente única de verdad: `auth-store.ts` (hidratado por InitAuthProvider,
 * mutado por login/register/logout/MFA). Este provider NO mantiene estado
 * propio — solo conserva la suscripción `onAuthStateChange` que:
 *   1. refleja eventos de Supabase (SIGNED_IN, TOKEN_REFRESHED, SIGNED_OUT,
 *      OAuth, refresh de token) en el store, y
 *   2. sincroniza la cookie httpOnly `byebut_session` que leen los server
 *      components (dashboard/layout, admin gates) vía /api/auth/session.
 *
 * Antes este provider hidrataba la sesión en paralelo a InitAuthProvider
 * (doble getSession/getUser + race entre dos fuentes de verdad). Ahora
 * `useAuth()` lee directo del store — mismo objeto, una sola hidratación.
 */

'use client';

import React, { createContext, useContext, useEffect } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { onAuthStateChange } from '@/lib/supabase';
import { useAuthStore } from './auth-store';

async function syncSessionCookie(session: Session): Promise<void> {
  const response = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      accessToken: session.access_token,
      expiresAt: session.expires_at,
    }),
  });

  if (!response.ok) {
    throw new Error(`No se pudo sincronizar la cookie de sesión (HTTP ${response.status}).`);
  }
}

// ============================================
// TYPES
// ============================================

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signOut: () => Promise<void>;
}

// ============================================
// CONTEXT
// ============================================

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ============================================
// PROVIDER
// ============================================

export interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  // Suscripción viva: eventos de auth de Supabase → store + cookie de sesión.
  // La hidratación inicial la hace InitAuthProvider (único hydrator).
  useEffect(() => {
    const unsubscribe = onAuthStateChange((event, newSession) => {
      useAuthStore.getState().setSession(newSession);

      if (
        newSession &&
        (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')
      ) {
        void syncSessionCookie(newSession).catch((syncError: unknown) => {
          console.error('[Auth] Session cookie synchronization failed:', syncError);
        });
      }
    });

    return () => unsubscribe();
  }, []);

  return <AuthContext.Provider value={AUTH_CONTEXT_MARKER}>{children}</AuthContext.Provider>;
}

// Marcador: el valor real lo deriva useAuth() del store; el contexto solo
// certifica que el provider está montado (guarda del hook).
const AUTH_CONTEXT_MARKER = {} as AuthContextType;

// ============================================
// HOOKS
// ============================================

/**
 * Hook to use auth state.
 *
 * Lee del store Zustand — no del contexto. Debe usarse dentro de
 * AuthProvider (montado en el root layout) porque el provider es quien
 * mantiene viva la suscripción de eventos de auth.
 *
 * @throws Error if used outside AuthProvider
 */
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.session);
  const loading = useAuthStore((s) => s.loading);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logout = useAuthStore((s) => s.logout);

  return {
    user,
    session,
    isLoading: loading,
    isAuthenticated,
    signOut: logout,
  };
}

/**
 * Hook to check if user is loading
 */
export function useAuthLoading() {
  const { isLoading } = useAuth();
  return isLoading;
}

/**
 * Hook to check if user is authenticated
 */
export function useIsAuthenticated() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated;
}

/**
 * Hook to get current user
 */
export function useAuthUser() {
  const { user } = useAuth();
  return user;
}

/**
 * ByeBut Remix - useAuth Hook
 *
 * React hook for Supabase authentication state management.
 * Provides user session, loading state, and auth actions.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  supabase,
  type AuthState,
  initialAuthState,
  signUpWithEmail,
  signInWithEmail,
  signOut,
  getCurrentSession,
} from '../../lib/supabase';
import type { Session, User } from '@supabase/supabase-js';

export type AuthActionState = {
  loading: boolean;
  error: string | null;
  success: boolean;
};

export type UseAuthResult = {
  session: AuthState['session'];
  user: AuthState['user'];
  loading: boolean;
  isAuthenticated: boolean;
  actionState: AuthActionState;
  register: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{
    data: unknown | null;
    error: string | null;
  }>;
  login: (
    email: string,
    password: string
  ) => Promise<{
    data: unknown | null;
    error: string | null;
  }>;
  logout: () => Promise<{
    error: string | null;
  }>;
  clearActionState: () => void;
};

export function useAuth(): UseAuthResult {
  const [authState, setAuthState] = useState<AuthState>(initialAuthState);
  const [actionState, setActionState] = useState<AuthActionState>({
    loading: false,
    error: null,
    success: false,
  });

  // Initialize auth state
  useEffect(() => {
    let mounted = true;

    async function initialize() {
      try {
        const session = await getCurrentSession();
        if (mounted) {
          setAuthState({
            session,
            user: session?.user ?? null,
            loading: false,
          });
        }
      } catch (error) {
        console.error('[useAuth] Initialization error:', error);
        if (mounted) {
          setAuthState({
            session: null,
            user: null,
            loading: false,
          });
        }
      }
    }

    initialize();

    // Listen for auth state changes
    let subscription: { unsubscribe: () => void } | null = null;
    if (supabase) {
      const {
        data: { subscription: sub },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        if (mounted) {
          setAuthState({
            session,
            user: session?.user ?? null,
            loading: false,
          });
        }
      });
      subscription = sub;
    }

    return () => {
      mounted = false;
      if (subscription) {
        subscription.unsubscribe();
      }
    };
  }, []);

  // Register
  const register = useCallback(async (email: string, password: string, displayName?: string) => {
    setActionState({ loading: true, error: null, success: false });

    try {
      const { data, error } = await signUpWithEmail(email, password, displayName);

      if (error) {
        setActionState({ loading: false, error: error.message, success: false });
        return { data: null, error: error.message };
      }

      setActionState({ loading: false, error: null, success: true });
      return { data, error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      setActionState({ loading: false, error: message, success: false });
      return { data: null, error: message };
    }
  }, []);

  // Login
  const login = useCallback(async (email: string, password: string) => {
    setActionState({ loading: true, error: null, success: false });

    try {
      const { data, error } = await signInWithEmail(email, password);

      if (error) {
        setActionState({ loading: false, error: error.message, success: false });
        return { data: null, error: error.message };
      }

      setActionState({ loading: false, error: null, success: true });
      return { data, error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setActionState({ loading: false, error: message, success: false });
      return { data: null, error: message };
    }
  }, []);

  // Logout
  const logout = useCallback(async () => {
    setActionState({ loading: true, error: null, success: false });

    try {
      const { error } = await signOut();

      if (error) {
        setActionState({ loading: false, error: error.message, success: false });
        return { error: error.message };
      }

      // Limpiar datos del simulador en localStorage
      const simulatorKeys = Object.keys(localStorage).filter((k) => k.startsWith('byebut_latam_'));
      simulatorKeys.forEach((key) => localStorage.removeItem(key));

      setActionState({ loading: false, error: null, success: true });
      return { error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Logout failed';
      setActionState({ loading: false, error: message, success: false });
      return { error: message };
    }
  }, []);

  // Clear action state
  const clearActionState = useCallback(() => {
    setActionState({ loading: false, error: null, success: false });
  }, []);

  return {
    // State
    session: authState.session,
    user: authState.user,
    loading: authState.loading,
    isAuthenticated: !!authState.session?.user,
    actionState,

    // Actions
    register,
    login,
    logout,
    clearActionState,
  };
}

export default useAuth;

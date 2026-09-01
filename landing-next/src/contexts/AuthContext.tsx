/**
 * Auth Context Provider
 * 
 * Manages authentication state across the application.
 * Provides auth hooks for components to use.
 * 
 * Task: 1.8 Implement Supabase Auth integration
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.2 API Authentication
 */

'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import {
  supabase,
  getCurrentUser,
  getCurrentSession,
  onAuthStateChange,
} from '@/lib/supabase-client';

// ============================================
// TYPES
// ============================================

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  updateProfile: (data: Record<string, any>) => Promise<void>;
  error: Error | null;
  clearError: () => void;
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
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  // Initialize auth state on mount
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        setIsLoading(true);
        const currentUser = await getCurrentUser();
        const currentSession = await getCurrentSession();
        setUser(currentUser);
        setSession(currentSession);
      } catch (err) {
        console.error('Failed to initialize auth:', err);
        setError(err instanceof Error ? err : new Error('Auth initialization failed'));
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  // Subscribe to auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChange((event, newSession) => {
      console.log('Auth state changed:', event);
      
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        setSession(newSession);
        setUser(newSession?.user || null);
      } else if (event === 'SIGNED_OUT') {
        setSession(null);
        setUser(null);
      }
    });

    return () => unsubscribe();
  }, []);

  // Auth methods
  const signIn = async (email: string, password: string) => {
    try {
      setError(null);
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      setUser(data.user);
      setSession(data.session);
    } catch (err) {
      const authError = err instanceof Error ? err : new Error('Sign in failed');
      setError(authError);
      throw authError;
    }
  };

  const signUp = async (email: string, password: string) => {
    try {
      setError(null);
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            display_name: email.split('@')[0],
          },
        },
      });

      if (error) throw error;

      setUser(data.user);
      setSession(data.session);
    } catch (err) {
      const authError = err instanceof Error ? err : new Error('Sign up failed');
      setError(authError);
      throw authError;
    }
  };

  const signOut = async () => {
    try {
      setError(null);
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      setUser(null);
      setSession(null);
    } catch (err) {
      const authError = err instanceof Error ? err : new Error('Sign out failed');
      setError(authError);
      throw authError;
    }
  };

  const resetPassword = async (email: string) => {
    try {
      setError(null);
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });

      if (error) throw error;
    } catch (err) {
      const authError = err instanceof Error ? err : new Error('Password reset failed');
      setError(authError);
      throw authError;
    }
  };

  const updatePassword = async (newPassword: string) => {
    try {
      setError(null);
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;
    } catch (err) {
      const authError = err instanceof Error ? err : new Error('Password update failed');
      setError(authError);
      throw authError;
    }
  };

  const updateProfile = async (data: Record<string, any>) => {
    try {
      setError(null);
      const { data: userData, error } = await supabase.auth.updateUser(data);

      if (error) throw error;

      setUser(userData.user);
    } catch (err) {
      const authError = err instanceof Error ? err : new Error('Profile update failed');
      setError(authError);
      throw authError;
    }
  };

  const clearError = () => setError(null);

  const value: AuthContextType = {
    user,
    session,
    isLoading,
    isAuthenticated: !!user && !!session,
    signIn,
    signUp,
    signOut,
    resetPassword,
    updatePassword,
    updateProfile,
    error,
    clearError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ============================================
// HOOKS
// ============================================

/**
 * Hook to use auth context
 * 
 * Must be used inside AuthProvider
 * 
 * @throws Error if used outside AuthProvider
 * 
 * @example
 * const { user, isAuthenticated, signIn } = useAuth();
 */
export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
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

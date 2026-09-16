/**
 * Auth Store - Zustand
 * 
 * Reemplaza el useAuth hook con Zustand para mejor performance y simplicidad.
 * Gestiona estado de autenticación con localStorage persistence.
 * 
 * Usage:
 * ```tsx
 * const { user, session, isAuthenticated, login, logout, register } = useAuthStore();
 * ```
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Session, User } from '@supabase/supabase-js';

interface BackendAuthPayload {
  message?: string;
  userId?: string;
  email?: string;
  displayName?: string;
  token?: string | null;
  refreshToken?: string | null;
  expiresAt?: string | null;
}

function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002')
      : '';
  }

  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
}

function toSupabaseUser(payload: BackendAuthPayload): User {
  const email = payload.email || '';
  const displayName = payload.displayName || email.split('@')[0] || 'ByeBut User';

  return {
    id: payload.userId || '',
    email,
    app_metadata: {},
    user_metadata: {
      displayName,
    },
    aud: 'authenticated',
    role: 'authenticated',
    created_at: new Date().toISOString(),
    confirmed_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  } as unknown as User;
}

function toSupabaseSession(payload: BackendAuthPayload): Session | null {
  if (!payload.token) {
    return null;
  }

  const user = toSupabaseUser(payload);
  const expiresAt = payload.expiresAt ? new Date(payload.expiresAt).getTime() / 1000 : Math.round(Date.now() / 1000) + 3600;

  return {
    access_token: payload.token,
    refresh_token: payload.refreshToken || '',
    expires_in: 3600,
    expires_at: expiresAt,
    token_type: 'bearer',
    user,
  } as Session;
}

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAuthenticated: boolean;
  actionLoading: boolean;
  actionError: string | null;
  actionSuccess: boolean;
  
  // Actions
  setUser: (user: User | null) => void;
  setSession: (session: Session | null) => void;
  setLoading: (loading: boolean) => void;
  setActionLoading: (loading: boolean) => void;
  setActionError: (error: string | null) => void;
  setActionSuccess: (success: boolean) => void;
  setAuthData: (data: { token: string; refreshToken: string; isAuthenticated: boolean; user?: { id: string; email: string; displayName: string } }) => void;
  
  // Auth methods
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName?: string, userType?: string, options?: Record<string, any>) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (profileData: Record<string, any>) => Promise<void>;
  
  // Reset
  clearActionState: () => void;
  reset: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      session: null,
      loading: true,
      isAuthenticated: false,
      actionLoading: false,
      actionError: null,
      actionSuccess: false,

      setUser: (user) => set({ user, isAuthenticated: !!user }),
      setSession: (session) => set({ session }),
      setLoading: (loading) => set({ loading }),
      setActionLoading: (actionLoading) => set({ actionLoading }),
      setActionError: (actionError) => set({ actionError, actionSuccess: false }),
      setActionSuccess: (actionSuccess) => set({ actionSuccess, actionError: null }),
      setAuthData: (data) => {
        const session = toSupabaseSession({
          token: data.token,
          refreshToken: data.refreshToken,
          userId: data.user?.id,
          email: data.user?.email,
          displayName: data.user?.displayName,
        });
        const user = session?.user;
        
        set({
          user,
          session,
          isAuthenticated: data.isAuthenticated,
        });
        
        if (data.token) {
          localStorage.setItem('auth_token', data.token);
          localStorage.setItem('token', data.token);
        }
      },

      login: async (email: string, password: string) => {
        set({ actionLoading: true, actionError: null, actionSuccess: false });
        try {
          const apiBase = getApiBaseUrl();
          const response = await fetch(`${apiBase}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email, password }),
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Error al iniciar sesión');
          }

          const data = (await response.json()) as BackendAuthPayload;
          const session = toSupabaseSession(data);
          const user = session?.user || toSupabaseUser(data);

          set({
            user,
            session,
            isAuthenticated: true,
            actionLoading: false,
            actionSuccess: true,
          });

          if (data.token) {
            localStorage.setItem('auth_token', data.token);
            localStorage.setItem('token', data.token);
          }
        } catch (error) {
          set({
            actionLoading: false,
            actionError: error instanceof Error ? error.message : 'Error al iniciar sesión',
            actionSuccess: false,
          });
          throw error;
        }
      },

      register: async (email: string, password: string, displayName?: string, userType = 'family', options = {}) => {
        set({ actionLoading: true, actionError: null, actionSuccess: false });
        try {
          const apiBase = getApiBaseUrl();
          const response = await fetch(`${apiBase}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email, password, displayName, userType, ...options }),
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Error al crear la cuenta');
          }

          const data = (await response.json()) as BackendAuthPayload;
          const session = toSupabaseSession(data);
          const user = session?.user || toSupabaseUser(data);

          set({
            user,
            session,
            isAuthenticated: true,
            actionLoading: false,
            actionSuccess: true,
          });

          if (data.token) {
            localStorage.setItem('auth_token', data.token);
            localStorage.setItem('token', data.token);
          }
        } catch (error) {
          set({
            actionLoading: false,
            actionError: error instanceof Error ? error.message : 'Error al crear la cuenta',
            actionSuccess: false,
          });
          throw error;
        }
      },

      resetPassword: async (email: string) => {
        set({ actionLoading: true, actionError: null, actionSuccess: false });
        try {
          const apiBase = getApiBaseUrl();
          const response = await fetch(`${apiBase}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Error al solicitar recuperación');
          }

          set({ actionLoading: false, actionSuccess: true });
        } catch (error) {
          set({
            actionLoading: false,
            actionError: error instanceof Error ? error.message : 'Error al solicitar recuperación',
            actionSuccess: false,
          });
          throw error;
        }
      },

      logout: async () => {
        set({ actionLoading: true, actionError: null, actionSuccess: false });
        try {
          const state = useAuthStore.getState();
          const token = state.session?.access_token || localStorage.getItem('auth_token');
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (token) {
            headers.Authorization = `Bearer ${token}`;
          }

          const apiBase = getApiBaseUrl();
          await fetch(`${apiBase}/api/auth/logout`, {
            method: 'POST',
            headers,
            credentials: 'include',
          });

          // Limpiar datos del simulador en localStorage
          const simulatorKeys = Object.keys(localStorage).filter(k => k.startsWith('byebut_latam_'));
          simulatorKeys.forEach(key => localStorage.removeItem(key));
          localStorage.removeItem('auth_token');

          set({
            user: null,
            session: null,
            isAuthenticated: false,
            actionLoading: false,
            actionSuccess: true,
          });
        } catch (error) {
          set({
            actionLoading: false,
            actionError: error instanceof Error ? error.message : 'Logout failed',
            actionSuccess: false,
          });
          throw error;
        }
      },

      updateUserProfile: async (profileData: Record<string, any>) => {
        set({ actionLoading: true, actionError: null, actionSuccess: false });
        try {
          const state = useAuthStore.getState();
          const token = state.session?.access_token || localStorage.getItem('auth_token');
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (token) {
            headers.Authorization = `Bearer ${token}`;
          }

          const apiBase = getApiBaseUrl();
          const response = await fetch(`${apiBase}/api/user/profile`, {
            method: 'PUT',
            headers,
            body: JSON.stringify(profileData),
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Profile update failed');
          }

          // Update user metadata in store
          if (state.user) {
            const updatedUser = {
              ...state.user,
              user_metadata: {
                ...state.user.user_metadata,
                ...profileData,
              },
            };
            set({ user: updatedUser });
          }

          set({
            actionLoading: false,
            actionSuccess: true,
          });
        } catch (error) {
          set({
            actionLoading: false,
            actionError: error instanceof Error ? error.message : 'Profile update failed',
            actionSuccess: false,
          });
          throw error;
        }
      },

      clearActionState: () => set({ actionLoading: false, actionError: null, actionSuccess: false }),
      
      reset: () => set({
        user: null,
        session: null,
        loading: false,
        isAuthenticated: false,
        actionLoading: false,
        actionError: null,
        actionSuccess: false,
      }),
    }),
    {
      name: 'byebut-auth',
      partialize: (state) => ({ 
        user: state.user, 
        session: state.session, 
        isAuthenticated: state.isAuthenticated 
      }),
    }
  )
);

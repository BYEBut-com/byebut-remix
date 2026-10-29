/**
 * Auth Store - Zustand
 *
 * Reemplaza el useAuth hook con Zustand para mejor performance y simplicidad.
 * La sesión persistida pertenece al cliente Supabase; Zustand solo mantiene estado en memoria.
 *
 * Usage:
 * ```tsx
 * const { user, session, isAuthenticated, login, logout, register } = useAuthStore();
 * ```
 */

import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

interface BackendAuthPayload {
  message?: string;
  userId?: string;
  email?: string;
  displayName?: string;
  token?: string | null;
  refreshToken?: string | null;
  expiresAt?: string | null;
  user?: User;
}

function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002'
      : '';
  }

  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
}

function toSupabaseSession(payload: BackendAuthPayload): Session | null {
  if (!payload.token || !payload.refreshToken || !payload.user) {
    return null;
  }

  const expiresAt = payload.expiresAt
    ? new Date(payload.expiresAt).getTime() / 1000
    : Math.round(Date.now() / 1000) + 3600;

  return {
    access_token: payload.token,
    refresh_token: payload.refreshToken || '',
    expires_in: 3600,
    expires_at: expiresAt,
    token_type: 'bearer',
    user: payload.user,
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
  setAuthData: (data: {
    token: string;
    refreshToken: string;
    isAuthenticated: boolean;
    user?: { id: string; email: string; displayName: string };
  }) => Promise<void>;

  // Auth methods
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    displayName?: string,
    userType?: string,
    options?: Record<string, any>
  ) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (profileData: Record<string, any>) => Promise<void>;

  // Reset
  clearActionState: () => void;
  reset: () => void;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
      user: null,
      session: null,
      loading: false,
      isAuthenticated: false,
      actionLoading: false,
      actionError: null,
      actionSuccess: false,

      setUser: (user) => set({ user, isAuthenticated: !!user && !!get().session }),
      setSession: (session) =>
        set({ session, user: session?.user ?? null, isAuthenticated: session !== null }),
      setLoading: (loading) => set({ loading }),
      setActionLoading: (actionLoading) => set({ actionLoading }),
      setActionError: (actionError) => set({ actionError, actionSuccess: false }),
      setActionSuccess: (actionSuccess) => set({ actionSuccess, actionError: null }),
      setAuthData: async (data) => {
        if (!data.isAuthenticated || !data.token || !data.refreshToken || !supabase) {
          throw new Error('No se puede establecer una sesión autenticada sin credenciales válidas.');
        }

        const { data: sessionData, error } = await supabase.auth.setSession({
          access_token: data.token,
          refresh_token: data.refreshToken,
        });
        if (error || !sessionData.session) {
          throw error || new Error('Supabase no devolvió una sesión válida.');
        }

        set({
          user: sessionData.user,
          session: sessionData.session,
          isAuthenticated: true,
        });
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
          if (!session) {
            throw new Error('El servicio de autenticación no devolvió una sesión válida.');
          }
          if (!supabase) {
            throw new Error('Supabase no está configurado en el cliente.');
          }

          const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
            access_token: session.access_token,
            refresh_token: session.refresh_token,
          });
          if (sessionError || !sessionData.session) {
            throw sessionError || new Error('No se pudo inicializar la sesión de Supabase.');
          }
          const user = sessionData.user;

          set({
            user,
            session: sessionData.session,
            isAuthenticated: true,
            actionLoading: false,
            actionSuccess: true,
          });
        } catch (error) {
          set({
            actionLoading: false,
            actionError: error instanceof Error ? error.message : 'Error al iniciar sesión',
            actionSuccess: false,
          });
          throw error;
        }
      },

      register: async (
        email: string,
        password: string,
        displayName?: string,
        userType = 'family',
        options = {}
      ) => {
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
          let activeSession: Session | null = null;
          let user: User | null = null;
          if (session) {
            if (!supabase) {
              throw new Error('Supabase no está configurado en el cliente.');
            }
            const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
              access_token: session.access_token,
              refresh_token: session.refresh_token,
            });
            if (sessionError || !sessionData.session) {
              throw sessionError || new Error('No se pudo inicializar la sesión de Supabase.');
            }
            activeSession = sessionData.session;
            user = sessionData.user;
          } else if (data.user) {
            user = data.user;
          }

          set({
            user,
            session: activeSession,
            isAuthenticated: activeSession !== null,
            actionLoading: false,
            actionSuccess: true,
          });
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
          const apiBase = getApiBaseUrl();
          const session = useAuthStore.getState().session;
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };

          if (session?.access_token) {
            headers.Authorization = `Bearer ${session.access_token}`;
          }

          if (supabase) {
            const { error } = await supabase.auth.signOut({ scope: 'local' });
            if (error) {
              throw new Error(`No se pudo limpiar la sesión local de Supabase: ${error.message}`);
            }
          }

          set({
            user: null,
            session: null,
            isAuthenticated: false,
          });

          const response = await fetch(`${apiBase}/api/auth/logout`, {
            method: 'POST',
            headers,
            credentials: 'include',
          });

          if (!response.ok && response.status !== 401) {
            throw new Error(`No se pudo cerrar la sesión en el servidor (HTTP ${response.status}).`);
          }

          // Limpiar datos del simulador en localStorage
          if (typeof window !== 'undefined') {
            const simulatorKeys = Object.keys(window.localStorage).filter((key) =>
              key.startsWith('byebut_latam_')
            );
            simulatorKeys.forEach((key) => window.localStorage.removeItem(key));
          }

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
          const apiBase = getApiBaseUrl();
          const response = await fetch(`${apiBase}/api/user/profile`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(profileData),
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Profile update failed');
          }

          // Update user metadata in store
          const state = useAuthStore.getState();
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

      clearActionState: () =>
        set({ actionLoading: false, actionError: null, actionSuccess: false }),

      reset: () =>
        set({
          user: null,
          session: null,
          loading: false,
          isAuthenticated: false,
          actionLoading: false,
          actionError: null,
          actionSuccess: false,
        }),
    }));

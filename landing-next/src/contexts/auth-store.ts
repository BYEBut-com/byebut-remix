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
  // MFA login challenge (Express /api/auth/login y Next /api/auth/login)
  mfa_required?: boolean;
  mfa_token?: string;
  methods?: MfaMethod[];
}

export type MfaMethod = 'totp' | 'sms' | 'recovery';

export interface MfaChallengeState {
  mfaToken: string;
  methods: MfaMethod[];
  /**
   * Backend que emitió el mfa_token. 'next' = route handler same-origin
   * (/api/auth/mfa/challenge — login web y OAuth); 'express' = sidecar
   * (:3102 /api/v1/auth/mfa/challenge/*). Default: se deriva de apiBase
   * como antes (dev → express, prod → next).
   */
  backend?: 'next' | 'express';
}

export type LoginResult = 'authenticated' | 'mfa_required';

function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102'
      : '';
  }

  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';
}

/**
 * URL del verify/resend del challenge MFA. El mfa_token solo es válido
 * en el backend que lo emitió: si el challenge declara `backend` se usa
 * ese; si no (login por password), se deriva de apiBase como siempre
 * (dev localhost → Express :3102, prod same-origin → route handler Next).
 */
function mfaChallengeUrl(challenge: MfaChallengeState, path: 'verify' | 'sms'): string {
  const apiBase = getApiBaseUrl();
  const backend = challenge.backend ?? (apiBase === '' ? 'next' : 'express');
  if (backend === 'next') {
    return path === 'verify' ? '/api/auth/mfa/challenge' : '/api/auth/mfa/challenge/sms';
  }
  return path === 'verify'
    ? `${apiBase}/api/v1/auth/mfa/challenge/verify`
    : `${apiBase}/api/v1/auth/mfa/challenge/sms/send`;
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
  /** Challenge MFA pendiente de segundo factor (null = sin MFA en curso). */
  mfaChallenge: MfaChallengeState | null;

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
  login: (email: string, password: string, turnstileToken?: string) => Promise<LoginResult>;
  /** Registra un challenge MFA emitido por un backend externo al form (ej. OAuth callback). */
  startMfaChallenge: (challenge: MfaChallengeState) => void;
  completeMfaLogin: (method: MfaMethod, code: string) => Promise<void>;
  resendMfaSmsCode: () => Promise<void>;
  cancelMfaChallenge: () => void;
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

/**
 * Establece la sesión de Supabase en el cliente y en el store a partir del
 * payload de auth del backend (login normal o canje de challenge MFA).
 */
async function applyBackendSession(
  data: BackendAuthPayload,
  set: (partial: Partial<AuthState>) => void
): Promise<void> {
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

  set({
    user: sessionData.user,
    session: sessionData.session,
    isAuthenticated: true,
  });
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  user: null,
  session: null,
  loading: false,
  isAuthenticated: false,
  actionLoading: false,
  actionError: null,
  actionSuccess: false,
  mfaChallenge: null,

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

  login: async (email: string, password: string, turnstileToken?: string): Promise<LoginResult> => {
    set({
      actionLoading: true,
      actionError: null,
      actionSuccess: false,
      mfaChallenge: null,
    });
    try {
      const apiBase = getApiBaseUrl();
      const response = await fetch(`${apiBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password, cfTurnstileToken: turnstileToken }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Error al iniciar sesión');
      }

      const data = (await response.json()) as BackendAuthPayload;

      // MFA challenge: el backend retuvo la sesión y pide segundo factor.
      // NO se emite sesión todavía — la UI muestra el paso de código.
      if (data.mfa_required && data.mfa_token) {
        set({
          mfaChallenge: {
            mfaToken: data.mfa_token,
            methods:
              Array.isArray(data.methods) && data.methods.length > 0 ? data.methods : ['totp'],
          },
          actionLoading: false,
        });
        return 'mfa_required';
      }

      await applyBackendSession(data, set);

      set({
        actionLoading: false,
        actionSuccess: true,
      });
      return 'authenticated';
    } catch (error) {
      set({
        actionLoading: false,
        actionError: error instanceof Error ? error.message : 'Error al iniciar sesión',
        actionSuccess: false,
      });
      throw error;
    }
  },

  startMfaChallenge: (challenge) =>
    set({
      mfaChallenge: challenge,
      actionLoading: false,
      actionError: null,
      actionSuccess: false,
    }),

  completeMfaLogin: async (method: MfaMethod, code: string) => {
    const challenge = get().mfaChallenge;
    if (!challenge) {
      throw new Error('No hay un desafío MFA en curso.');
    }
    set({ actionLoading: true, actionError: null, actionSuccess: false });
    try {
      const response = await fetch(mfaChallengeUrl(challenge, 'verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ mfa_token: challenge.mfaToken, method, code }),
      });

      const data = (await response.json().catch(() => ({}))) as BackendAuthPayload & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.message || 'Código de verificación inválido o expirado');
      }

      await applyBackendSession(data, set);

      set({
        mfaChallenge: null,
        actionLoading: false,
        actionSuccess: true,
      });
    } catch (error) {
      set({
        actionLoading: false,
        actionError: error instanceof Error ? error.message : 'Error al verificar el código',
        actionSuccess: false,
      });
      throw error;
    }
  },

  resendMfaSmsCode: async () => {
    const challenge = get().mfaChallenge;
    if (!challenge) {
      throw new Error('No hay un desafío MFA en curso.');
    }
    const response = await fetch(mfaChallengeUrl(challenge, 'sms'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ mfa_token: challenge.mfaToken }),
    });

    const data = (await response.json().catch(() => ({}))) as { message?: string };
    if (!response.ok) {
      throw new Error(data.message || 'No se pudo reenviar el código SMS');
    }
  },

  cancelMfaChallenge: () => set({ mfaChallenge: null }),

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
      // Siempre same-origin: Express :3102 NO implementa /api/auth/reset-password
      // (solo existe el route handler de Next). En dev apiBase apuntaría a
      // Express y el request daría 404 — el email de recovery nunca salía.
      const response = await fetch('/api/auth/reset-password', {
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
        mfaChallenge: null,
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

  clearActionState: () => set({ actionLoading: false, actionError: null, actionSuccess: false }),

  reset: () =>
    set({
      user: null,
      session: null,
      loading: false,
      isAuthenticated: false,
      actionLoading: false,
      actionError: null,
      actionSuccess: false,
      mfaChallenge: null,
    }),
}));

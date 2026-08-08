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
  
  // Auth methods (estas se implementarán con TanStack Query mutations)
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName?: string) => Promise<void>;
  logout: () => Promise<void>;
  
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

      // Estos métodos serán implementados con TanStack Query
      // Por ahora son placeholders
      login: async (email: string, password: string) => {
        set({ actionLoading: true, actionError: null, actionSuccess: false });
        try {
          // TODO: Implementar con TanStack Query mutation
          const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });
          
          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Login failed');
          }
          
          const data = await response.json();
          set({ 
            user: data.user, 
            session: data.session, 
            isAuthenticated: true,
            actionLoading: false,
            actionSuccess: true,
          });
        } catch (error) {
          set({ 
            actionLoading: false, 
            actionError: error instanceof Error ? error.message : 'Login failed',
            actionSuccess: false,
          });
          throw error;
        }
      },

      register: async (email: string, password: string, displayName?: string) => {
        set({ actionLoading: true, actionError: null, actionSuccess: false });
        try {
          // TODO: Implementar con TanStack Query mutation
          const response = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, displayName }),
          });
          
          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Registration failed');
          }
          
          set({ 
            actionLoading: false,
            actionSuccess: true,
          });
        } catch (error) {
          set({ 
            actionLoading: false, 
            actionError: error instanceof Error ? error.message : 'Registration failed',
            actionSuccess: false,
          });
          throw error;
        }
      },

      logout: async () => {
        set({ actionLoading: true, actionError: null, actionSuccess: false });
        try {
          // TODO: Implementar con TanStack Query mutation
          await fetch('/api/auth/logout', { method: 'POST' });
          
          // Limpiar datos del simulador en localStorage
          const simulatorKeys = Object.keys(localStorage).filter(k => k.startsWith('byebut_latam_'));
          simulatorKeys.forEach(key => localStorage.removeItem(key));
          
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

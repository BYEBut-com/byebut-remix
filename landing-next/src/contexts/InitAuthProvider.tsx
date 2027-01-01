'use client';

import { useLayoutEffect } from 'react';
import { useAuthStore } from './auth-store';
import { supabase } from '@/lib/supabase';

/**
 * InitAuthProvider
 *
 * Hidrata el estado en memoria desde la sesión validada por Supabase.
 */
export function InitAuthProvider({ children }: { children: React.ReactNode }) {
  // useLayoutEffect: setLoading(true) corre antes del primer paint, así los
  // consumidores de `loading` (gates de admin/monitoring) nunca ven el
  // estado inicial isAuthenticated=false como si fuera "sesión ausente".
  useLayoutEffect(() => {
    let active = true;

    const initializeSession = async () => {
      const state = useAuthStore.getState();
      state.setLoading(true);

      try {
        window.localStorage.removeItem('byebut-auth');
        if (!supabase) throw new Error('Supabase no está configurado');
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        let session = data.session;
        if (session) {
          const { data: userData, error: userError } = await supabase.auth.getUser();
          if (userError) throw userError;
          if (!userData.user) {
            session = null;
          } else {
            session = { ...session, user: userData.user };
          }
        }

        if (active) state.setSession(session);
      } catch (error) {
        console.error('[Auth] Session initialization failed:', error);
        if (active) state.setSession(null);
      } finally {
        if (active) state.setLoading(false);
      }
    };

    void initializeSession();
    return () => {
      active = false;
    };
  }, []);

  return <>{children}</>;
}

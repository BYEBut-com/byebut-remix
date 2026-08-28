'use client';

import { useEffect } from 'react';
import { useAuthStore } from './auth-store';

/**
 * InitAuthProvider
 * 
 * Hidrata el store de auth desde localStorage al montar la app.
 * Esto asegura que el token persista entre recargas de página.
 */
export function InitAuthProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Hidratación desde localStorage
    const token = localStorage.getItem('auth_token');
    const state = useAuthStore.getState();

    // Si no tenemos session pero hay token en localStorage, no hacemos nada
    // Zustand ya lo ha restaurado via persist middleware

    // Marcar como completada la hydration
    state.setLoading(false);
  }, []);

  return <>{children}</>;
}

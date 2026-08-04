import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { User } from '@supabase/supabase-js';

interface RequireAuthProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/**
 * RequireAuth HOC / Wrapper component.
 * Verifies if user has a valid Supabase auth session.
 * Displays loading state while checking session, or fallback if unauthenticated.
 */
export const RequireAuth: React.FC<RequireAuthProps> = ({ children, fallback }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get current session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-[300px] flex items-center justify-center p-8 text-slate-400">
        <div className="flex items-center gap-3 bg-slate-900/60 px-6 py-4 rounded-2xl border border-slate-800">
          <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium">Verificando sesión...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    if (fallback) {
      return <>{fallback}</>;
    }

    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-8 text-center bg-slate-900/40 rounded-3xl border border-slate-800/80 my-8 backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 text-2xl mb-4">
          🔒
        </div>
        <h3 className="text-xl font-bold text-white mb-2">Acceso Restringido</h3>
        <p className="text-slate-400 text-sm max-w-md mb-6">
          Debes iniciar sesión con tu cuenta para acceder a este panel y sincronizar tus datos.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};

export default RequireAuth;

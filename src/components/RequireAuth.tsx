import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { User } from '@supabase/supabase-js';
import { Lock, ArrowRight, Sparkles } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { trackSimulatorAuthBlocked } from '../lib/analytics';
import { isFeatureEnabled } from '../lib/featureFlags';

interface RequireAuthProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  featureName?: string;
  showUpgradeCTA?: boolean;
}

/**
 * RequireAuth HOC / Wrapper component.
 * Verifies if user has a valid Supabase auth session.
 * Displays loading state while checking session, or fallback if unauthenticated.
 */
export const RequireAuth: React.FC<RequireAuthProps> = ({ 
  children, 
  fallback, 
  featureName = 'esta funcionalidad',
  showUpgradeCTA = true 
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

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

  // Track auth blocked event when user is not authenticated
  useEffect(() => {
    if (!loading && !user && !fallback) {
      trackSimulatorAuthBlocked(location.pathname);
    }
  }, [loading, user, fallback, location.pathname]);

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
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-teal-500/10 to-emerald-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400 text-3xl mb-6">
          <Lock className="w-10 h-10" />
        </div>
        <h3 className="text-2xl font-bold text-white mb-3">Acceso Premium</h3>
        <p className="text-slate-300 text-base max-w-md mb-6 leading-relaxed">
          {featureName === 'esta funcionalidad' 
            ? 'Debes iniciar sesión con tu cuenta para acceder a este panel y sincronizar tus datos.'
            : `Regístrate gratis para desbloquear ${featureName} y todas las funcionalidades premium de ByeBut.`
          }
        </p>
        
        {showUpgradeCTA && isFeatureEnabled('upgradeCTAEnabled') && (
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-center">
            <button
              onClick={() => navigate('/auth')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-teal-500 via-teal-600 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-bold text-base rounded-xl shadow-lg shadow-teal-500/25 transition-all duration-300 transform hover:scale-[1.02] active:scale-95 border border-teal-400/30"
            >
              <span>Iniciar Sesión Gratis</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            
            {isFeatureEnabled('simulatorDemoEnabled') && (
              <button
                onClick={() => navigate('/simulator-demo')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-base rounded-xl border border-slate-700 transition-all duration-300"
              >
                <Sparkles className="w-4 h-4" />
                <span>Ver Demo</span>
              </button>
            )}
          </div>
        )}

        <div className="mt-8 flex items-center gap-6 text-slate-400 text-sm">
          <span className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-teal-400" />
            Sin tarjeta de crédito
          </span>
          <span className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-teal-400" />
            14 días de prueba
          </span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default RequireAuth;

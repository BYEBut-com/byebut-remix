'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, CheckCircle, XCircle } from 'lucide-react';
import { useAuthStore } from '@/contexts/auth-store';
import { supabase, getCurrentSession, getCurrentUser } from '@/lib/supabase';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuthData } = useAuthStore();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const handleCallback = async () => {
      try {
        // Verificar si hay un código de autorización de Supabase OAuth
        const code = searchParams.get('code');
        const error = searchParams.get('error');
        const errorDescription = searchParams.get('error_description');
        
        // Verificar si hay tokens directos (flujo personalizado del backend)
        const token = searchParams.get('token');
        const refreshToken = searchParams.get('refresh_token');
        const mode = searchParams.get('mode') || 'login';

        // Manejar errores de OAuth
        if (error) {
          setStatus('error');
          setMessage(errorDescription || error || 'Error en la autenticación con Google');
          setTimeout(() => router.push('/auth'), 3000);
          return;
        }

        // Si hay código de autorización de Supabase, procesar el intercambio
        if (code) {
          // Supabase maneja automáticamente el intercambio de código por sesión
          // Esperar a que Supabase procese la sesión
          if (!supabase) {
            setStatus('error');
            setMessage('Error: Supabase client not initialized');
            setTimeout(() => router.push('/auth'), 3000);
            return;
          }

          const { data: { session }, error: sessionError } = await supabase.auth.getSession();

          if (sessionError || !session) {
            setStatus('error');
            setMessage('Error al procesar la sesión de Google');
            setTimeout(() => router.push('/auth'), 3000);
            return;
          }

          // Obtener información del usuario
          const { data: { user } } = await supabase.auth.getUser();
          
          if (user) {
            // Actualizar el store de autenticación
            setAuthData({
              token: session.access_token,
              refreshToken: session.refresh_token || '',
              isAuthenticated: true,
              user: {
                id: user.id,
                email: user.email || '',
                displayName: user.user_metadata?.full_name || user.email?.split('@')[0] || '',
              },
            });

            setStatus('success');
            setMessage('¡Sesión iniciada correctamente con Google!');

            setTimeout(() => {
              router.push('/dashboard');
            }, 1500);
          } else {
            setStatus('error');
            setMessage('No se pudo obtener la información del usuario');
            setTimeout(() => router.push('/auth'), 3000);
          }
          return;
        }

        // Si hay tokens directos (flujo personalizado existente)
        if (token) {
          setAuthData({
            token,
            refreshToken: refreshToken || '',
            isAuthenticated: true,
          });

          setStatus('success');
          setMessage(mode === 'register' ? '¡Cuenta creada exitosamente!' : '¡Sesión iniciada correctamente!');

          setTimeout(() => {
            router.push('/dashboard');
          }, 1500);
          return;
        }

        // Si no hay ni código ni tokens, verificar si hay una sesión activa
        const session = await getCurrentSession();
        const user = await getCurrentUser();

        if (session && user) {
          setAuthData({
            token: session.access_token,
            refreshToken: session.refresh_token || '',
            isAuthenticated: true,
            user: {
              id: user.id,
              email: user.email || '',
              displayName: user.user_metadata?.full_name || user.email?.split('@')[0] || '',
            },
          });

          setStatus('success');
          setMessage('¡Sesión verificada correctamente!');

          setTimeout(() => {
            router.push('/dashboard');
          }, 1500);
        } else {
          setStatus('error');
          setMessage('No se recibió información de autenticación');
          setTimeout(() => router.push('/auth'), 3000);
        }
      } catch (error) {
        console.error('Auth callback error:', error);
        setStatus('error');
        setMessage('Error al procesar la autenticación');
        setTimeout(() => router.push('/auth'), 3000);
      }
    };

    handleCallback();
  }, [searchParams, router, setAuthData]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-4">
      <div className="w-full max-w-md">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-8 text-center">
          {status === 'loading' && (
            <>
              <div className="flex justify-center mb-6">
                <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/20 rounded-full flex items-center justify-center">
                  <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin" />
                </div>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
                Procesando autenticación...
              </h2>
              <p className="text-slate-600 dark:text-slate-400">
                Estamos verificando tu cuenta
              </p>
            </>
          )}

          {status === 'success' && (
            <>
              <div className="flex justify-center mb-6">
                <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/20 rounded-full flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                </div>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
                {message}
              </h2>
              <p className="text-slate-600 dark:text-slate-400 mb-6">
                Redirigiendo al dashboard...
              </p>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="flex justify-center mb-6">
                <div className="w-16 h-16 bg-red-100 dark:bg-red-900/20 rounded-full flex items-center justify-center">
                  <XCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
                </div>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
                Error de autenticación
              </h2>
              <p className="text-slate-600 dark:text-slate-400 mb-6">
                {message}
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-500">
                Redirigiendo a la página de inicio de sesión...
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-4">
        <div className="w-full max-w-md">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-8 text-center">
            <div className="flex justify-center mb-6">
              <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/20 rounded-full flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin" />
              </div>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
              Cargando...
            </h2>
          </div>
        </div>
      </div>
    }>
      <AuthCallbackContent />
    </Suspense>
  );
}
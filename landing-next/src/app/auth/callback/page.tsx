'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuthStore } from '@/contexts/auth-store';
import { supabase, getCurrentSession, getCurrentUser } from '@/lib/supabase';
import { Logo } from '@/components/brand';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuthData } = useAuthStore();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const code = searchParams.get('code');
        const error = searchParams.get('error');
        const errorDescription = searchParams.get('error_description');
        const token = searchParams.get('token');
        const refreshToken = searchParams.get('refresh_token');
        const mode = searchParams.get('mode') || 'login';

        if (error) {
          setStatus('error');
          setMessage(errorDescription || error || 'Error en la autenticación con el proveedor');
          setTimeout(() => router.push('/auth?mode=login'), 3000);
          return;
        }

        if (code) {
          if (!supabase) {
            setStatus('error');
            setMessage('Error: Cliente Supabase no inicializado');
            setTimeout(() => router.push('/auth?mode=login'), 3000);
            return;
          }

          const {
            data: { session },
            error: sessionError,
          } = await supabase.auth.getSession();

          if (sessionError || !session) {
            setStatus('error');
            setMessage('Error al procesar la sesión de OAuth');
            setTimeout(() => router.push('/auth?mode=login'), 3000);
            return;
          }

          const {
            data: { user },
          } = await supabase.auth.getUser();

          if (user) {
            await setAuthData({
              token: session.access_token,
              refreshToken: session.refresh_token || '',
              isAuthenticated: true,
              user: {
                id: user.id,
                email: user.email || '',
                displayName:
                  user.user_metadata?.displayName ||
                  user.user_metadata?.full_name ||
                  user.email?.split('@')[0] ||
                  '',
              },
            });

            setStatus('success');
            setMessage('¡Sesión verificada exitosamente!');

            setTimeout(() => {
              router.push('/dashboard');
            }, 1200);
          } else {
            setStatus('error');
            setMessage('No se pudo obtener la información del usuario');
            setTimeout(() => router.push('/auth?mode=login'), 3000);
          }
          return;
        }

        if (token) {
          if (!refreshToken) {
            setStatus('error');
            setMessage('La respuesta de autenticación no incluyó el token de renovación.');
            setTimeout(() => router.push('/auth?mode=login'), 3000);
            return;
          }

          await setAuthData({
            token,
            refreshToken: refreshToken || '',
            isAuthenticated: true,
          });

          setStatus('success');
          setMessage(
            mode === 'register' ? '¡Cuenta creada exitosamente!' : '¡Sesión iniciada correctamente!'
          );

          setTimeout(() => {
            router.push('/dashboard');
          }, 1200);
          return;
        }

        const session = await getCurrentSession();
        const user = await getCurrentUser();

        if (session && user) {
          await setAuthData({
            token: session.access_token,
            refreshToken: session.refresh_token || '',
            isAuthenticated: true,
            user: {
              id: user.id,
              email: user.email || '',
              displayName:
                user.user_metadata?.displayName ||
                user.user_metadata?.full_name ||
                user.email?.split('@')[0] ||
                '',
            },
          });

          setStatus('success');
          setMessage('¡Sesión verificada correctamente!');

          setTimeout(() => {
            router.push('/dashboard');
          }, 1200);
        } else {
          setStatus('error');
          setMessage('No se recibió información de autenticación');
          setTimeout(() => router.push('/auth?mode=login'), 3000);
        }
      } catch (error) {
        setStatus('error');
        setMessage('Error al procesar la autenticación');
        setTimeout(() => router.push('/auth?mode=login'), 3000);
      }
    };

    handleCallback();
  }, [searchParams, router, setAuthData]);

  return (
    <div className="min-h-screen bg-[#0D1117] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden font-sans select-none">
      <div className="absolute -top-32 -right-32 w-80 h-80 bg-[#238636]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-80 h-80 bg-[#C9A227]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md bg-[#161B22]/90 backdrop-blur-2xl border border-[#1A5F1A]/40 rounded-3xl shadow-2xl p-8 text-center">
        <div className="flex justify-center mb-6">
          <Logo variant="icon" size={40} theme="dark" />
        </div>

        {status === 'loading' && (
          <div className="space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[#1A5F1A]/20 border border-[#10B981]/30 text-[#10B981] flex items-center justify-center mx-auto mb-4">
              <Loader2 className="w-7 h-7 animate-spin text-[#10B981]" />
            </div>
            <h2 className="text-xl font-bold text-white">Verificando Credenciales...</h2>
            <p className="text-xs text-slate-400">Estableciendo canal de comunicación seguro</p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-3 animate-in zoom-in-95 duration-200">
            <div className="w-14 h-14 rounded-2xl bg-emerald-950/60 border border-[#10B981]/40 text-[#10B981] flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-[#10B981]" />
            </div>
            <h2 className="text-xl font-bold text-white">{message}</h2>
            <p className="text-xs text-slate-400">Accediendo a tu panel central...</p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-3 animate-in zoom-in-95 duration-200">
            <div className="w-14 h-14 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-rose-400 flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-8 h-8 text-rose-400" />
            </div>
            <h2 className="text-xl font-bold text-white">Error de Autenticación</h2>
            <p className="text-xs text-rose-300">{message}</p>
            <p className="text-[11px] text-slate-500 pt-2">Redirigiendo a inicio de sesión...</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0D1117] flex items-center justify-center text-slate-400">
          <div className="w-8 h-8 border-2 border-emerald-500/40 border-t-emerald-400 rounded-full animate-spin" />
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}

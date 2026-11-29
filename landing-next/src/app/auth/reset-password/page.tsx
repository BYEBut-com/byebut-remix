'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Lock, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Logo } from '@/components/brand';

type PageStatus = 'checking' | 'ready' | 'submitting' | 'success' | 'error';

/**
 * /auth/reset-password — destino del email de recuperación de Supabase.
 *
 * Flujos soportados:
 * - PKCE: /auth/callback?mode=recovery&code=... → detectSessionInUrl canjea
 *   el code en background y /auth/callback redirige acá.
 * - Implícito/hash: #type=recovery&access_token=... → PASSWORD_RECOVERY.
 * - Legacy: AuthContext.resetPassword apuntaba directo a esta URL.
 *
 * La sesión de recovery es una sesión Supabase real pero ACOTADA: solo
 * sirve para supabase.auth.updateUser({ password }). Al terminar se
 * redirige a /auth?mode=login (no se fuerza dashboard).
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [status, setStatus] = useState<PageStatus>('checking');
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setStatus('error');
      setMessage('El servicio de autenticación no está configurado.');
      return;
    }

    let cancelled = false;
    let attempts = 0;
    const settledRef = useRef(false);

    const hasSession = async (): Promise<boolean> => {
      const {
        data: { session },
      } = await client.auth.getSession();
      return session !== null;
    };

    // El exchange PKCE puede seguir en curso cuando llegamos desde
    // /auth/callback — reintentar unos segundos antes de declarar el
    // enlace inválido.
    const waitForRecoverySession = async () => {
      while (!cancelled && attempts < 20) {
        attempts += 1;
        try {
          if (await hasSession()) {
            if (!cancelled && !settledRef.current) {
              settledRef.current = true;
              setStatus('ready');
            }
            return;
          }
        } catch {
          /* error transitorio de red/storage — reintenta en el próximo tick */
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (!cancelled && !settledRef.current) {
        settledRef.current = true;
        setStatus('error');
        setMessage(
          'El enlace de recuperación es inválido o expiró. Solicitá uno nuevo desde el inicio de sesión.'
        );
      }
    };

    // Atajo: si el evento PASSWORD_RECOVERY ya disparó (flujo hash), la
    // sesión está lista sin esperar el poll.
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event) => {
      if (
        (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') &&
        !settledRef.current
      ) {
        void hasSession().then((ok) => {
          if (ok && !cancelled && !settledRef.current) {
            settledRef.current = true;
            setStatus('ready');
          }
        });
      }
    });

    void waitForRecoverySession();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;

    if (password.length < 8) {
      setStatus('error');
      setMessage('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setStatus('error');
      setMessage('Las contraseñas no coinciden.');
      return;
    }

    setStatus('submitting');
    setMessage('');

    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      setStatus('success');
      setMessage('Contraseña actualizada correctamente.');
      setTimeout(() => {
        router.push('/auth?mode=login');
      }, 1500);
    } catch (err) {
      setStatus('error');
      setMessage(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo actualizar la contraseña. El enlace puede haber expirado.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#0D1117] text-slate-100 flex flex-col items-center justify-center p-4 relative overflow-hidden font-sans select-none">
      <div className="absolute -top-32 -right-32 w-80 h-80 bg-[#238636]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-80 h-80 bg-[#C9A227]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md bg-[#161B22]/90 backdrop-blur-2xl border border-[#1A5F1A]/40 rounded-3xl shadow-2xl p-8">
        <div className="flex justify-center mb-6">
          <Logo variant="icon" size={40} theme="dark" />
        </div>

        <div className="text-center mb-6">
          <h1 className="text-2xl font-black text-white tracking-tight">
            Restablecer Contraseña
          </h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-1">
            Elegí una nueva contraseña para tu cuenta
          </p>
        </div>

        {status === 'checking' && (
          <div className="space-y-3 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#10B981] mx-auto" />
            <p className="text-xs text-slate-400">Verificando enlace de recuperación...</p>
          </div>
        )}

        {status === 'ready' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Nueva contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Confirmar contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="password"
                  name="confirmPassword"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repetí la contraseña"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full mt-2 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D1117] text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/40 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>Guardar nueva contraseña</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {status === 'submitting' && (
          <div className="space-y-3 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#10B981] mx-auto" />
            <p className="text-xs text-slate-400">Actualizando tu contraseña...</p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-3 text-center animate-in zoom-in-95 duration-200">
            <CheckCircle2 className="w-10 h-10 text-[#10B981] mx-auto" />
            <p className="text-sm text-emerald-200">{message}</p>
            <p className="text-[11px] text-slate-500">Redirigiendo al inicio de sesión...</p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/40 flex items-center gap-2.5 text-rose-200 text-xs animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{message}</span>
            </div>
            <div className="text-center">
              <Link
                href="/auth?mode=login"
                className="text-emerald-300 hover:text-teal-300 text-sm font-bold hover:underline"
              >
                ← Volver al inicio de sesión
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

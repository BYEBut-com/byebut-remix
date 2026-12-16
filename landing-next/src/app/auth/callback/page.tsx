'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuthStore, type MfaMethod } from '@/contexts/auth-store';
import { supabase, getCurrentSession } from '@/lib/supabase';
import { resolveUserDestination } from '@/lib/vertical-routing';
import { Logo } from '@/components/brand';
import MfaChallengeStep from '@/components/auth/mfa-challenge-step';

const VALID_MFA_METHODS: MfaMethod[] = ['totp', 'sms', 'recovery'];

/**
 * Descarta la sesión Supabase local SIN revocar el refresh token.
 *
 * El exchange PKCE de OAuth crea la sesión en el cliente antes de que
 * corramos el gate MFA. Si el usuario tiene segundo factor habilitado,
 * esa sesión no debe quedar usable: hay que borrarla del storage del
 * cliente. `signOut({scope:'local'})` NO sirve porque llama a
 * POST /logout?scope=local y revoca el refresh token — justo el que la
 * sesión retenida en el challenge MFA necesita para completarse.
 *
 * `_removeSession()` es interno de @supabase/auth-js pero es la única
 * vía que limpia storage + notifica SIGNED_OUT sin pegarle al servidor.
 * Fallback: signOut local (degrada: puede revocar el refresh token;
 * el challenge sigue válido por el access token y el usuario puede
 * reintentar OAuth limpio si la sesión expira).
 */
async function discardLocalSupabaseSession(): Promise<void> {
  if (!supabase) return;
  const auth = supabase.auth as unknown as { _removeSession?: () => Promise<unknown> };
  if (typeof auth._removeSession === 'function') {
    await auth._removeSession();
    return;
  }
  await supabase.auth.signOut({ scope: 'local' });
}

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuthData, startMfaChallenge } = useAuthStore();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [mfaPending, setMfaPending] = useState(false);

  // Flujo recovery por hash implícito (#type=recovery&access_token=...):
  // detectSessionInUrl canjea los tokens y emite PASSWORD_RECOVERY. En ese
  // caso NO corre el gate OAuth ni setAuthData — la sesión de recovery la
  // consume /auth/reset-password para llamar supabase.auth.updateUser().
  useEffect(() => {
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        router.replace('/auth/reset-password');
      }
    });
    return () => subscription.unsubscribe();
  }, [router]);

  useEffect(() => {
    /**
     * Gate MFA post-OAuth: la sesión ya existe client-side (exchange
     * PKCE) pero NO se considera login completo hasta que
     * /api/auth/oauth/complete la valide contra mfa_settings.
     *
     * Devuelve 'mfa' si quedó un challenge pendiente (la sesión local
     * ya fue descartada), 'ok' si el login se completó.
     */
    const completeSessionViaGate = async (session: {
      access_token: string;
      refresh_token: string;
      expires_at?: number;
    }): Promise<'ok' | 'mfa'> => {
      const response = await fetch('/api/auth/oauth/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          accessToken: session.access_token,
          refreshToken: session.refresh_token,
          expiresAt: session.expires_at,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        mfa_required?: boolean;
        mfa_token?: string;
        methods?: string[];
        token?: string | null;
        refreshToken?: string | null;
      };

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Error al completar la autenticación');
      }

      if (data.mfa_required && data.mfa_token) {
        // La sesión OAuth NO debe quedar usable en el cliente: se
        // descarta localmente (sin revocar tokens) y el challenge
        // retenido server-side se canjea en /api/auth/mfa/challenge.
        await discardLocalSupabaseSession();
        // Por las dudas: syncSessionCookie pudo setear byebut_session
        // durante el exchange — forzar su limpieza (la respuesta del
        // complete route ya la borra, esto cubre la carrera).
        void fetch('/api/auth/session', {
          method: 'DELETE',
          credentials: 'include',
        }).catch(() => {});
        startMfaChallenge({
          mfaToken: data.mfa_token,
          methods: (data.methods ?? []).filter((m): m is MfaMethod =>
            VALID_MFA_METHODS.includes(m as MfaMethod)
          ),
          // El mfa_token lo emitió el route handler de Next — el verify
          // debe ir same-origin aunque en dev apiBase apunte a Express.
          backend: 'next',
        });
        setMfaPending(true);
        return 'mfa';
      }

      await setAuthData({
        token: data.token || session.access_token,
        refreshToken: data.refreshToken || session.refresh_token,
        isAuthenticated: true,
      });
      return 'ok';
    };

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

        // Password recovery (PKCE): el email de Supabase llega acá con
        // ?mode=recovery&code=... — el exchange ya lo hace detectSessionInUrl
        // en background; la página dedicada pide la nueva contraseña.
        if (mode === 'recovery') {
          router.replace('/auth/reset-password');
          return;
        }

        if (code) {
          if (!supabase) {
            setStatus('error');
            setMessage('Error: Cliente Supabase no inicializado');
            setTimeout(() => router.push('/auth?mode=login'), 3000);
            return;
          }

          // El exchange PKCE ya corrió vía detectSessionInUrl al cargar
          // el cliente; acá solo se consume la sesión resultante.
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

          const result = await completeSessionViaGate(session);
          if (result === 'mfa') return; // MfaChallengeStep toma la UI

          setStatus('success');
          setMessage('¡Sesión verificada exitosamente!');

          setTimeout(async () => {
            const current = await getCurrentSession();
            router.push(resolveUserDestination(current?.user?.user_metadata));
          }, 1200);
          return;
        }

        if (token) {
          if (!refreshToken) {
            setStatus('error');
            setMessage('La respuesta de autenticación no incluyó el token de renovación.');
            setTimeout(() => router.push('/auth?mode=login'), 3000);
            return;
          }

          // OAuth mediado por Express (/api/auth/oauth/callback →
          // redirect con tokens): mismo gate MFA que el flujo PKCE.
          const result = await completeSessionViaGate({
            access_token: token,
            refresh_token: refreshToken,
          });
          if (result === 'mfa') return;

          setStatus('success');
          setMessage(
            mode === 'register' ? '¡Cuenta creada exitosamente!' : '¡Sesión iniciada correctamente!'
          );

          setTimeout(async () => {
            const current = await getCurrentSession();
            router.push(resolveUserDestination(current?.user?.user_metadata));
          }, 1200);
          return;
        }

        const session = await getCurrentSession();

        if (session) {
          // Sesión preexistente en el cliente (p.ej. confirmación de
          // email u otro redirect a /auth/callback): también pasa por
          // el gate para no abrir un bypass de MFA.
          const result = await completeSessionViaGate(session);
          if (result === 'mfa') return;

          setStatus('success');
          setMessage('¡Sesión verificada correctamente!');

          setTimeout(async () => {
            const current = await getCurrentSession();
            router.push(resolveUserDestination(current?.user?.user_metadata));
          }, 1200);
        } else {
          setStatus('error');
          setMessage('No se recibió información de autenticación');
          setTimeout(() => router.push('/auth?mode=login'), 3000);
        }
      } catch (error) {
        setStatus('error');
        setMessage(
          error instanceof Error && error.message
            ? error.message
            : 'Error al procesar la autenticación'
        );
        setTimeout(() => router.push('/auth?mode=login'), 3000);
      }
    };

    handleCallback();
  }, [searchParams, router, setAuthData, startMfaChallenge]);

  return (
    <div className="min-h-screen bg-[#0D1117] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden font-sans select-none">
      <div className="absolute -top-32 -right-32 w-80 h-80 bg-[#238636]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-80 h-80 bg-[#C9A227]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md bg-[#161B22]/90 backdrop-blur-2xl border border-[#1A5F1A]/40 rounded-3xl shadow-2xl p-8 text-center">
        <div className="flex justify-center mb-6">
          <Logo variant="icon" size={40} theme="dark" />
        </div>

        {mfaPending && (
          <div className="text-left">
            <MfaChallengeStep
              onSuccess={async () => {
                const current = await getCurrentSession();
                router.push(resolveUserDestination(current?.user?.user_metadata));
              }}
              onCancel={() => router.push('/auth?mode=login')}
            />
          </div>
        )}

        {!mfaPending && status === 'loading' && (
          <div className="space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[#1A5F1A]/20 border border-[#10B981]/30 text-[#10B981] flex items-center justify-center mx-auto mb-4">
              <Loader2 className="w-7 h-7 animate-spin text-[#10B981]" />
            </div>
            <h2 className="text-xl font-bold text-white">Verificando Credenciales...</h2>
            <p className="text-xs text-slate-400">Estableciendo canal de comunicación seguro</p>
          </div>
        )}

        {!mfaPending && status === 'success' && (
          <div className="space-y-3 animate-in zoom-in-95 duration-200">
            <div className="w-14 h-14 rounded-2xl bg-emerald-950/60 border border-[#10B981]/40 text-[#10B981] flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-[#10B981]" />
            </div>
            <h2 className="text-xl font-bold text-white">{message}</h2>
            <p className="text-xs text-slate-400">Accediendo a tu panel central...</p>
          </div>
        )}

        {!mfaPending && status === 'error' && (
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

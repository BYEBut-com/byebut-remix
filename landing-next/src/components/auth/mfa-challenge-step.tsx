'use client';

/**
 * Paso de segundo factor (MFA) del login.
 *
 * Se muestra cuando useAuthStore.login() devuelve 'mfa_required': el
 * backend (Express en dev, route handler de Next en prod) retuvo la
 * sesión y emitió un mfa_token de 5 minutos. Este componente verifica
 * el código TOTP / SMS / recovery y completa el login.
 *
 * Reutilizable: lo montan authentication-form, auth-modal y signup.
 */

import { useState } from 'react';
import { ShieldCheck, Smartphone, KeyRound, LifeBuoy, ArrowRight, RefreshCw } from 'lucide-react';
import { useAuthStore, type MfaMethod } from '@/contexts/auth-store';

const METHOD_LABELS: Record<MfaMethod, { label: string; hint: string; icon: typeof ShieldCheck }> =
  {
    totp: {
      label: 'App autenticadora',
      hint: 'Código de 6 dígitos de tu app (Google Authenticator, etc.)',
      icon: ShieldCheck,
    },
    sms: {
      label: 'SMS',
      hint: 'Código de 6 dígitos enviado a tu teléfono',
      icon: Smartphone,
    },
    recovery: {
      label: 'Código de recuperación',
      hint: 'Uno de tus códigos de respaldo (8 caracteres)',
      icon: LifeBuoy,
    },
  };

export default function MfaChallengeStep({
  onSuccess,
  onCancel,
}: {
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const {
    mfaChallenge,
    completeMfaLogin,
    resendMfaSmsCode,
    cancelMfaChallenge,
    actionLoading,
    actionError,
  } = useAuthStore();

  const methods = mfaChallenge?.methods ?? [];
  const [method, setMethod] = useState<MfaMethod>(methods[0] ?? 'totp');
  const [code, setCode] = useState('');
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  if (!mfaChallenge) return null;

  const effectiveMethod = methods.includes(method) ? method : (methods[0] ?? 'totp');
  const meta = METHOD_LABELS[effectiveMethod];
  const Icon = meta.icon;
  const isRecovery = effectiveMethod === 'recovery';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    try {
      await completeMfaLogin(effectiveMethod, trimmed);
      onSuccess?.();
    } catch {
      // El error ya quedó en actionError del store.
    }
  };

  const handleResend = async () => {
    setResendState('sending');
    try {
      await resendMfaSmsCode();
      setResendState('sent');
      setTimeout(() => setResendState('idle'), 4000);
    } catch {
      setResendState('error');
      setTimeout(() => setResendState('idle'), 4000);
    }
  };

  const handleCancel = () => {
    cancelMfaChallenge();
    setCode('');
    onCancel?.();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#059669]/20 border border-[#10B981]/30 mb-3">
          <Icon className="w-6 h-6 text-[#10B981]" />
        </div>
        <h2 className="text-lg font-black text-white">Verificación en dos pasos</h2>
        <p className="text-slate-400 text-xs mt-1">
          Tu contraseña es correcta. Ingresa el código de tu segundo factor para continuar.
        </p>
      </div>

      {methods.length > 1 && (
        <div className="flex gap-2">
          {methods.map((m) => {
            const MIcon = METHOD_LABELS[m].icon;
            const active = m === effectiveMethod;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMethod(m);
                  setCode('');
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#059669]/30 border-[#10B981] text-white'
                    : 'bg-[#0A0F1E] border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <MIcon className="w-3.5 h-3.5" />
                {METHOD_LABELS[m].label}
              </button>
            );
          })}
        </div>
      )}

      <div>
        <label
          htmlFor="mfa-challenge-code"
          className="block text-xs font-semibold text-slate-300 mb-1.5"
        >
          {isRecovery ? 'Código de recuperación' : 'Código de verificación'}
        </label>
        <input
          id="mfa-challenge-code"
          type="text"
          inputMode={isRecovery ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          placeholder={isRecovery ? 'XXXX-XXXX' : '000000'}
          maxLength={isRecovery ? 20 : 6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={actionLoading}
          className="w-full px-4 py-2.5 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all text-center tracking-[0.3em] font-mono"
          autoFocus
        />
        <p className="text-[11px] text-slate-500 mt-1.5 text-center">{meta.hint}</p>
      </div>

      {actionError && (
        <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs">
          {actionError}
        </div>
      )}

      <button
        type="submit"
        disabled={actionLoading || !code.trim()}
        className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/60 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        {actionLoading ? (
          <>
            <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            <span>Verificando...</span>
          </>
        ) : (
          <>
            <span>Verificar</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>

      <div className="flex items-center justify-between text-xs">
        {methods.includes('sms') ? (
          <button
            type="button"
            onClick={handleResend}
            disabled={resendState === 'sending' || actionLoading}
            className="text-[#10B981] hover:underline cursor-pointer disabled:opacity-50 flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${resendState === 'sending' ? 'animate-spin' : ''}`} />
            {resendState === 'sent'
              ? 'Código reenviado'
              : resendState === 'error'
                ? 'Error al reenviar'
                : 'Reenviar SMS'}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={handleCancel}
          className="text-slate-500 hover:text-slate-300 cursor-pointer"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

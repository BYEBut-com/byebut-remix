'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  X,
  Building2,
  GraduationCap,
  Check,
  AlertCircle,
  Sparkles,
  Users,
  ArrowRight,
} from 'lucide-react';
import { useAuthStore } from '@/contexts/auth-store';
import { validateEmail, validatePassword, sanitizeInput } from '@/lib/security';
import GoogleOAuthButton from './google-oauth-button';
import FacebookOAuthButton from './facebook-oauth-button';
import MfaChallengeStep from './mfa-challenge-step';
import { Logo } from '@/components/brand';

type AuthMode = 'login' | 'register' | 'forgot';
type UserType = 'family' | 'school' | 'enterprise';

const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email es requerido')
    .max(254, 'Email demasiado largo')
    .refine((email) => validateEmail(email), {
      message: 'Email inválido',
    })
    .transform((email) => sanitizeInput(email.toLowerCase().trim())),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(128, 'Contraseña demasiado larga'),
});

const registerSchema = z.object({
  fullName: z
    .string()
    .min(2, 'Nombre requerido')
    .max(100, 'Nombre demasiado largo')
    .transform((name) => sanitizeInput(name)),
  email: z
    .string()
    .min(1, 'Email es requerido')
    .max(254, 'Email demasiado largo')
    .refine((email) => validateEmail(email), {
      message: 'Email inválido',
    })
    .transform((email) => sanitizeInput(email.toLowerCase().trim())),
  password: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .max(128, 'Contraseña demasiado larga')
    .refine((password) => validatePassword(password).valid, {
      message: 'La contraseña debe incluir mayúsculas y números',
    }),
});

const forgotSchema = z.object({
  email: z
    .string()
    .min(1, 'Email es requerido')
    .refine((email) => validateEmail(email), {
      message: 'Email inválido',
    }),
});

type LoginFormData = z.infer<typeof loginSchema>;
type RegisterFormData = z.infer<typeof registerSchema>;
type ForgotFormData = z.infer<typeof forgotSchema>;

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: 'login' | 'register';
}

export default function AuthModal({ isOpen, onClose, defaultMode = 'login' }: AuthModalProps) {
  const [authMode, setAuthMode] = useState<AuthMode>(defaultMode);
  const [userType, setUserType] = useState<UserType>('family');
  const [showPassword, setShowPassword] = useState(false);

  const {
    login,
    register,
    resetPassword,
    actionLoading,
    actionError,
    actionSuccess,
    clearActionState,
    mfaChallenge,
  } = useAuthStore();

  useEffect(() => {
    setAuthMode(defaultMode);
    clearActionState();
  }, [defaultMode, isOpen, clearActionState]);

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const forgotForm = useForm<ForgotFormData>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  if (!isOpen) return null;

  // SSR guard — createPortal sólo funciona en browser
  if (typeof document === 'undefined') return null;

  // Password strength meter
  const regPassword = registerForm.watch('password') || '';
  const getStrength = (pass: string) => {
    if (!pass) return { score: 0, label: '', color: 'bg-slate-700' };
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 1) return { score: 25, label: 'Débil', color: 'bg-rose-500' };
    if (score === 2) return { score: 50, label: 'Media', color: 'bg-amber-500' };
    if (score === 3) return { score: 75, label: 'Buena', color: 'bg-emerald-400' };
    return { score: 100, label: 'Excelente', color: 'bg-[#10B981]' };
  };
  const strength = getStrength(regPassword);

  /**
   * Navegación post-auth confiable: la cookie `byebut_session` la persiste
   * /api/auth/session (same-origin) y AuthContext la sincroniza
   * fire-and-forget al SIGNED_IN. Si navegáramos con router.push antes de
   * que termine, el guard de /dashboard (server component) no vería la
   * sesión y rebotaría a /auth — el usuario "no iría a ningún lado".
   * Acá esperamos el sync explícitamente y hacemos hard navigation para
   * que el server lea las cookies frescas (mismo patrón que
   * authentication-form.tsx).
   */
  const goToDashboard = async (path = '/dashboard') => {
    const session = useAuthStore.getState().session;
    if (session?.access_token && typeof session.expires_at === 'number') {
      try {
        await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            accessToken: session.access_token,
            expiresAt: session.expires_at,
          }),
        });
      } catch {
        /* AuthContext reintenta el sync; navegamos igual */
      }
    }
    window.location.href = path;
  };

  const onLoginSubmit = async (data: LoginFormData) => {
    clearActionState();
    try {
      const result = await login(data.email, data.password);
      // MFA: el store cargó mfaChallenge — el modal muestra el paso de código.
      if (result === 'mfa_required') return;
      onClose();
      void goToDashboard();
    } catch {}
  };

  const onRegisterSubmit = async (data: RegisterFormData) => {
    clearActionState();
    try {
      await register(data.email, data.password, data.fullName, userType);
      onClose();
      void goToDashboard('/dashboard?newUser=true');
    } catch {}
  };

  const onForgotSubmit = async (data: ForgotFormData) => {
    clearActionState();
    try {
      await resetPassword(data.email);
    } catch {}
  };

  const userTypeOptions = [
    {
      type: 'family' as UserType,
      icon: Users,
      label: 'Hogar',
      desc: 'Hábitos compartidos y tiempo de calidad',
    },
    {
      type: 'school' as UserType,
      icon: GraduationCap,
      label: 'Aula',
      desc: 'Foco, acuerdos y bienestar digital',
    },
    {
      type: 'enterprise' as UserType,
      icon: Building2,
      label: 'Equipo',
      desc: 'Descanso, foco e impacto medible',
    },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-[#059669]/40 bg-[#0E1424] p-6 text-slate-100 shadow-2xl animate-in zoom-in-95 duration-200 sm:p-8">
        {/* Glow corner */}
        <div className="absolute -top-20 -right-20 w-48 h-48 bg-[#10B981]/20 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-[#2DD4BF]/10 rounded-full blur-2xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors z-20 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="text-center mb-6">
          <div className="flex justify-center mb-2">
            <Logo variant="icon" size={36} theme="dark" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#059669]/30 border border-[#10B981]/30 text-[#10B981] text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#2DD4BF]" />
            {authMode === 'login'
              ? 'Bienvenido de nuevo'
              : authMode === 'register'
                ? 'Acceso a tu cuenta'
                : 'Recuperar Cuenta'}
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            {authMode === 'login'
              ? 'Iniciar Sesión'
              : authMode === 'register'
                ? 'Crear Cuenta'
                : 'Recuperar Contraseña'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {authMode === 'login'
              ? 'Accede a tu panel central de bienestar digital'
              : authMode === 'register'
                ? 'Prueba de 7 días sin costo ni compromiso'
                : 'Ingresa tu correo para recibir las instrucciones'}
          </p>
        </div>

        {/* User Type Tabs (Registro) */}
        {authMode === 'register' && (
          <div className="mb-5">
            <span className="block text-[11px] font-semibold text-slate-300 mb-1.5">
              Perfil de uso:
            </span>
            <div className="grid gap-2 sm:grid-cols-3">
              {userTypeOptions.map(({ type, icon: Icon, label, desc }) => {
                const isSelected = userType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setUserType(type)}
                    className={`min-h-[88px] rounded-2xl border p-3 text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#0B3527] border-[#10B981] text-white shadow-[0_0_0_1px_rgba(16,185,129,.15)]'
                        : 'bg-[#0A0F1E] border-slate-800 text-slate-400 hover:border-slate-600 hover:bg-[#131B2E]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-lg ${isSelected ? 'bg-[#10B981]/15' : 'bg-white/5'}`}
                      >
                        <Icon
                          className={`h-4 w-4 ${isSelected ? 'text-[#2DD4BF]' : 'text-slate-500'}`}
                        />
                      </span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-[#10B981]" />}
                    </div>
                    <span className="mt-2 block text-xs font-bold">{label}</span>
                    <span
                      className={`mt-0.5 block text-[10px] leading-tight ${isSelected ? 'text-white/65' : 'text-slate-500'}`}
                    >
                      {desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* OAuth Buttons */}
        {authMode !== 'forgot' && (
          <>
            <div className="space-y-2 mb-4">
              <GoogleOAuthButton mode={authMode === 'register' ? 'register' : 'login'} />
              <FacebookOAuthButton mode={authMode === 'register' ? 'register' : 'login'} />
            </div>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-800"></div>
              </div>
              <div className="relative flex justify-center text-[11px]">
                <span className="px-2 bg-[#0E1424] text-slate-500 font-medium">
                  o con tu correo
                </span>
              </div>
            </div>
          </>
        )}

        {/* Error Alert */}
        {actionError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 flex items-center gap-2 text-rose-200 text-xs">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Success Alert */}
        {actionSuccess && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-950/40 border border-[#10B981]/40 flex items-center gap-2 text-emerald-200 text-xs">
            <Check className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>
              {authMode === 'forgot'
                ? 'Enlace enviado. Revisa tu casilla de correo.'
                : '¡Operación exitosa!'}
            </span>
          </div>
        )}

        {/* 1. LOGIN (o paso MFA si el backend pidió segundo factor) */}
        {authMode === 'login' && mfaChallenge && (
          <MfaChallengeStep
            onSuccess={() => {
              onClose();
              void goToDashboard();
            }}
          />
        )}
        {authMode === 'login' && !mfaChallenge && (
          <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-3.5">
            <div>
              <label
                htmlFor="auth-modal-login-email"
                className="block text-xs font-semibold text-slate-300 mb-1"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  id="auth-modal-login-email"
                  type="email"
                  placeholder="tu@email.com"
                  autoComplete="email"
                  className="w-full pl-9 pr-4 py-2 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                  {...loginForm.register('email')}
                  disabled={actionLoading}
                />
              </div>
              {loginForm.formState.errors.email && (
                <p className="text-[10px] text-rose-400 mt-1">
                  {loginForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="auth-modal-login-password"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Contraseña
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('forgot');
                    clearActionState();
                  }}
                  className="text-[10px] text-[#10B981] hover:underline cursor-pointer"
                >
                  ¿Olvidaste la clave?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  id="auth-modal-login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full pl-9 pr-9 py-2 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                  {...loginForm.register('password')}
                  disabled={actionLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              {loginForm.formState.errors.password && (
                <p className="text-[10px] text-rose-400 mt-1">
                  {loginForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={actionLoading}
              className="w-full mt-2 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 hover:opacity-95 text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/60 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {actionLoading ? 'Iniciando...' : 'Iniciar Sesión'}
            </button>
          </form>
        )}

        {/* 2. REGISTER */}
        {authMode === 'register' && (
          <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-3.5">
            <div>
              <label
                htmlFor="auth-modal-register-name"
                className="block text-xs font-semibold text-slate-300 mb-1"
              >
                Nombre Completo
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  id="auth-modal-register-name"
                  type="text"
                  placeholder="Ej. Juan Pérez"
                  autoComplete="name"
                  className="w-full pl-9 pr-4 py-2 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                  {...registerForm.register('fullName')}
                  disabled={actionLoading}
                />
              </div>
              {registerForm.formState.errors.fullName && (
                <p className="text-[10px] text-rose-400 mt-1">
                  {registerForm.formState.errors.fullName.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-modal-register-email"
                className="block text-xs font-semibold text-slate-300 mb-1"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  id="auth-modal-register-email"
                  type="email"
                  placeholder="tu@email.com"
                  autoComplete="email"
                  className="w-full pl-9 pr-4 py-2 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                  {...registerForm.register('email')}
                  disabled={actionLoading}
                />
              </div>
              {registerForm.formState.errors.email && (
                <p className="text-[10px] text-rose-400 mt-1">
                  {registerForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-modal-register-password"
                className="block text-xs font-semibold text-slate-300 mb-1"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  id="auth-modal-register-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Mínimo 8 caracteres"
                  autoComplete="new-password"
                  className="w-full pl-9 pr-9 py-2 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                  {...registerForm.register('password')}
                  disabled={actionLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              {registerForm.formState.errors.password && (
                <p className="text-[10px] text-rose-400 mt-1">
                  {registerForm.formState.errors.password.message}
                </p>
              )}

              {regPassword.length > 0 && (
                <div className="mt-1.5 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Seguridad:</span>
                    <span className="font-bold text-slate-200">{strength.label}</span>
                  </div>
                  <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${strength.color} transition-all duration-300`}
                      style={{ width: `${strength.score}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={actionLoading}
              className="w-full mt-2 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 hover:opacity-95 text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/60 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {actionLoading ? 'Creando cuenta...' : 'Crear Cuenta Gratis'}
            </button>
          </form>
        )}

        {/* 3. FORGOT */}
        {authMode === 'forgot' && (
          <form onSubmit={forgotForm.handleSubmit(onForgotSubmit)} className="space-y-3.5">
            <div>
              <label
                htmlFor="auth-modal-forgot-email"
                className="block text-xs font-semibold text-slate-300 mb-1"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  id="auth-modal-forgot-email"
                  type="email"
                  placeholder="tu@email.com"
                  autoComplete="email"
                  className="w-full pl-9 pr-4 py-2 bg-[#0A0F1E] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                  {...forgotForm.register('email')}
                  disabled={actionLoading}
                />
              </div>
              {forgotForm.formState.errors.email && (
                <p className="text-[10px] text-rose-400 mt-1">
                  {forgotForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={actionLoading}
              className="w-full mt-2 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 hover:opacity-95 text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/60 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {actionLoading ? 'Enviando...' : 'Enviar Enlace'}
            </button>
          </form>
        )}

        {/* Switch mode footer */}
        <div className="mt-5 pt-4 border-t border-slate-800/80 text-center text-xs text-slate-400">
          {authMode === 'register' ? (
            <p>
              ¿Ya tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  clearActionState();
                }}
                className="text-[#10B981] font-bold hover:underline cursor-pointer"
              >
                Inicia sesión →
              </button>
            </p>
          ) : authMode === 'login' ? (
            <p>
              ¿No tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  clearActionState();
                }}
                className="text-[#10B981] font-bold hover:underline cursor-pointer"
              >
                Regístrate gratis →
              </button>
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                clearActionState();
              }}
              className="text-[#10B981] font-bold hover:underline cursor-pointer"
            >
              ← Volver a inicio de sesión
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Check,
  AlertCircle,
  Building2,
  GraduationCap,
  Users,
  Tv,
} from 'lucide-react';
import { useAuthStore } from '@/contexts/auth-store';
import { claimReferral } from '@/lib/referrals';
import { validateEmail, validatePassword, sanitizeInput } from '@/lib/security';
import { useReferralCapture } from '@/hooks/useReferralCapture';
import GoogleOAuthButton from './google-oauth-button';
import FacebookOAuthButton from './facebook-oauth-button';
import MfaChallengeStep from './mfa-challenge-step';
import { Logo } from '@/components/brand';

type AuthMode = 'login' | 'register' | 'forgot';
type UserType = 'family' | 'school' | 'enterprise' | 'casino';

// Zod schemas para validación type-safe con sanitización
const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email es requerido')
    .refine((email) => validateEmail(email), { message: 'Email inválido' }),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(128, 'Contraseña demasiado larga'),
});

const registerSchema = z.object({
  fullName: z
    .string()
    .min(2, 'Nombre requerido (mínimo 2 letras)')
    .max(100, 'Nombre demasiado largo')
    .transform((name) => sanitizeInput(name)),
  email: z
    .string()
    .min(1, 'Email es requerido')
    .max(254, 'Email demasiado largo')
    .refine((email) => validateEmail(email), {
      message: 'Email inválido',
    })
    .transform((email) => sanitizeInput(email)),
  password: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .max(128, 'Contraseña demasiado larga')
    .refine((password) => validatePassword(password).valid, {
      message: 'La contraseña debe incluir mayúsculas, minúsculas y números',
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

export default function AuthenticationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [userType, setUserType] = useState<UserType>('family');
  const [showPassword, setShowPassword] = useState(false);

  // Referral Capture: reads ?ref= from URL → localStorage → cookie
  const { referralCode, clearReferral } = useReferralCapture();
  const [referralBannerDismissed, setReferralBannerDismissed] = useState(false);
  const [referralClaimFailed, setReferralClaimFailed] = useState(false);

  // Switch to register mode if arriving via referral link
  useEffect(() => {
    const urlMode = searchParams?.get('mode');
    const urlRef = searchParams?.get('ref');
    if (urlRef && !urlMode) setAuthMode('register');
    if (urlMode === 'register') setAuthMode('register');
  }, [searchParams]);

  const {
    login,
    register,
    resetPassword,
    setActionError,
    actionLoading,
    actionError,
    actionSuccess,
    clearActionState,
    mfaChallenge,
  } = useAuthStore();

  const applyReferral = async (): Promise<boolean> => {
    if (!referralCode) return true;

    try {
      await claimReferral(referralCode);
      clearReferral();
      setReferralClaimFailed(false);
      return true;
    } catch {
      setReferralClaimFailed(true);
      setActionError(
        'Tu cuenta se creó, pero no se pudo confirmar el referido. Conservamos el código para reintentar.'
      );
      return false;
    }
  };

  const retryReferralClaim = async () => {
    clearActionState();
    if (await applyReferral()) redirectToDashboard();
  };

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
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

  // Password strength meter
  const regPassword = registerForm.watch('password') || '';
  const getStrength = (pass: string) => {
    if (!pass) return { score: 0, label: '', color: 'bg-zinc-700' };
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 1) return { score: 25, label: 'Débil', color: 'bg-rose-500' };
    if (score === 2) return { score: 50, label: 'Media', color: 'bg-amber-500' };
    if (score === 3) return { score: 75, label: 'Buena', color: 'bg-emerald-400' };
    return { score: 100, label: 'Excelente', color: 'bg-emerald-500' };
  };
  const strength = getStrength(regPassword);

  // ?next=<ruta interna> post-login/registro (p.ej. volver a /factcheck).
  // Solo paths internos: empiezan con '/' y nunca con '//' (open redirect).
  const nextParam = searchParams?.get('next');
  const nextPath =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;

  const redirectToDashboard = () => {
    // Redirección confiable al dashboard: asegura que las cookies httpOnly se lean frescas
    setTimeout(() => {
      window.location.href = nextPath || '/dashboard';
    }, 150);
  };

  const onLoginSubmit = async (data: LoginFormData) => {
    clearActionState();
    try {
      const result = await login(data.email, data.password);
      // MFA: el store ya cargó mfaChallenge — el form muestra el paso de código.
      if (result === 'mfa_required') return;
      redirectToDashboard();
    } catch {}
  };

  // Stub error handler to swallow validation errors and prevent unhandled promise rejections
  const onLoginError = (errors: any) => {
    // No action needed; errors are displayed via formState
  };

  const onRegisterSubmit = async (data: RegisterFormData) => {
    clearActionState();

    try {
      await register(data.email, data.password, data.fullName, userType);

      // Esperar el claim antes de navegar evita abortar el request al salir de la página.
      if (!(await applyReferral())) return;

      setTimeout(() => {
        window.location.href = nextPath || '/dashboard?newUser=true';
      }, 150);
    } catch {}
  };

  const onForgotSubmit = async (data: ForgotFormData) => {
    clearActionState();
    try {
      await resetPassword(data.email);
    } catch {}
  };

  const userTypeOptions = [
    { type: 'family' as UserType, icon: Users, label: 'Familia', desc: 'Hogar & TV' },
    { type: 'school' as UserType, icon: GraduationCap, label: 'Escuela', desc: 'Aulas & Foco' },
    { type: 'enterprise' as UserType, icon: Building2, label: 'Empresa', desc: 'Productividad' },
    { type: 'casino' as UserType, icon: Tv, label: 'Comercial', desc: 'Eco-Dimming' },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between p-4 relative overflow-hidden font-sans select-none">
      {/* Background ambient glowing spheres */}
      <div className="absolute -top-32 -right-32 w-80 h-80 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-80 h-80 bg-emerald-400/10 rounded-full blur-3xl pointer-events-none delay-1000" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl h-80 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Navbar */}
      <header className="relative z-10 max-w-4xl mx-auto w-full py-4 flex items-center justify-between">
        <Link href="/" className="group flex items-center gap-2">
          <Logo variant="full" size={32} theme="dark" />
        </Link>
        <Link
          href="/"
          className="text-xs text-zinc-400 hover:text-emerald-400 transition-colors font-medium"
        >
          ← Volver al inicio
        </Link>
      </header>

      {/* Center Form Card */}
      <main className="relative z-10 w-full max-w-md mx-auto my-auto py-6">
        <div className="bg-zinc-900/95 rounded-xl border border-zinc-800 p-6 sm:p-8">
          {/* Referral registration remains unavailable until its database contract is deployed. */}
          {referralCode && authMode === 'register' && !referralBannerDismissed && (
            <div className="mb-5 relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 p-4">
              {/* Ambient glow */}
              <div className="absolute -top-4 -right-4 w-24 h-24 bg-emerald-500/20 rounded-full blur-2xl pointer-events-none" />
              <div className="flex items-start gap-3">
                <div className="shrink-0 w-9 h-9 rounded-lg bg-emerald-500 flex items-center justify-center">
                  <ShieldCheck className="w-4.5 h-4.5 text-zinc-950" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-emerald-400 text-xs font-semibold mb-0.5">
                    Referidos temporalmente pausados
                  </p>
                  <p className="text-zinc-100 text-sm font-bold leading-tight">
                    El código{' '}
                    <span className="font-mono text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded-md">
                      {referralCode}
                    </span>{' '}
                    no se aplicará. Puedes quitarlo para registrarte sin beneficios de referido.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearReferral();
                    setReferralBannerDismissed(true);
                  }}
                  className="shrink-0 text-zinc-500 hover:text-zinc-300 transition-colors text-lg leading-none"
                  aria-label="Quitar código de referido"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {/* Card Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              {authMode === 'login'
                ? 'Bienestar Digital Seguro'
                : authMode === 'register'
                  ? 'Acceso a tu cuenta'
                  : 'Recuperar Cuenta'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-zinc-100 tracking-tight">
              {authMode === 'login'
                ? 'Acceder'
                : authMode === 'register'
                  ? 'Registrarse'
                  : 'Recuperar Contraseña'}
            </h1>
            <p className="text-zinc-400 text-xs sm:text-sm mt-1">
              {authMode === 'login'
                ? 'Ingresa tus credenciales para acceder al dashboard'
                : authMode === 'register'
                  ? 'Crea tu cuenta de bienestar digital en 1 minuto'
                  : 'Te enviaremos un enlace seguro para restablecer tu contraseña'}
            </p>
          </div>

          {/* User Type Selector (Solo en Registro) */}
          {authMode === 'register' && (
            <div className="mb-6">
              <span className="block text-xs font-semibold text-zinc-300 mb-2">
                Perfil de uso:
              </span>
              <div className="grid grid-cols-2 gap-2">
                {userTypeOptions.map(({ type, icon: Icon, label, desc }) => {
                  const isSelected = userType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setUserType(type)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <Icon
                          className={`w-4 h-4 ${isSelected ? 'text-emerald-400' : 'text-zinc-500'}`}
                        />
                        {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-zinc-100">{label}</p>
                        <p className="text-[10px] text-zinc-400 leading-tight">{desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Social OAuth Buttons (Login & Register) */}
          {authMode !== 'forgot' && (
            <>
              <div className="space-y-2.5 mb-5">
                <GoogleOAuthButton mode={authMode === 'register' ? 'register' : 'login'} />
                <FacebookOAuthButton mode={authMode === 'register' ? 'register' : 'login'} />
              </div>

              {/* Divider */}
              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-zinc-800"></div>
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-3 bg-zinc-900 text-zinc-500 font-medium">
                    O continúa con email
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Error Message */}
          {actionError && (
            <div className="mb-4 p-3 rounded-2xl bg-rose-950/40 border border-rose-500/40 flex items-center gap-2.5 text-rose-200 text-xs animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
          {referralClaimFailed && (
            <div className="mb-4 flex flex-wrap gap-3 text-xs">
              <button
                type="button"
                onClick={retryReferralClaim}
                className="text-emerald-300 underline underline-offset-2"
              >
                Reintentar referido
              </button>
              <button
                type="button"
                onClick={redirectToDashboard}
                className="text-zinc-300 underline underline-offset-2"
              >
                Continuar al dashboard
              </button>
            </div>
          )}

          {/* Success Message */}
          {actionSuccess && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 flex items-center gap-2.5 text-emerald-200 text-xs animate-in fade-in">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {authMode === 'forgot'
                  ? 'Enlace de recuperación enviado. Revisa tu casilla de correo.'
                  : '¡Operación exitosa! Redirigiendo...'}
              </span>
            </div>
          )}

          {/* 1. LOGIN FORM (o paso MFA si el backend pidió segundo factor) */}
          {authMode === 'login' && mfaChallenge && (
            <MfaChallengeStep onSuccess={redirectToDashboard} />
          )}
          {authMode === 'login' && !mfaChallenge && (
            <form
              noValidate
              onSubmit={loginForm.handleSubmit(onLoginSubmit, onLoginError)}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="auth-form-login-email"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id="auth-form-login-email"
                    type="email"
                    placeholder="tu@email.com"
                    aria-label="Email"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
                    {...loginForm.register('email')}
                    disabled={actionLoading}
                  />
                </div>
                {loginForm.formState.errors.email && (
                  <p className="text-[11px] text-rose-400 mt-1">
                    {loginForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-form-login-password"
                    className="block text-xs font-semibold text-zinc-300"
                  >
                    Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('forgot');
                      clearActionState();
                    }}
                    className="text-[11px] text-emerald-400 hover:underline cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id="auth-form-login-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    aria-label="Contraseña"
                    className="w-full pl-10 pr-10 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
                    {...loginForm.register('password')}
                    disabled={actionLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {loginForm.formState.errors.password && (
                  <p className="text-[11px] text-rose-400 mt-1">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={actionLoading}
                className="w-full mt-2 py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-sm font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-zinc-950/40 border-t-zinc-950 rounded-full animate-spin" />
                    <span>Iniciando sesión...</span>
                  </>
                ) : (
                  <>
                    <span>Iniciar Sesión</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* 2. REGISTER FORM */}
          {authMode === 'register' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  registerForm.handleSubmit(onRegisterSubmit, () => {})(e);
                } catch (err) {}
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="auth-form-register-name"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Nombre Completo
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id="auth-form-register-name"
                    type="text"
                    placeholder="Ej. Juan Pérez"
                    autoComplete="name"
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
                    {...registerForm.register('fullName')}
                    disabled={actionLoading}
                  />
                </div>
                {registerForm.formState.errors.fullName && (
                  <p className="text-[11px] text-rose-400 mt-1">
                    {registerForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-form-register-email"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id="auth-form-register-email"
                    type="email"
                    placeholder="tu@email.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
                    {...registerForm.register('email')}
                    disabled={actionLoading}
                  />
                </div>
                {registerForm.formState.errors.email && (
                  <p className="text-[11px] text-rose-400 mt-1">
                    {registerForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-form-register-password"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id="auth-form-register-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Mínimo 8 caracteres"
                    autoComplete="new-password"
                    className="w-full pl-10 pr-10 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
                    {...registerForm.register('password')}
                    disabled={actionLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {registerForm.formState.errors.password && (
                  <p className="text-[11px] text-rose-400 mt-1">
                    {registerForm.formState.errors.password.message}
                  </p>
                )}

                {/* Strength Meter */}
                {regPassword.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-zinc-400">
                      <span>Seguridad:</span>
                      <span className="font-bold text-zinc-200">{strength.label}</span>
                    </div>
                    <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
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
                className="w-full mt-2 py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-sm font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-zinc-950/40 border-t-zinc-950 rounded-full animate-spin" />
                    <span>Creando cuenta...</span>
                  </>
                ) : (
                  <>
                    <span>Crear Cuenta Gratis</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* 3. FORGOT PASSWORD FORM */}
          {authMode === 'forgot' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  forgotForm.handleSubmit(onForgotSubmit, () => {})(e);
                } catch (err) {}
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="auth-form-forgot-email"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id="auth-form-forgot-email"
                    type="email"
                    placeholder="tu@email.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
                    {...forgotForm.register('email')}
                    disabled={actionLoading}
                  />
                </div>
                {forgotForm.formState.errors.email && (
                  <p className="text-[11px] text-rose-400 mt-1">
                    {forgotForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={actionLoading}
                className="w-full mt-2 py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-sm font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-zinc-950/40 border-t-zinc-950 rounded-full animate-spin" />
                    <span>Enviando enlace...</span>
                  </>
                ) : (
                  <>
                    <span>Enviar Enlace de Recuperación</span>
                    <Mail className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Toggle between Register / Login / Forgot */}
          <div className="mt-6 pt-5 border-t border-zinc-800/80 text-center text-xs text-zinc-400">
            {authMode === 'register' ? (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  clearActionState();
                }}
                className="text-emerald-400 font-bold hover:underline cursor-pointer"
              >
                ¿Ya tienes cuenta? Iniciar Sesión
              </button>
            ) : authMode === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  clearActionState();
                }}
                className="text-emerald-400 font-bold hover:underline cursor-pointer"
              >
                ¿No tienes cuenta? Regístrate
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  clearActionState();
                }}
                className="text-emerald-400 font-bold hover:underline cursor-pointer"
              >
                ← Volver al inicio de sesión
              </button>
            )}
          </div>
        </div>

        {/* Bottom Trust Badge */}
        <div className="mt-6 flex items-center justify-center gap-4 text-[11px] text-zinc-500">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Encriptación TLS 256-bit
          </span>
          <span>•</span>
          <span>Certificado COPPA / GDPR</span>
        </div>
      </main>

      {/* Footer minimal */}
      <footer className="relative z-10 max-w-4xl mx-auto w-full py-4 text-center text-xs text-zinc-600">
        © {new Date().getFullYear()} ByeBut. Todos los derechos reservados.
      </footer>
    </div>
  );
}

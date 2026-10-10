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
  Gift,
  Leaf,
  Coins,
} from 'lucide-react';
import { useAuthStore } from '@/contexts/auth-store';
import { validateEmail, validatePassword, sanitizeInput } from '@/lib/security';
import { useReferralCapture } from '@/hooks/useReferralCapture';
import GoogleOAuthButton from './google-oauth-button';
import FacebookOAuthButton from './facebook-oauth-button';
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
    actionLoading,
    actionError,
    actionSuccess,
    clearActionState,
  } = useAuthStore();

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

  const onLoginSubmit = async (data: LoginFormData) => {
    clearActionState();
    try {
      await login(data.email, data.password);
      // Redirección confiable al dashboard: asegura que las cookies httpOnly se lean frescas
      setTimeout(() => {
        window.location.href = '/dashboard';
      }, 150);
    } catch {}
  };

  // Stub error handler to swallow validation errors and prevent unhandled promise rejections
  const onLoginError = (errors: any) => {
    // No action needed; errors are displayed via formState
  };

  const onRegisterSubmit = async (data: RegisterFormData) => {
    clearActionState();
    try {
      // Pass referralCode as option so the backend applies Win-Win rewards
      await register(data.email, data.password, data.fullName, userType, {
        referralCode: referralCode || undefined,
      });
      // Clear stored code after successful registration
      if (referralCode) clearReferral();
      setTimeout(() => {
        window.location.href = '/dashboard?newUser=true';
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
    <div className="min-h-screen bg-[#0D1117] text-slate-100 flex flex-col justify-between p-4 relative overflow-hidden font-sans select-none">
      {/* Background ambient glowing spheres */}
      <div className="absolute -top-32 -right-32 w-80 h-80 bg-[#238636]/20 rounded-full blur-3xl pointer-events-none animate-pulse" />
      <div className="absolute -bottom-32 -left-32 w-80 h-80 bg-[#C9A227]/10 rounded-full blur-3xl pointer-events-none animate-pulse delay-1000" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl h-80 bg-[#1A5F1A]/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Navbar */}
      <header className="relative z-10 max-w-4xl mx-auto w-full py-4 flex items-center justify-between">
        <Link href="/" className="group flex items-center gap-2">
          <Logo variant="full" size={32} theme="dark" />
        </Link>
        <Link
          href="/"
          className="text-xs text-slate-400 hover:text-emerald-400 transition-colors font-medium"
        >
          ← Volver al inicio
        </Link>
      </header>

      {/* Center Form Card */}
      <main className="relative z-10 w-full max-w-md mx-auto my-auto py-6">
        <div className="bg-[#161B22]/95 backdrop-blur-2xl rounded-3xl border border-[#1A5F1A]/40 shadow-2xl p-6 sm:p-8">
          {/* Win-Win Referral VIP Banner */}
          {referralCode && authMode === 'register' && !referralBannerDismissed && (
            <div className="mb-5 relative overflow-hidden rounded-2xl border border-[#C9A227]/50 bg-gradient-to-br from-[#C9A227]/15 via-[#1A5F1A]/10 to-[#0D1117] p-4">
              {/* Ambient glow */}
              <div className="absolute -top-4 -right-4 w-24 h-24 bg-[#C9A227]/20 rounded-full blur-2xl pointer-events-none" />
              <div className="flex items-start gap-3">
                <div className="shrink-0 w-9 h-9 rounded-xl bg-gradient-to-br from-[#C9A227] to-[#A78B55] flex items-center justify-center">
                  <Gift className="w-4.5 h-4.5 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[#C9A227] text-xs font-black tracking-wider uppercase mb-0.5">
                    🎉 Invitación Especial Aplicada
                  </p>
                  <p className="text-white text-sm font-bold leading-tight">
                    Al registrarte con el código{' '}
                    <span className="font-mono text-[#10B981] bg-[#10B981]/10 px-1.5 py-0.5 rounded-md">
                      {referralCode}
                    </span>{' '}
                    obtienes:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="flex items-center gap-1 bg-[#1A5F1A]/30 text-emerald-300 text-[11px] font-semibold px-2.5 py-1 rounded-full border border-[#10B981]/30">
                      <ShieldCheck className="w-3 h-3" />
                      30 días VIP gratis
                    </span>
                    <span className="flex items-center gap-1 bg-[#C9A227]/15 text-amber-300 text-[11px] font-semibold px-2.5 py-1 rounded-full border border-[#C9A227]/30">
                      <Coins className="w-3 h-3" />
                      50 tokens $BYE
                    </span>
                    <span className="flex items-center gap-1 bg-emerald-950/40 text-emerald-400 text-[11px] font-semibold px-2.5 py-1 rounded-full border border-emerald-700/30">
                      <Leaf className="w-3 h-3" />
                      25 Brotes ECO
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReferralBannerDismissed(true)}
                  className="shrink-0 text-slate-500 hover:text-slate-300 transition-colors text-lg leading-none"
                  aria-label="Cerrar banner"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {/* Card Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1A5F1A]/30 border border-[#10B981]/30 text-[#10B981] text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5 text-[#C9A227]" />
              {authMode === 'login'
                ? 'Bienestar Digital Seguro'
                : authMode === 'register'
                  ? 'Acceso Premium Inmediato'
                  : 'Recuperar Cuenta'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {authMode === 'login'
                ? 'Acceder'
                : authMode === 'register'
                  ? 'Registrarse'
                  : 'Recuperar Contraseña'}
            </h1>
            <p className="text-slate-400 text-xs sm:text-sm mt-1">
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
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                Perfil de uso:
              </label>
              <div className="grid grid-cols-2 gap-2">
                {userTypeOptions.map(({ type, icon: Icon, label, desc }) => {
                  const isSelected = userType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setUserType(type)}
                      className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'bg-gradient-to-br from-[#1A5F1A] to-[#238636] border-[#10B981] text-white shadow-lg shadow-emerald-950/50'
                          : 'bg-[#0D1117] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <Icon
                          className={`w-4 h-4 ${isSelected ? 'text-[#C9A227]' : 'text-slate-500'}`}
                        />
                        {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                      </div>
                      <div>
                        <p
                          className={`text-xs font-bold text-slate-100 ${isSelected ? 'bg-gradient-to-br' : ''}`}
                        >
                          {label}
                        </p>
                        <p className="text-[10px] text-slate-400 leading-tight">{desc}</p>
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
                  <div className="w-full border-t border-slate-800"></div>
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-3 bg-[#161B22] text-slate-500 font-medium">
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

          {/* Success Message */}
          {actionSuccess && (
            <div className="mb-4 p-3 rounded-2xl bg-emerald-950/40 border border-[#10B981]/40 flex items-center gap-2.5 text-emerald-200 text-xs animate-in fade-in">
              <Check className="w-4 h-4 text-[#10B981] shrink-0" />
              <span>
                {authMode === 'forgot'
                  ? 'Enlace de recuperación enviado. Revisa tu casilla de correo.'
                  : '¡Operación exitosa! Redirigiendo...'}
              </span>
            </div>
          )}

          {/* 1. LOGIN FORM */}
          {authMode === 'login' && (
            <form
              noValidate
              onSubmit={loginForm.handleSubmit(onLoginSubmit, onLoginError)}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    placeholder="tu@email.com"
                    aria-label="Email"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-[#0D1117] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all"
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
                  <label className="block text-xs font-semibold text-slate-300">Contraseña</label>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('forgot');
                      clearActionState();
                    }}
                    className="text-[11px] text-[#10B981] hover:underline cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    aria-label="Contraseña"
                    className="w-full pl-10 pr-10 py-2.5 bg-[#0D1117] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                    {...loginForm.register('password')}
                    disabled={actionLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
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
                className="w-full mt-2 py-3 bg-gradient-to-r from-[#1A5F1A] via-[#238636] to-[#10B981] hover:opacity-95 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/60 transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              >
                {actionLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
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
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Nombre Completo
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Ej. Juan Pérez"
                    autoComplete="name"
                    className="w-full pl-10 pr-4 py-2.5 bg-[#0D1117] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all"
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
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    placeholder="tu@email.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-[#0D1117] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all"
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
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Mínimo 8 caracteres"
                    autoComplete="new-password"
                    className="w-full pl-10 pr-10 py-2.5 bg-[#0D1117] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all"
                    {...registerForm.register('password')}
                    disabled={actionLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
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
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>Seguridad:</span>
                      <span className="font-bold text-slate-200">{strength.label}</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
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
                className="w-full mt-2 py-3 bg-gradient-to-r from-[#1A5F1A] via-[#238636] to-[#10B981] hover:opacity-95 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/60 transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              >
                {actionLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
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
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    placeholder="tu@email.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-[#0D1117] border border-slate-800 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-all"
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
                className="w-full mt-2 py-3 bg-gradient-to-r from-[#1A5F1A] via-[#238636] to-[#10B981] hover:opacity-95 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/60 transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              >
                {actionLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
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
          <div className="mt-6 pt-5 border-t border-slate-800/80 text-center text-xs text-slate-400">
            {authMode === 'register' ? (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  clearActionState();
                }}
                className="text-[#10B981] font-bold hover:underline cursor-pointer"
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
                className="text-[#10B981] font-bold hover:underline cursor-pointer"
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
                className="text-[#10B981] font-bold hover:underline cursor-pointer"
              >
                ← Volver al inicio de sesión
              </button>
            )}
          </div>
        </div>

        {/* Bottom Trust Badge */}
        <div className="mt-6 flex items-center justify-center gap-4 text-[11px] text-slate-500">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
            Encriptación TLS 256-bit
          </span>
          <span>•</span>
          <span>Certificado COPPA / GDPR</span>
        </div>
      </main>

      {/* Footer minimal */}
      <footer className="relative z-10 max-w-4xl mx-auto w-full py-4 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} ByeBut. Todos los derechos reservados.
      </footer>
    </div>
  );
}

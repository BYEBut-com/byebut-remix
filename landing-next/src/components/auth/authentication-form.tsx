'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSearchParams } from 'next/navigation';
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
  Globe,
  CreditCard,
} from 'lucide-react';
import { useAuthStore } from '@/contexts/auth-store';
import { claimReferral } from '@/lib/referrals';
import { useReferralCapture } from '@/hooks/useReferralCapture';
import GoogleOAuthButton from './google-oauth-button';
import FacebookOAuthButton from './facebook-oauth-button';
import MfaChallengeStep from './mfa-challenge-step';
import TurnstileWidget from '@/components/security/TurnstileWidget';
import { Logo } from '@/components/brand';
import { FAMILY_PRICING } from '@byebut/pricing';

type AuthMode = 'login' | 'register' | 'forgot';
type UserType =
  | 'family'
  | 'school'
  | 'enterprise'
  | 'eco-timing'
  | 'healthcare'
  | 'government'
  | 'retail'
  | 'office';

// Opciones de perfil de uso alineadas con las rutas de /onboarding/*
const USER_TYPE_OPTIONS: { type: UserType; icon: any; label: string; desc: string }[] = [
  { type: 'family', icon: Users, label: 'Familia', desc: 'Día a día y dispositivos del hogar' },
  { type: 'school', icon: GraduationCap, label: 'Escuela', desc: 'Aulas, dispositivos y foco' },
  { type: 'enterprise', icon: Building2, label: 'Empresa', desc: 'Equipos y organizaciones' },
  { type: 'eco-timing', icon: Tv, label: 'Eco Timing', desc: 'Ahorro energético en pantallas' },
  { type: 'healthcare', icon: ShieldCheck, label: 'Salud', desc: 'Clínicas y centros médicos' },
  { type: 'government', icon: Globe, label: 'Gobierno', desc: 'Organismos públicos y municipios' },
  { type: 'retail', icon: CreditCard, label: 'Retail', desc: 'Comercios y puntos de venta' },
  { type: 'office', icon: Building2, label: 'Oficina', desc: 'Espacios híbridos y coworks' },
];

// Planes que muestran badge y disparan checkout post-registro (mismo mapa que
// tenía /signup — ?plan= viene de /pricing y landings B2B).
const PLAN_INFO: Record<string, { name: string; price: string; badge: string }> = {
  'trial-7': { name: 'Registro gratuito', price: 'Gratis', badge: 'Base' },
  'family-basic': {
    name: 'Plan Familiar Básico',
    price: `$${FAMILY_PRICING.basic.monthlyUSD}/mes`,
    badge: 'Familiar',
  },
  'family-premium': {
    name: 'Plan Familiar Premium',
    price: `$${FAMILY_PRICING.premium.monthlyUSD}/mes`,
    badge: 'Popular',
  },
};
const PAYABLE_PLANS = new Set(['family-basic', 'family-premium']);

// Selector de país — mismas opciones que tenía /signup (ISO-3166, prioridad
// LatAm/US/EU primero). El backend guarda el código en user_metadata.country.
const COUNTRY_CODES =
  `AF AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW`.split(
    ' '
  );
const COUNTRY_NAMES = new Intl.DisplayNames(['es'], { type: 'region' });
const PRIORITY_COUNTRIES = ['UY', 'AR', 'BR', 'CL', 'PY', 'BO', 'MX', 'US', 'ES'];

function countryLabel(code: string) {
  const name = COUNTRY_NAMES.of(code) || code;
  const flag = String.fromCodePoint(
    ...code.split('').map((letter) => 127397 + letter.charCodeAt(0))
  );
  return `${flag} ${name}`;
}

const COUNTRY_OPTIONS = [
  ...PRIORITY_COUNTRIES,
  ...COUNTRY_CODES.filter((code) => !PRIORITY_COUNTRIES.includes(code)).sort((a, b) =>
    (COUNTRY_NAMES.of(a) || a).localeCompare(COUNTRY_NAMES.of(b) || b, 'es')
  ),
];

import {
  loginSchema,
  registerSchema,
  forgotSchema,
  getPasswordStrength,
  type LoginFormData,
  type RegisterFormData,
  type ForgotFormData,
} from './auth-shared';

interface AuthenticationFormProps {
  /**
   * Prefijo de los IDs de inputs. /signup lo usa ('signup-fullname', etc.)
   * por compatibilidad con los specs e2e que los referencian.
   */
  idPrefix?: string;
  /**
   * Modo inicial cuando la URL no trae ?mode=. /auth arranca en login;
   * /signup arranca en register.
   */
  initialMode?: AuthMode;
  /**
   * Fuerza el tema lime (landing pública) en lugar de vermilion.
   * /signup usa esto para mantener consistencia con la landing principal.
   */
  forcePublicTheme?: boolean;
}

export function AuthenticationForm({
  idPrefix = 'auth-form',
  initialMode = 'login',
  forcePublicTheme = false,
}: AuthenticationFormProps = {}) {
  const searchParams = useSearchParams();

  // ?mode=register|login|forgot gana sobre initialMode (links viejos y CTAs).
  const modeParam = searchParams?.get('mode');
  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    modeParam === 'register' || modeParam === 'login' || modeParam === 'forgot'
      ? modeParam
      : initialMode
  );

  // ?type=<user_type> llega de landings B2B (/signup?type=enterprise) y del
  // redirect legacy /auth/register. Se valida contra las opciones reales.
  const typeParam = searchParams?.get('type');
  const [userType, setUserType] = useState<UserType>(() =>
    typeParam && USER_TYPE_OPTIONS.some((o) => o.type === typeParam)
      ? (typeParam as UserType)
      : 'family'
  );

  // ?plan= llega de /pricing y landings de producto. Plan desconocido cae al
  // default 'trial-7' (mismo comportamiento que tenía /signup).
  const planParam = searchParams?.get('plan');
  const plan = planParam && PLAN_INFO[planParam] ? planParam : 'trial-7';
  const selectedPlan = PLAN_INFO[plan] || PLAN_INFO['trial-7'];

  const [country, setCountry] = useState('UY');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');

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
  const strength = getPasswordStrength(regPassword);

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
      const result = await login(data.email, data.password, turnstileToken);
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

    if (!agreeToTerms) {
      setActionError(
        'Debés aceptar los términos y la política de privacidad para crear tu cuenta.'
      );
      return;
    }

    try {
      // country viaja a user_metadata.country (ISO-2, lo exige el backend).
      // plan no lo consume el backend — se usa solo para el redirect a
      // checkout post-registro (mismo comportamiento que tenía /signup).
      await register(data.email, data.password, data.fullName, userType, {
        country,
        plan,
        cfTurnstileToken: turnstileToken,
      });

      // Esperar el claim antes de navegar evita abortar el request al salir de la página.
      if (!(await applyReferral())) return;

      // Solo los planes pagos explícitos van a checkout — el resto
      // entra directo al onboarding de la vertical elegida.
      const payablePlan = PAYABLE_PLANS.has(plan) ? plan : null;
      const targetUrl = payablePlan
        ? `/dashboard/billing?newUser=true&autoCheckout=true&plan=${payablePlan}`
        : `/onboarding/${userType}?newUser=true`;

      setTimeout(() => {
        window.location.href = nextPath || targetUrl;
      }, 150);
    } catch {}
  };

  const onForgotSubmit = async (data: ForgotFormData) => {
    clearActionState();
    try {
      await resetPassword(data.email);
    } catch {}
  };

  const accentColor = forcePublicTheme ? 'lime' : 'vermilion';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between p-4 relative overflow-hidden font-sans select-none">
      {/* Background ambient glowing spheres */}
      <div
        className={`absolute -top-32 -right-32 w-80 h-80 ${forcePublicTheme ? 'bg-lime-500/20' : 'bg-[#E8451E]-500/20'} rounded-full blur-3xl pointer-events-none`}
      />
      <div
        className={`absolute -bottom-32 -left-32 w-80 h-80 ${forcePublicTheme ? 'bg-lime-400/10' : 'bg-[#E8451E]-400/10'} rounded-full blur-3xl pointer-events-none delay-1000`}
      />
      <div
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl h-80 ${forcePublicTheme ? 'bg-lime-600/10' : 'bg-[#E8451E]-600/10'} rounded-full blur-3xl pointer-events-none`}
      />

      {/* Top Navbar */}
      <header className="relative z-10 max-w-4xl mx-auto w-full py-4 flex items-center justify-between">
        <Link href="/" className="group flex items-center gap-2">
          <Logo variant="full" size={32} theme="dark" />
        </Link>
        <Link
          href="/"
          className={`text-xs text-zinc-400 ${forcePublicTheme ? 'hover:text-lime-400' : 'hover:text-[#E8451E]-400'} transition-colors font-medium`}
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
              <div
                className={`absolute -top-4 -right-4 w-24 h-24 ${forcePublicTheme ? 'bg-lime-500/20' : 'bg-[#E8451E]-500/20'} rounded-full blur-2xl pointer-events-none`}
              />
              <div className="flex items-start gap-3">
                <div
                  className={`shrink-0 w-9 h-9 rounded-lg ${forcePublicTheme ? 'bg-lime-500' : 'bg-[#E8451E]-500'} flex items-center justify-center`}
                >
                  <ShieldCheck className="w-4.5 h-4.5 text-zinc-950" />
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className={`${forcePublicTheme ? 'text-lime-400' : 'text-[#E8451E]-400'} text-xs font-semibold mb-0.5`}
                  >
                    Referidos temporalmente pausados
                  </p>
                  <p className="text-zinc-100 text-sm font-bold leading-tight">
                    El código{' '}
                    <span
                      className={`font-mono ${forcePublicTheme ? 'text-lime-300 bg-lime-500/10' : 'text-[#E8451E]-300 bg-[#E8451E]-500/10'} px-1.5 py-0.5 rounded-md`}
                    >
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
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${forcePublicTheme ? 'bg-lime-500/10 border-lime-500/30 text-lime-400' : 'bg-[#E8451E]-500/10 border-[#E8451E]-500/30 text-[#E8451E]-400'} text-xs font-semibold mb-3`}
            >
              <Sparkles
                className={`w-3.5 h-3.5 ${forcePublicTheme ? 'text-lime-300' : 'text-[#E8451E]-300'}`}
              />
              {authMode === 'login'
                ? 'Bienvenido de nuevo'
                : authMode === 'register'
                  ? 'Crea tu cuenta'
                  : 'Recuperar cuenta'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-zinc-100 tracking-tight">
              {authMode === 'login'
                ? 'Iniciar Sesión'
                : authMode === 'register'
                  ? 'Crear Cuenta'
                  : 'Recuperar Contraseña'}
            </h1>
            <p className="text-zinc-400 text-xs sm:text-sm mt-1">
              {authMode === 'login'
                ? 'Ingresa tus credenciales para acceder a tu ecosistema'
                : authMode === 'register'
                  ? 'Creá tu cuenta en menos de un minuto'
                  : 'Te enviaremos un enlace seguro para restablecer tu contraseña'}
            </p>
          </div>

          {/* User Type Selector (Solo en Registro) */}
          {authMode === 'register' && (
            <div className="mb-6">
              <span className="block text-xs font-semibold text-zinc-300 mb-2">Perfil de uso:</span>
              <div className="grid grid-cols-2 gap-2">
                {USER_TYPE_OPTIONS.map(({ type, icon: Icon, label, desc }) => {
                  const isSelected = userType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setUserType(type)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? forcePublicTheme
                            ? 'bg-lime-500/15 border-lime-500/60 text-lime-300'
                            : 'bg-[#E8451E]-500/15 border-[#E8451E]-500/60 text-[#E8451E]-300'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <Icon
                          className={`w-4 h-4 ${isSelected ? (forcePublicTheme ? 'text-lime-400' : 'text-[#E8451E]-400') : 'text-zinc-500'}`}
                        />
                        {isSelected && (
                          <Check
                            className={`w-3.5 h-3.5 ${forcePublicTheme ? 'text-lime-400' : 'text-[#E8451E]-400'}`}
                          />
                        )}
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

          {/* Plan Info Badge (solo en Registro — llega de ?plan= en /pricing) */}
          {authMode === 'register' && (
            <div
              className={`mb-5 p-3 rounded-2xl bg-zinc-950/60 border ${forcePublicTheme ? 'border-lime-500/25' : 'border-[#E8451E]-500/25'} flex items-center justify-between`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-8 h-8 rounded-xl ${forcePublicTheme ? 'bg-lime-500/15 border-lime-400/35 text-lime-300' : 'bg-[#E8451E]-500/15 border-[#E8451E]-400/35 text-[#E8451E]-300'} flex items-center justify-center`}
                >
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">{selectedPlan.name}</p>
                  <p className="text-[11px] text-zinc-400">
                    Sin compromiso • Cancela cuando quieras
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-bold ${forcePublicTheme ? 'text-lime-300 bg-lime-500/10 border-lime-400/25' : 'text-[#E8451E]-300 bg-[#E8451E]-500/10 border-[#E8451E]-400/25'} font-mono px-2.5 py-1 rounded-lg`}
              >
                {selectedPlan.price}
              </span>
            </div>
          )}

          {/* País / Región (solo en Registro) */}
          {authMode === 'register' && (
            <div className="mb-5">
              <label
                htmlFor={`${idPrefix}-country`}
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                País / Región
              </label>
              <div className="relative">
                <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <select
                  id={`${idPrefix}-country`}
                  name="country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className={`w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 ${forcePublicTheme ? 'focus:border-lime-500 focus:ring-lime-500/20' : 'focus:border-[#E8451E]-500 focus:ring-lime-500/20'} rounded-lg text-sm text-zinc-100 outline-none transition-all appearance-none cursor-pointer`}
                  disabled={actionLoading}
                >
                  {COUNTRY_OPTIONS.map((code) => (
                    <option key={code} value={code} className="bg-zinc-950 text-white">
                      {countryLabel(code)}
                    </option>
                  ))}
                </select>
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

          {/* Cloudflare Turnstile (login & register — anti-bots) */}
          {authMode !== 'forgot' && (
            <TurnstileWidget onVerify={setTurnstileToken} className="mb-4 flex justify-center" />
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
                className="text-[#E8451E]-300 underline underline-offset-2"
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
            <div className="mb-4 p-3 rounded-xl bg-[#E8451E]-950/40 border border-[#E8451E]-500/40 flex items-center gap-2.5 text-[#E8451E]-200 text-xs animate-in fade-in">
              <Check className="w-4 h-4 text-[#E8451E]-400 shrink-0" />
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
                  htmlFor={`${idPrefix}-login-email`}
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id={`${idPrefix}-login-email`}
                    type="email"
                    placeholder="tu@email.com"
                    aria-label="Email"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-[#E8451E]-500 focus:ring-2 focus:ring-lime-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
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
                    htmlFor={`${idPrefix}-login-password`}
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
                    className="text-[11px] text-[#E8451E]-400 hover:underline cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id={`${idPrefix}-login-password`}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    aria-label="Contraseña"
                    className="w-full pl-10 pr-10 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-[#E8451E]-500 focus:ring-2 focus:ring-lime-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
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
                className="w-full mt-2 py-3 bg-[#E8451E]-500 hover:bg-[#E8451E]-400 text-zinc-950 text-sm font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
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
                  htmlFor={`${idPrefix}-fullname`}
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Nombre Completo
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id={`${idPrefix}-fullname`}
                    type="text"
                    placeholder="Ej. Juan Pérez"
                    autoComplete="name"
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-[#E8451E]-500 focus:ring-2 focus:ring-lime-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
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
                  htmlFor={`${idPrefix}-email`}
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id={`${idPrefix}-email`}
                    type="email"
                    placeholder="tu@email.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-[#E8451E]-500 focus:ring-2 focus:ring-lime-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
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
                  htmlFor={`${idPrefix}-password`}
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id={`${idPrefix}-password`}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Mínimo 8 caracteres"
                    autoComplete="new-password"
                    className="w-full pl-10 pr-10 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-[#E8451E]-500 focus:ring-2 focus:ring-lime-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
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

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  id="agreeToTerms"
                  type="checkbox"
                  checked={agreeToTerms}
                  onChange={(e) => setAgreeToTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-zinc-700 bg-zinc-900 accent-lime-500 cursor-pointer"
                />
                <span className="text-[11px] leading-relaxed text-zinc-400">
                  Acepto los{' '}
                  <Link href="/terms" className="text-[#E8451E]-400 hover:underline">
                    Términos de Servicio
                  </Link>{' '}
                  y la{' '}
                  <Link href="/privacy" className="text-[#E8451E]-400 hover:underline">
                    Política de Privacidad
                  </Link>
                  .
                </span>
              </label>

              <button
                type="submit"
                disabled={actionLoading}
                className="w-full mt-2 py-3 bg-[#E8451E]-500 hover:bg-[#E8451E]-400 text-zinc-950 text-sm font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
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
                  htmlFor={`${idPrefix}-forgot-email`}
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id={`${idPrefix}-forgot-email`}
                    type="email"
                    placeholder="tu@email.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-[#E8451E]-500 focus:ring-2 focus:ring-lime-500/20 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-all"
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
                className="w-full mt-2 py-3 bg-[#E8451E]-500 hover:bg-[#E8451E]-400 text-zinc-950 text-sm font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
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
                className="text-[#E8451E]-400 font-bold hover:underline cursor-pointer"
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
                className="text-[#E8451E]-400 font-bold hover:underline cursor-pointer"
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
                className="text-[#E8451E]-400 font-bold hover:underline cursor-pointer"
              >
                ← Volver al inicio de sesión
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-zinc-500">
          <Link href="/privacy" className="hover:text-zinc-300 hover:underline">
            Política de Privacidad
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/terms" className="hover:text-zinc-300 hover:underline">
            Términos del servicio
          </Link>
        </div>
      </main>

      {/* Footer minimal */}
      <footer className="relative z-10 max-w-4xl mx-auto w-full py-4 text-center text-xs text-zinc-600">
        © {new Date().getFullYear()} ByeBut. Todos los derechos reservados.
      </footer>
    </div>
  );
}

export default AuthenticationForm;

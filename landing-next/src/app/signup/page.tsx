'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Mail,
  Lock,
  Globe,
  ArrowRight,
  Eye,
  EyeOff,
  User,
  Sparkles,
  ShieldCheck,
  Check,
  AlertCircle,
  HelpCircle,
  Loader2,
  Users,
  GraduationCap,
  Building2,
  Tv,
} from 'lucide-react';
import { useAuthStore } from '@/contexts/auth-store';
import MfaChallengeStep from '@/components/auth/mfa-challenge-step';
import { useRustAuth } from '@/hooks/useRustAuth';
import { LoadingState, SuccessState, ErrorState } from '@/components/ui/LoadingStates';
import { Logo } from '@/components/brand';
import { COLORS } from '@/lib/design-system-v2';
import { FAMILY_PRICING } from '@byebut/pricing';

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

const USERTYPE_OPTIONS = [
  { type: 'family', icon: Users, label: 'Familia', desc: 'Hogar & TV' },
  { type: 'school', icon: GraduationCap, label: 'Escuela', desc: 'Aulas & Foco' },
  { type: 'enterprise', icon: Building2, label: 'Empresa', desc: 'Productividad' },
  { type: 'casino', icon: Tv, label: 'Eco Timing', desc: 'Eco-Dimming' },
] as const;

function SignupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const plan = searchParams.get('plan') || 'trial-7';
  const initialMode = searchParams.get('mode') === 'login' ? 'login' : 'register';

  // ?next=<ruta interna> post-login/registro (misma validación anti-open-redirect
  // que /auth y /login legacy: solo paths '/' que no empiecen con '//').
  const nextParam = searchParams.get('next');
  const nextPath =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;

  // ?type=<user_type> llega desde /register legacy (redirect). Se valida con el
  // mismo patrón que el backend y se propaga a user_metadata.user_type — antes
  // el tipo elegido se perdía silenciosamente (siempre 'family').
  const typeParam = searchParams.get('type');
  const userType = typeParam && /^[a-z][a-z0-9_-]{0,31}$/i.test(typeParam) ? typeParam : 'family';

  const [authMode, setAuthMode] = useState<'register' | 'login' | 'forgot'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  // Tipo de cuenta elegible en el form (default 'family' o ?type= del redirect legacy)
  const [selectedUserType, setSelectedUserType] = useState<string>(userType);

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    country: 'UY',
    agreeToTerms: false,
  });

  const [passwordValidation, setPasswordValidation] = useState<{
    isValid: boolean;
    strength: number;
    security_level?: string;
    errors: string[];
    suggestions: string[];
  } | null>(null);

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
  const {
    validatePassword,
    validateEmail,
    isLoading: rustLoading,
    error: rustError,
  } = useRustAuth();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  // Password strength calculation
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: '', color: 'bg-zinc-700' };
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 1) return { score: 25, label: 'Débil', color: 'bg-rose-500' };
    if (score === 2) return { score: 50, label: 'Media', color: 'bg-emerald-500' };
    if (score === 3) return { score: 75, label: 'Buena', color: 'bg-emerald-400' };
    return { score: 100, label: 'Excelente', color: 'bg-emerald-600' };
  };

  const strength = getPasswordStrength(formData.password);

  // Validación de contraseña en tiempo real con Rust Sidecar
  useEffect(() => {
    if (formData.password.length > 0) {
      validatePassword(formData.password)
        .then((validation) => {
          setPasswordValidation(validation);
        })
        .catch(() => {
          // Fallback a validación client-side
          setPasswordValidation({
            isValid: strength.score >= 75,
            strength: strength.score,
            errors: strength.score < 75 ? ['Password needs improvement'] : [],
            suggestions: [],
          });
        });
    } else {
      setPasswordValidation(null);
    }
  }, [formData.password, validatePassword]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearActionState();

    try {
      if (authMode === 'forgot') {
        if (!formData.email) throw new Error('Ingresa tu email para recibir el enlace');
        await resetPassword(formData.email);
        return;
      }

      if (authMode === 'login') {
        if (!formData.email || !formData.password) {
          throw new Error('Por favor completa tu email y contraseña');
        }
        const result = await login(formData.email, formData.password);
        // MFA: el store cargó mfaChallenge — se muestra el paso de código.
        if (result === 'mfa_required') return;
        setTimeout(() => {
          window.location.href = nextPath || '/dashboard';
        }, 150);
        return;
      }

      // Mode: Register
      if (!formData.email || !formData.password || !formData.fullName) {
        throw new Error('Por favor completa todos los campos requeridos');
      }

      if (!formData.agreeToTerms) {
        throw new Error('Debes aceptar los términos y condiciones');
      }

      await register(formData.email, formData.password, formData.fullName, selectedUserType, {
        country: formData.country,
        plan,
      });

      // Si el plan seleccionado es pago, redirigir a /dashboard/billing para activar pasarela.
      // Se pasa ?plan= para que el checkout cobre el plan correcto (basic o premium).
      const payablePlan = plan === 'family-basic' || plan === 'family-premium' ? plan : null;
      const targetUrl = payablePlan
        ? `/dashboard/billing?newUser=true&autoCheckout=true&plan=${payablePlan}`
        : plan && plan !== 'free'
          ? '/dashboard/billing?newUser=true&autoCheckout=true'
          : '/dashboard?newUser=true';

      setTimeout(() => {
        window.location.href = nextPath || targetUrl;
      }, 150);
    } catch {
      // Error manejado en auth-store
    }
  };

  const planInfo: Record<string, { name: string; price: string; badge: string }> = {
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

  const selectedPlan = planInfo[plan] || planInfo['trial-7'];

  return (
    <div className="min-h-screen bg-[#050811] text-zinc-100 flex flex-col justify-between relative overflow-hidden font-sans">
      <div
        className="absolute -top-40 -right-40 w-96 h-96 rounded-full blur-3xl pointer-events-none"
        style={{ backgroundColor: COLORS.primary, opacity: 0.16 }}
      />
      <div
        className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full blur-3xl pointer-events-none"
        style={{ backgroundColor: COLORS.accent, opacity: 0.16 }}
      />
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-4xl h-96 rounded-full blur-3xl pointer-events-none"
        style={{ backgroundColor: COLORS.primary, opacity: 0.08 }}
      />

      {/* Header bar */}
      <header className="relative z-10 max-w-6xl mx-auto w-full px-6 py-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 group">
          <Logo variant="full" size={32} theme="dark" />
        </Link>
        <Link
          href="/"
          className="text-xs sm:text-sm text-zinc-400 hover:text-emerald-300 transition-colors flex items-center gap-1 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
        >
          ← Volver a la landing
        </Link>
      </header>

      {/* Main card stage */}
      <main className="relative z-10 max-w-lg mx-auto w-full px-4 py-6">
        <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6 sm:p-8 relative">
          {/* Top Badge */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-emerald-300 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              {authMode === 'register'
                ? 'Acceso a tu cuenta'
                : authMode === 'login'
                  ? 'Bienvenido de nuevo'
                  : 'Recuperar Cuenta'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {authMode === 'register'
                ? 'Crea tu Cuenta ByeBut'
                : authMode === 'login'
                  ? 'Iniciar Sesión'
                  : 'Recuperar Contraseña'}
            </h1>
            <p className="text-zinc-400 text-xs sm:text-sm mt-1">
              {authMode === 'register'
                ? 'Comienza a transformar la relación digital de tu entorno'
                : authMode === 'login'
                  ? 'Ingresa tus credenciales para acceder a tu dashboard'
                  : 'Ingresa tu email y te enviaremos un enlace seguro'}
            </p>
          </div>

          {/* Plan Info Badge (solo en Registro) */}
          {authMode === 'register' && (
            <div className="p-3 rounded-2xl bg-[#090D1A] border border-emerald-500/25 flex items-center justify-between mb-6">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 font-bold text-xs">
                  ✓
                </div>
                <div>
                  <p className="text-xs font-bold text-white">{selectedPlan.name}</p>
                  <p className="text-[11px] text-zinc-400">
                    Sin compromiso • Cancela cuando quieras
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-300 font-mono px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-400/25">
                {selectedPlan.price}
              </span>
            </div>
          )}

          {/* Error Message Alert */}
          {actionError && (
            <div className="mb-4 p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/40 flex items-center gap-2.5 text-rose-200 text-xs animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Success Message Alert */}
          {actionSuccess && (
            <div className="mb-4 p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 flex items-center gap-2.5 text-emerald-200 text-xs animate-in fade-in">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {authMode === 'forgot'
                  ? 'Enlace de recuperación enviado. Revisa tu casilla de correo.'
                  : 'Operación completada con éxito.'}
              </span>
            </div>
          )}

          {/* Form (o paso MFA si el backend pidió segundo factor) */}
          {authMode === 'login' && mfaChallenge ? (
            <MfaChallengeStep
              onSuccess={() => {
                setTimeout(() => {
                  window.location.href = '/dashboard';
                }, 150);
              }}
            />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Nombre Completo (Solo Registro) */}
              {authMode === 'register' && (
                <div>
                  <label
                    htmlFor="signup-fullname"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Nombre Completo
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <input
                      id="signup-fullname"
                      type="text"
                      name="fullName"
                      autoComplete="name"
                      required
                      value={formData.fullName}
                      onChange={handleChange}
                      placeholder="Ej. Juan Pérez"
                      className="w-full pl-10 pr-4 py-2.5 bg-[#090D1A] border border-white/10 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25 rounded-xl text-sm text-white placeholder:text-zinc-500 outline-none transition-all"
                      disabled={actionLoading}
                    />
                  </div>
                </div>
              )}

              {/* Email */}
              <div>
                <label
                  htmlFor="signup-email"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Correo Electrónico
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id="signup-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="tu@email.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-[#090D1A] border border-white/10 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25 rounded-xl text-sm text-white placeholder:text-zinc-500 outline-none transition-all"
                    disabled={actionLoading}
                  />
                </div>
              </div>

              {/* Password (Login y Registro) */}
              {authMode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="signup-password"
                      className="block text-xs font-semibold text-zinc-300"
                    >
                      Contraseña
                    </label>
                    {authMode === 'login' && (
                      <button
                        type="button"
                        onClick={() => setAuthMode('forgot')}
                        className="text-[11px] text-emerald-300 hover:text-emerald-300 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
                      >
                        ¿Olvidaste tu contraseña?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                      required
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full pl-10 pr-10 py-2.5 bg-[#090D1A] border border-white/10 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25 rounded-xl text-sm text-white placeholder:text-zinc-500 outline-none transition-all"
                      disabled={actionLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Password Strength Meter (Solo en Registro) */}
                  {authMode === 'register' && formData.password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span className="flex items-center gap-1">
                          {rustLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                          Seguridad:
                        </span>
                        <span className="font-bold text-zinc-200">
                          {passwordValidation?.security_level || strength.label}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${passwordValidation?.strength ? (passwordValidation.strength >= 75 ? 'bg-emerald-500' : passwordValidation.strength >= 50 ? 'bg-emerald-500' : 'bg-rose-500') : strength.color} transition-all duration-300`}
                          style={{ width: `${passwordValidation?.strength || strength.score}%` }}
                        />
                      </div>
                      {passwordValidation?.suggestions &&
                        passwordValidation.suggestions.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {passwordValidation.suggestions.map((suggestion, idx) => (
                              <div
                                key={idx}
                                className="text-[10px] text-emerald-300 flex items-center gap-1"
                              >
                                <span className="w-1 h-1 bg-emerald-400 rounded-full" />
                                {suggestion}
                              </div>
                            ))}
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )}

              {/* Tipo de cuenta (Solo en Registro) */}
              {authMode === 'register' && (
                <div>
                  <span className="block text-xs font-semibold text-zinc-300 mb-2">
                    Perfil de uso:
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {USERTYPE_OPTIONS.map(({ type, icon: Icon, label, desc }) => {
                      const isSelected = selectedUserType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setSelectedUserType(type)}
                          className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? 'bg-zinc-900 from-[#059669] to-[#10B981] border-[#10B981] text-white shadow-lg shadow-emerald-950/50'
                              : 'bg-[#09090b] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                          }`}
                          disabled={actionLoading}
                        >
                          <div className="flex items-center justify-between w-full mb-1">
                            <Icon
                              className={`w-4 h-4 ${isSelected ? 'text-[#2DD4BF]' : 'text-zinc-500'}`}
                            />
                            {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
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

              {/* País (Solo en Registro) */}
              {authMode === 'register' && (
                <div>
                  <label
                    htmlFor="signup-country"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    País / Región
                  </label>
                  <div className="relative">
                    <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <select
                      id="signup-country"
                      name="country"
                      value={formData.country}
                      onChange={handleChange}
                      className="w-full pl-10 pr-4 py-2.5 bg-[#090D1A] border border-white/10 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25 rounded-xl text-sm text-white outline-none transition-all appearance-none cursor-pointer"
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

              {/* Términos y Condiciones */}
              {authMode === 'register' && (
                <div className="flex items-start gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    name="agreeToTerms"
                    id="agreeToTerms"
                    checked={formData.agreeToTerms}
                    onChange={handleChange}
                    className="mt-0.5 rounded border-white/20 bg-zinc-900 text-emerald-500 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    disabled={actionLoading}
                  />
                  <label htmlFor="agreeToTerms" className="text-xs text-zinc-400 leading-tight">
                    Acepto los{' '}
                    <Link
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 hover:text-emerald-300 hover:underline"
                    >
                      términos de servicio
                    </Link>{' '}
                    y la{' '}
                    <Link
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 hover:text-emerald-300 hover:underline"
                    >
                      política de privacidad (COPPA/GDPR)
                    </Link>
                    . Por defecto tus datos quedan en tu dispositivo; solo se comparte lo que vos
                    elijas.
                  </label>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={actionLoading || rustLoading}
                className="w-full mt-2 py-3 bg-emerald-500 hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 text-zinc-950 text-sm font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {actionLoading || rustLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Procesando...</span>
                  </>
                ) : authMode === 'register' ? (
                  <>
                    <span>Crear Cuenta Gratis</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : authMode === 'login' ? (
                  <>
                    <span>Ingresar al Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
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

          {/* Toggle between Register / Login */}
          <div className="mt-6 pt-5 border-t border-zinc-800/80 text-center text-xs text-zinc-400">
            {authMode === 'register' ? (
              <p>
                ¿Ya tienes una cuenta?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    clearActionState();
                  }}
                  className="text-emerald-300 hover:text-emerald-300 font-bold hover:underline ml-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
                >
                  Inicia sesión aquí →
                </button>
              </p>
            ) : authMode === 'login' ? (
              <p>
                ¿Aún no tienes cuenta?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    clearActionState();
                  }}
                  className="text-emerald-300 hover:text-emerald-300 font-bold hover:underline ml-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
                >
                  Crea tu cuenta gratis →
                </button>
              </p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  clearActionState();
                }}
                className="text-emerald-300 hover:text-emerald-300 font-bold hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
              >
                ← Volver al inicio de sesión
              </button>
            )}
          </div>
        </div>

        {/* Bottom Trust Indicators matching landing */}
        <div className="mt-6 flex items-center justify-center gap-4 text-[11px] text-zinc-500">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Encriptación TLS 256-bit
          </span>
          <span>•</span>
          <span>Certificado COPPA / GDPR</span>
          <span>•</span>
          <span>Sin spam garantizado</span>
        </div>
      </main>

      {/* Footer minimal */}
      <footer className="relative z-10 max-w-6xl mx-auto w-full px-6 py-4 text-center text-xs text-zinc-600">
        © {new Date().getFullYear()} ByeBut. Todos los derechos reservados.
      </footer>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050811] flex items-center justify-center text-zinc-400">
          <div className="w-8 h-8 border-2 border-emerald-500/40 border-t-emerald-400 rounded-full animate-spin" />
        </div>
      }
    >
      <SignupContent />
    </Suspense>
  );
}

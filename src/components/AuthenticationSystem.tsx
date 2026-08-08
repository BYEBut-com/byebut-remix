import { useState } from 'react';
import { 
  Mail, Lock, User, Eye, EyeOff, ArrowRight, CheckCircle, 
  ShieldCheck, Zap, Building2, Sparkles, AlertCircle, 
  ArrowLeft, RefreshCw, Globe, Smartphone 
} from 'lucide-react';
import { authApi } from '../lib/api';

type AuthMode = 'login' | 'register' | 'forgot-password' | 'reset-password' | 'mfa';
type UserType = 'family' | 'enterprise' | 'government' | 'hospital';

interface AuthSystemProps {
  onAuthSuccess: (user: any) => void;
  currentLang: 'es' | 'en' | 'pt';
}

export default function AuthenticationSystem({ onAuthSuccess, currentLang }: AuthSystemProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [userType, setUserType] = useState<UserType>('family');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form state
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    companyName: '',
    taxId: '',
    phone: '',
    mfaCode: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const t = {
    es: {
      login: 'Iniciar Sesión',
      register: 'Registrarse',
      forgot: '¿Olvidaste tu contraseña?',
      email: 'Correo electrónico',
      password: 'Contraseña',
      fullName: 'Nombre completo',
      companyName: 'Nombre de la empresa',
      taxId: 'CUIT/CNPJ/RFC/RUT',
      phone: 'Teléfono',
      mfaCode: 'Código de verificación',
      newPassword: 'Nueva contraseña',
      confirmPassword: 'Confirmar contraseña',
      submit: 'Continuar',
      back: 'Volver',
      family: 'Familia',
      enterprise: 'Empresa',
      government: 'Gobierno',
      hospital: 'Hospital',
      sso: 'Iniciar con SSO',
      benefits: ['Prueba gratis 14 días', 'Cancela cuando quieras', 'Soporte 24/7', 'Datos seguros']
    },
    en: {
      login: 'Sign In',
      register: 'Sign Up',
      forgot: 'Forgot password?',
      email: 'Email address',
      password: 'Password',
      fullName: 'Full name',
      companyName: 'Company name',
      taxId: 'Tax ID (EIN/CNPJ)',
      phone: 'Phone number',
      mfaCode: 'Verification code',
      newPassword: 'New password',
      confirmPassword: 'Confirm password',
      submit: 'Continue',
      back: 'Back',
      family: 'Family',
      enterprise: 'Enterprise',
      government: 'Government',
      hospital: 'Hospital',
      sso: 'Sign in with SSO',
      benefits: ['14-day free trial', 'Cancel anytime', '24/7 support', 'Secure data']
    },
    pt: {
      login: 'Entrar',
      register: 'Cadastrar',
      forgot: 'Esqueceu a senha?',
      email: 'E-mail',
      password: 'Senha',
      fullName: 'Nome completo',
      companyName: 'Nome da empresa',
      taxId: 'CNPJ/CPF',
      phone: 'Telefone',
      mfaCode: 'Código de verificação',
      newPassword: 'Nova senha',
      confirmPassword: 'Confirmar senha',
      submit: 'Continuar',
      back: 'Voltar',
      family: 'Família',
      enterprise: 'Empresa',
      government: 'Governo',
      hospital: 'Hospital',
      sso: 'Entrar com SSO',
      benefits: ['Teste grátis 14 dias', 'Cancele quando quiser', 'Suporte 24/7', 'Dados seguros']
    }
  }[currentLang];

  const validateForm = () => {
    const errors: Record<string, string> = {};

    // Email validation
    if (!formData.email) {
      errors.email = currentLang === 'es' ? 'Correo electrónico es requerido' : 
                    currentLang === 'en' ? 'Email address is required' : 
                    'E-mail é obrigatório';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errors.email = currentLang === 'es' ? 'Correo electrónico inválido' : 
                    currentLang === 'en' ? 'Invalid email address' : 
                    'E-mail inválido';
    }

    // Password validation
    if (!formData.password && authMode !== 'forgot-password') {
      errors.password = currentLang === 'es' ? 'Contraseña es requerida' : 
                       currentLang === 'en' ? 'Password is required' : 
                       'Senha é obrigatória';
    } else if (formData.password && formData.password.length < 8 && authMode !== 'forgot-password') {
      errors.password = currentLang === 'es' ? 'Contraseña debe tener al menos 8 caracteres' : 
                       currentLang === 'en' ? 'Password must be at least 8 characters' : 
                       'Senha deve ter pelo menos 8 caracteres';
    }

    // Full name validation for register
    if (authMode === 'register' && userType === 'family' && !formData.fullName) {
      errors.fullName = currentLang === 'es' ? 'Nombre completo es requerido' : 
                        currentLang === 'en' ? 'Full name is required' : 
                        'Nome completo é obrigatório';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }
    
    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      if (authMode === 'login') {
        const { data, error: err } = await authApi.login(formData.email, formData.password);
        if (err) {
          // err is string | null
          setError(err || 'Error al iniciar sesión. Verifica tus credenciales.');
          return;
        }
        setSuccess('¡Autenticación exitosa!');
        // Store session token for API calls
        const sessionToken = data?.session?.access_token;
        if (sessionToken) {
          localStorage.setItem('auth_token', sessionToken);
        }
        setTimeout(() => {
          onAuthSuccess({
            id: data?.user?.id,
            email: data?.user?.email || formData.email,
            userType,
            name: data?.user?.user_metadata?.displayName || formData.fullName || formData.companyName,
          });
        }, 800);
      } else if (authMode === 'register') {
        const { data: _data, error: err } = await authApi.register(
          formData.email,
          formData.password,
          formData.fullName || formData.companyName
        );
        if (err) {
          setError(err || 'Error al crear la cuenta. Intenta nuevamente.');
          return;
        }
        setSuccess('¡Cuenta creada exitosamente! Ya puedes iniciar sesión.');
        setTimeout(() => {
          setAuthMode('login');
        }, 1500);
      } else if (authMode === 'forgot-password') {
        setError('Función de recuperación de contraseña no implementada en modo local.');
        return;
      }
    } catch (_err) {
      setError('Ocurrió un error inesperado. Intenta más tarde.');
    } finally {
      setIsLoading(false);
    }
  };

  const renderUserTypeSelector = () => (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
      {[
        { type: 'family', icon: User, label: t.family, color: 'from-emerald-500 to-teal-400' },
        { type: 'enterprise', icon: Building2, label: t.enterprise, color: 'from-blue-500 to-cyan-500' },
        { type: 'government', icon: ShieldCheck, label: t.government, color: 'from-purple-500 to-indigo-500' },
        { type: 'hospital', icon: Smartphone, label: t.hospital, color: 'from-amber-500 to-orange-500' }
      ].map(({ type, icon: Icon, label, color }) => (
        <button
          key={type}
          type="button"
          onClick={() => setUserType(type as UserType)}
          className={`p-4 rounded-xl border-2 transition-all ${
            userType === type
              ? `border-transparent bg-gradient-to-br ${color} text-white shadow-lg scale-105`
              : 'border-slate-200 bg-white hover:border-slate-300 text-slate-600'
          }`}
        >
          <Icon className="w-6 h-6 mx-auto mb-2" />
          <span className="text-xs font-bold">{label}</span>
        </button>
      ))}
    </div>
  );

  const renderBenefits = () => (
    <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-xl p-4 mb-6">
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="w-4 h-4 text-emerald-600" />
        <span className="text-xs font-bold text-emerald-800">Beneficios exclusivos:</span>
      </div>
      <ul className="space-y-2">
        {t.benefits.map((benefit, i) => (
          <li key={i} className="flex items-center gap-2 text-xs text-emerald-700">
            <CheckCircle className="w-3.5 h-3.5" />
            {benefit}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/30 to-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Main Card */}
        <div className="bg-white rounded-3xl shadow-2xl shadow-emerald-500/10 border border-emerald-100 overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-500 to-teal-400 p-6 text-white">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-lg font-black">ByeBut</h1>
                  <p className="text-xs opacity-90">Omni-Wellness LATAM</p>
                </div>
              </div>
              {authMode !== 'login' && (
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              )}
            </div>
            <h2 className="text-xl font-bold">
              {authMode === 'login' && t.login}
              {authMode === 'register' && t.register}
              {authMode === 'forgot-password' && t.forgot}
              {authMode === 'reset-password' && 'Restablecer contraseña'}
              {authMode === 'mfa' && 'Verificación de dos pasos'}
            </h2>
          </div>

          {/* Form */}
          <div className="p-6">
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}

            {success && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-emerald-700 text-xs">
                <CheckCircle className="w-4 h-4" />
                {success}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* User Type Selector for Register */}
              {authMode === 'register' && renderUserTypeSelector()}

              {/* Email */}
              <div>
                <label htmlFor="authsys-email" className="block text-xs font-bold text-slate-700 mb-1.5">{t.email}</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="authsys-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={formData.email}
                    onChange={(e) => {
                      setFormData({...formData, email: e.target.value});
                      if (validationErrors.email) {
                        setValidationErrors({...validationErrors, email: ''});
                      }
                    }}
                    className={`w-full pl-10 pr-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 ${
                      validationErrors.email ? 'border-red-500 focus:border-red-500' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                    placeholder="tu@email.com"
                    required
                  />
                </div>
                {validationErrors.email && (
                  <p className="mt-1 text-xs text-red-600">{validationErrors.email}</p>
                )}
              </div>

              {/* Password */}
              {authMode !== 'forgot-password' && (
                <div>
                  <label htmlFor="authsys-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                    {authMode === 'reset-password' ? t.newPassword : t.password}
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      id="authsys-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                      value={authMode === 'reset-password' ? formData.newPassword : formData.password}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          ...(authMode === 'reset-password' 
                            ? { newPassword: e.target.value }
                            : { password: e.target.value }
                          )
                        });
                        if (validationErrors.password) {
                          setValidationErrors({...validationErrors, password: ''});
                        }
                      }}
                      className={`w-full pl-10 pr-10 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 ${
                      validationErrors.password ? 'border-red-500 focus:border-red-500' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {validationErrors.password && (
                    <p className="mt-1 text-xs text-red-600">{validationErrors.password}</p>
                  )}
                </div>
              )}

              {/* Confirm Password for Reset */}
              {authMode === 'reset-password' && (
                <div>
                  <label htmlFor="authsys-confirm-password" className="block text-xs font-bold text-slate-700 mb-1.5">{t.confirmPassword}</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      id="authsys-confirm-password"
                      name="confirmPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({...formData, confirmPassword: e.target.value})}
                      className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      placeholder="••••••••"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Full Name for Register */}
              {authMode === 'register' && userType === 'family' && (
                <div>
                  <label htmlFor="authsys-fullname" className="block text-xs font-bold text-slate-700 mb-1.5">{t.fullName}</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      id="authsys-fullname"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      value={formData.fullName}
                      onChange={(e) => {
                        setFormData({...formData, fullName: e.target.value});
                        if (validationErrors.fullName) {
                          setValidationErrors({...validationErrors, fullName: ''});
                        }
                      }}
                      className={`w-full pl-10 pr-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 ${
                      validationErrors.fullName ? 'border-red-500 focus:border-red-500' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                      placeholder="Juan Pérez"
                      required
                    />
                  </div>
                  {validationErrors.fullName && (
                    <p className="mt-1 text-xs text-red-600">{validationErrors.fullName}</p>
                  )}
                </div>
              )}

              {/* Company Name for Enterprise */}
              {authMode === 'register' && userType === 'enterprise' && (
                <>
                  <div>
                    <label htmlFor="authsys-company" className="block text-xs font-bold text-slate-700 mb-1.5">{t.companyName}</label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        id="authsys-company"
                        name="companyName"
                        type="text"
                        value={formData.companyName}
                        onChange={(e) => setFormData({...formData, companyName: e.target.value})}
                        className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        placeholder="Nombre de tu organización"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="authsys-taxid" className="block text-xs font-bold text-slate-700 mb-1.5">{t.taxId}</label>
                    <input
                      id="authsys-taxid"
                      name="taxId"
                      type="text"
                      value={formData.taxId}
                      onChange={(e) => setFormData({...formData, taxId: e.target.value})}
                      className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                      placeholder="30-50001234-9"
                      required
                    />
                  </div>
                </>
              )}

              {/* MFA Code */}
              {authMode === 'mfa' && (
                <div>
                  <label htmlFor="authsys-mfa" className="block text-xs font-bold text-slate-700 mb-1.5">{t.mfaCode}</label>
                  <div className="relative">
                    <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      id="authsys-mfa"
                      name="mfaCode"
                      type="text"
                      value={formData.mfaCode}
                      onChange={(e) => setFormData({...formData, mfaCode: e.target.value})}
                      className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      placeholder="123456"
                      maxLength={6}
                      required
                    />
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-xl shadow-lg shadow-emerald-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Procesando...
                  </>
                ) : (
                  <>
                    {t.submit}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* SSO Button */}
            {authMode === 'login' && (
              <div className="mt-4">
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200"></div>
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-2 bg-white text-slate-500">o continuar con</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="mt-4 w-full py-3 border border-slate-200 rounded-xl text-slate-700 font-bold hover:bg-slate-50 transition-all flex items-center justify-center gap-2"
                >
                  <Zap className="w-4 h-4 text-emerald-500" />
                  {t.sso}
                </button>
              </div>
            )}

            {/* Benefits for Register */}
            {authMode === 'register' && renderBenefits()}

            {/* Mode Switch */}
            {authMode === 'login' && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => setAuthMode('forgot-password')}
                  className="text-xs text-emerald-600 hover:text-emerald-700 font-bold"
                >
                  {t.forgot}
                </button>
                <div className="mt-3 text-xs text-slate-600">
                  ¿No tienes cuenta?{' '}
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className="text-emerald-600 hover:text-emerald-700 font-bold"
                  >
                    {t.register}
                  </button>
                </div>
              </div>
            )}

            {authMode === 'register' && (
              <div className="mt-4 text-center text-xs text-slate-600">
                ¿Ya tienes cuenta?{' '}
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className="text-emerald-600 hover:text-emerald-700 font-bold"
                >
                  {t.login}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Trust Badges */}
        <div className="mt-6 flex items-center justify-center gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>GDPR Compliant</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>LGPD Compliant</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>SOC 2</span>
          </div>
        </div>
      </div>
    </div>
  );
}

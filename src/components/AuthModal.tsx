import { useState } from 'react';
import { X, Mail, Lock, User, Eye, EyeOff, Building2, Briefcase, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { authApi } from '../lib/api';
import Logo from './brand/Logo';
import ConsentModal from './ConsentModal';
import { acceptMultipleConsents, type ConsentType } from '../lib/consent';
import { signInWithGoogle } from '../lib/supabase';

type AuthMode = 'register' | 'login' | 'reset';
type AuthVariant = 'family' | 'corporate';

export interface PendingAuthData {
  name: string;
  email: string;
  password: string;
  company: string;
  role: string;
  mode: AuthMode;
  variant: AuthVariant;
  user: unknown;
  pendingConfirmation?: boolean;
}

// Consent items (must match ConsentModal)
const CONSENTS = [
  {
    id: 'privacy_policy',
    type: 'privacy_policy' as ConsentType,
    title: 'Política de Privacidad',
    description: 'Entiendo cómo ByeBut protege mis datos y los de mi familia',
    required: true,
  },
  {
    id: 'terms_of_service',
    type: 'terms_of_service' as ConsentType,
    title: 'Términos y Condiciones',
    description: 'Acepto los términos de uso del servicio ByeBut',
    required: true,
  },
  {
    id: 'parental_consent',
    type: 'parental_consent' as ConsentType,
    title: 'Consentimiento Parental',
    description: 'Confirmo que soy padre/madre/tutor legal',
    required: true,
  },
  {
    id: 'data_sharing',
    type: 'data_sharing' as ConsentType,
    title: 'Datos Anónimos',
    description: 'Permito compartir datos anónimos para mejorar el servicio',
    required: false,
  },
  {
    id: 'marketing_emails',
    type: 'marketing_emails' as ConsentType,
    title: 'Comunicaciones',
    description: 'Deseo recibir tips y novedades por email',
    required: false,
  },
];

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  variant?: AuthVariant;
  onSuccess?: (data: PendingAuthData) => void;
}

export default function AuthModal({ isOpen, onClose, variant = 'family', onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('register');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [pendingAuthData, setPendingAuthData] = useState<PendingAuthData | null>(null);
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    company: '',
    role: ''
  });
  const [showSwitchToLogin, setShowSwitchToLogin] = useState(false);
  const [emailError, setEmailError] = useState('');

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email) {
      setEmailError('');
      return true;
    }
    if (!emailRegex.test(email)) {
      setEmailError('Email inválido');
      return false;
    }
    setEmailError('');
    return true;
  };

  const handleConsentAccept = async (acceptedConsents: string[]) => {
    try {
      setIsLoading(true);
      
      // Convert consent IDs to consent types
      const consentTypes: ConsentType[] = acceptedConsents.map(id => {
        const consent = CONSENTS.find(c => c.id === id);
        return consent?.type as ConsentType;
      }).filter(Boolean) as ConsentType[];
      
      // Call the consent API to accept all consents
      const { data, errors } = await acceptMultipleConsents(
        consentTypes.map(type => ({ consentType: type })),
        '1.0'
      );
      
      if (errors.length > 0) {
        console.error('Some consents failed to accept:', errors);
        // Still proceed with auth success even if some consents failed
      }
      
      console.log('Consents accepted successfully:', data);
      
      if (onSuccess && pendingAuthData) {
        onSuccess(pendingAuthData as PendingAuthData);
      }
      
      setShowConsentModal(false);
      setPendingAuthData(null);
    } catch (error) {
      console.error('Error accepting consents:', error);
      // Still proceed with auth success even if consent API fails
      if (onSuccess && pendingAuthData) {
        onSuccess(pendingAuthData as PendingAuthData);
      }
      setShowConsentModal(false);
      setPendingAuthData(null);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setShowSwitchToLogin(false);
    
    try {
      if (mode === 'reset') {
        setErrorMessage('Función de recuperación de contraseña no implementada en modo local.');
        setIsLoading(false);
        return;
      }
      
      if (mode === 'register') {
        const { data, error } = await authApi.register(
          formData.email,
          formData.password,
          formData.name
        );
        
        if (error) {
          // error is string | null
          setErrorMessage(error || 'Error al registrar usuario.');
          if (error.includes('iniciar sesión') || error.includes('already registered')) {
            setShowSwitchToLogin(true);
          }
          setIsLoading(false);
          return;
        }
        
        // Store session token if available
        const sessionToken = data?.session?.access_token;
        if (sessionToken) {
          localStorage.setItem('auth_token', sessionToken);
        }
        
        // Signup successful - show success and switch to login
        setErrorMessage('');
        setSuccessMessage('¡Cuenta creada exitosamente! Ya puedes iniciar sesión.');
        setTimeout(() => {
          setMode('login');
          setSuccessMessage('');
        }, 2000);
        setIsLoading(false);
        return;
      } else {
        const { data, error } = await authApi.login(
          formData.email,
          formData.password
        );
        
        if (error) {
          setErrorMessage(error || 'Credenciales inválidas. Verifica tu correo y contraseña.');
          setIsLoading(false);
          return;
        }
        
        // Store session token if available
        const sessionToken = data?.session?.access_token;
        if (sessionToken) {
          localStorage.setItem('auth_token', sessionToken);
        }
        
        if (onSuccess) {
          onSuccess({ 
            ...formData, 
            mode, 
            variant, 
            user: data?.user ?? null
          });
        }
      }
    } catch (_error) {
      setErrorMessage('Ocurrió un error al conectar con el servidor. Por favor verifica tu conexión.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setErrorMessage('');
    
    try {
      // Call Supabase Google OAuth
      const { data, error } = await signInWithGoogle();
      
      if (error) {
        setErrorMessage('Error al conectar con Google: ' + error.message);
        setIsLoading(false);
        return;
      }
      
      // OAuth flow will redirect, no need to handle success here
      // Supabase will redirect to /auth/callback with session
      console.log('[Auth] Google OAuth initiated, redirecting...');
    } catch (_err) {
      setErrorMessage('Ocurrió un error al conectar con Google. Por favor verifica tu conexión.');
    } finally {
      setIsLoading(false);
    }
  };

  const isCorporate = variant === 'corporate';
  const isRegister = mode === 'register';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-[440px] max-h-[90vh] bg-[#0a0a0a] rounded-3xl border border-neutral-800 shadow-2xl shadow-primary-500/10 overflow-hidden flex flex-col">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl bg-neutral-800/50 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-all z-10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto">
          {/* Header */}
          <div className="p-8 pb-6">
            {/* Logo */}
            <div className="flex items-center gap-3 mb-6">
              <Logo 
                variant="full" 
                size="lg" 
                theme="white"
                ariaLabel="ByeBut"
              />
              <div>
                <p className="text-xs text-neutral-500">
                  {isCorporate ? 'Soluciones Corporativas' : 'Bienestar Digital Familiar'}
                </p>
              </div>
            </div>

            {/* Title */}
            <h2 className="text-2xl font-bold text-white mb-2">
              {mode === 'reset' && 'Recuperar contraseña'}
              {isCorporate && isRegister && 'Solicitar acceso'}
              {isCorporate && !isRegister && mode !== 'reset' && 'Iniciar sesión'}
              {!isCorporate && isRegister && 'Crear cuenta gratis'}
              {!isCorporate && !isRegister && mode !== 'reset' && 'Iniciar sesión'}
            </h2>
            <p className="text-neutral-400 text-sm">
              {mode === 'reset' && 'Ingresá tu email y te enviaremos instrucciones para recuperar tu contraseña.'}
              {isCorporate && isRegister && 'Dejanos tus datos y te contactamos en 24hs.'}
              {isCorporate && !isRegister && mode !== 'reset' && 'Accedé a tu panel corporativo.'}
              {!isCorporate && isRegister && 'Comenzá tu prueba de 14 días Premium.'}
              {!isCorporate && !isRegister && mode !== 'reset' && 'Bienvenido de nuevo.'}
            </p>
          </div>

          {/* Toggle */}
          {mode !== 'reset' && (
            <div className="px-8 pb-6">
              <div className="bg-neutral-800/50 p-1 rounded-xl flex">
                <button
                  onClick={() => { setMode('register'); setErrorMessage(''); setSuccessMessage(''); }}
                  className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-bold transition-all ${
                    isRegister 
                      ? 'bg-emerald-500 text-slate-950' 
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {isCorporate ? 'Solicitar acceso' : 'Crear cuenta'}
                </button>
                <button
                  onClick={() => { setMode('login'); setErrorMessage(''); setSuccessMessage(''); }}
                  className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-bold transition-all ${
                    !isRegister 
                      ? 'bg-emerald-500 text-slate-950' 
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Iniciar sesión
                </button>
              </div>
            </div>
          )}

          {/* Form */}
          <div className="px-8 pb-8">
            <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-center gap-2">
                <span className="font-bold">⚠️ Error:</span> {errorMessage}
              </div>
            )}
            {/* Name (Register only) */}
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-bold text-neutral-400 mb-1.5 uppercase tracking-wider">
                  {isCorporate ? 'Nombre completo' : 'Tu nombre'}
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="w-full pl-10 pr-4 py-3 bg-neutral-800/50 border border-neutral-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 placeholder-neutral-600"
                    placeholder="Juan Pérez"
                    required
                  />
                </div>
              </div>
            )}

            {/* Email */}
            <div>
              <label htmlFor="auth-email" className="block text-xs font-bold text-neutral-400 mb-1.5 uppercase tracking-wider">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={(e) => {
                    setFormData({...formData, email: e.target.value});
                    validateEmail(e.target.value);
                  }}
                  className={`w-full pl-10 pr-4 py-3 bg-neutral-800/50 border rounded-xl text-white text-sm focus:outline-none focus:ring-2 placeholder-slate-600 ${
                    emailError ? 'border-red-500 focus:ring-red-500/20 focus:border-red-500' : 'border-neutral-700 focus:ring-emerald-500/20 focus:border-emerald-500'
                  }`}
                  placeholder="tu@email.com"
                  required
                />
                {emailError && (
                  <p className="mt-1.5 text-xs text-red-400">{emailError}</p>
                )}
              </div>
            </div>

            {/* Password */}
            {mode !== 'reset' && (
              <div>
                <label htmlFor="auth-password" className="block text-xs font-bold text-neutral-400 mb-1.5 uppercase tracking-wider">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    className="w-full pl-10 pr-10 py-3 bg-neutral-800/50 border border-neutral-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 placeholder-slate-600"
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Company (Corporate Register only) */}
            {isCorporate && mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-company" className="block text-xs font-bold text-neutral-400 mb-1.5 uppercase tracking-wider">
                    Empresa
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                    <input
                      id="auth-company"
                      name="company"
                      type="text"
                      autoComplete="organization"
                      value={formData.company}
                      onChange={(e) => setFormData({...formData, company: e.target.value})}
                      className="w-full pl-10 pr-4 py-3 bg-neutral-800/50 border border-neutral-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 placeholder-slate-600"
                      placeholder="Nombre de tu empresa"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-role" className="block text-xs font-bold text-neutral-400 mb-1.5 uppercase tracking-wider">
                    Cargo
                  </label>
                  <div className="relative">
                    <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                    <input
                      id="auth-role"
                      name="role"
                      type="text"
                      autoComplete="organization-title"
                      value={formData.role}
                      onChange={(e) => setFormData({...formData, role: e.target.value})}
                      className="w-full pl-10 pr-4 py-3 bg-neutral-800/50 border border-neutral-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 placeholder-slate-600"
                      placeholder="Tu cargo en la empresa"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Forgot Password (Login only) */}
            {!isRegister && mode !== 'reset' && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => { setMode('reset'); setErrorMessage(''); setSuccessMessage(''); }}
                  className="text-xs text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            )}

            {/* Success Message */}
            {successMessage && (
              <div className="p-3.5 bg-emerald-950/50 border border-emerald-500/30 rounded-xl space-y-2">
                <p className="text-xs text-emerald-300 font-medium leading-relaxed">{successMessage}</p>
              </div>
            )}

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3.5 bg-red-950/50 border border-red-500/30 rounded-xl space-y-2">
                <p className="text-xs text-red-300 font-medium leading-relaxed">{errorMessage}</p>
                {showSwitchToLogin && (
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setErrorMessage(''); setShowSwitchToLogin(false); }}
                    className="text-xs font-bold text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition-colors cursor-pointer"
                  >
                    → Ir a Iniciar sesión
                  </button>
                )}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-xl shadow-xl shadow-emerald-500/20 hover:shadow-emerald-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-lg"
            >
              {isLoading ? (
                'Procesando...'
              ) : (
                <>
                  {mode === 'reset' && 'Enviar instrucciones'}
                  {isCorporate && mode === 'register' && 'Hablar con ventas'}
                  {isCorporate && mode === 'login' && 'Iniciar sesión'}
                  {!isCorporate && mode === 'register' && 'Crear mi cuenta gratis'}
                  {!isCorporate && mode === 'login' && 'Iniciar sesión'}
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>

            {/* Back to Login (Reset mode only) */}
            {mode === 'reset' && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => { setMode('login'); setErrorMessage(''); setSuccessMessage(''); }}
                  className="text-xs text-neutral-400 hover:text-white font-medium transition-colors"
                >
                  ← Volver a iniciar sesión
                </button>
              </div>
            )}


            {/* Trust Text */}
            {!isCorporate && (
              <div className="text-center pt-2">
                <p className="text-xs text-neutral-500">
                  Sin tarjeta de crédito • Cancelá cuando quieras
                </p>
              </div>
            )}

            {/* Google Button */}
            {!isCorporate && mode !== 'reset' && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isLoading}
                  className="w-full py-3 bg-neutral-800/50 border border-neutral-700 hover:border-neutral-600 rounded-xl text-white font-medium transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  {isLoading ? 'Conectando...' : 'Continuar con Google'}
                </button>
              </div>
            )}
            </form>

            {/* Trust Badges */}
            <div className="mt-6 pt-6 border-t border-neutral-800 flex items-center justify-center gap-4 text-xs text-neutral-500">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>Seguro</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>Privado</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>GDPR</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Consent Modal */}
      {showConsentModal && (
        <ConsentModal
          isOpen={showConsentModal}
          onClose={() => {
            setShowConsentModal(false);
            setPendingAuthData(null);
          }}
          onAccept={handleConsentAccept}
          documentVersion="1.0"
        />
      )}
    </div>
  );
}

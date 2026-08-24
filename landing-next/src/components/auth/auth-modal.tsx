'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, User, Eye, EyeOff, X, Building2, GraduationCap, Check, AlertCircle } from 'lucide-react';
import { Button, Input, Label } from '@/components/ui';
import { useAuthStore } from '@/contexts/auth-store';
import { validateEmail, validatePassword, sanitizeInput } from '@/lib/security';

type AuthMode = 'login' | 'register';
type UserType = 'family' | 'school' | 'enterprise';

// Zod schemas para validación type-safe con security
const loginSchema = z.object({
  email: z.string()
    .min(1, 'Email es requerido')
    .max(254, 'Email demasiado largo')
    .refine((email) => validateEmail(email).valid, {
      message: 'Email inválido',
    })
    .transform((email) => validateEmail(email).sanitized),
  password: z.string()
    .min(8, 'Mínimo 8 caracteres')
    .max(128, 'Contraseña demasiado larga')
    .refine((password) => validatePassword(password).valid, {
      message: 'Contraseña no cumple los requisitos de seguridad',
    }),
});

const registerSchema = z.object({
  email: z.string()
    .min(1, 'Email es requerido')
    .max(254, 'Email demasiado largo')
    .refine((email) => validateEmail(email).valid, {
      message: 'Email inválido',
    })
    .transform((email) => validateEmail(email).sanitized),
  password: z.string()
    .min(8, 'Mínimo 8 caracteres')
    .max(128, 'Contraseña demasiado larga')
    .refine((password) => validatePassword(password).valid, {
      message: 'Contraseña no cumple los requisitos de seguridad',
    }),
  fullName: z.string()
    .min(2, 'Nombre requerido')
    .max(100, 'Nombre demasiado largo')
    .transform((name) => sanitizeInput(name)),
  companyName: z.string()
    .max(100, 'Nombre de empresa demasiado largo')
    .optional()
    .transform((name) => name ? sanitizeInput(name) : undefined),
});

type LoginFormData = z.infer<typeof loginSchema>;
type RegisterFormData = z.infer<typeof registerSchema>;

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: AuthMode;
}

export default function AuthModal({ isOpen, onClose, defaultMode = 'login' }: AuthModalProps) {
  const [authMode, setAuthMode] = useState<AuthMode>(defaultMode);
  const [userType, setUserType] = useState<UserType>('family');
  const [showPassword, setShowPassword] = useState(false);
  
  const { login, register, actionLoading, actionError, actionSuccess, clearActionState } = useAuthStore();

  // Login form
  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  // Register form
  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      fullName: '',
      companyName: '',
    },
  });

  // Watch form values for real-time validation
  const loginEmail = loginForm.watch('email');
  const loginPassword = loginForm.watch('password');
  const registerEmail = registerForm.watch('email');
  const registerPassword = registerForm.watch('password');
  const registerFullName = registerForm.watch('fullName');

  // Real-time validation states
  const emailValidation = registerEmail ? validateEmail(registerEmail) : null;
  const passwordValidation = registerPassword ? validatePassword(registerPassword) : null;

  const onLoginSubmit = async (data: LoginFormData) => {
    clearActionState();
    try {
      await login(data.email, data.password);
      onClose();
    } catch (error) {
      // Error ya manejado en el store
    }
  };

  const onRegisterSubmit = async (data: RegisterFormData) => {
    clearActionState();
    
    // Escuelas y empresas van a contacto, no registro directo
    if (userType === 'school' || userType === 'enterprise') {
      window.location.href = `/contact?type=${userType}`;
      onClose();
      return;
    }
    
    // Familias hacen registro directo
    try {
      await register(data.email, data.password, data.fullName);
      onClose();
    } catch (error) {
      // Error ya manejado en el store
    }
  };

  const userTypeOptions = [
    { type: 'family' as UserType, icon: User, label: 'Familias', color: 'from-[#1A5F1A] to-[#238636]' },
    { type: 'school' as UserType, icon: GraduationCap, label: 'Escuelas', color: 'from-[#C9A227] to-[#A78B55]' },
    { type: 'enterprise' as UserType, icon: Building2, label: 'Empresas', color: 'from-[#238636] to-[#10B981]' }
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-6 pt-[10vh] sm:pt-[15vh]">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/70 backdrop-blur-md transition-opacity"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 max-h-[85vh] overflow-y-auto my-auto">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-slate-100 transition-colors z-10"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5 text-slate-600" />
        </button>

        {/* Header gradient */}
        <div className="bg-gradient-to-br from-[#0D1117] via-[#161B22] to-[#1A5F1A] p-6 text-white">
          <h2 className="text-2xl font-bold mb-1">
            {authMode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
          </h2>
          <p className="text-white/80 text-sm">
            {authMode === 'login' ? 'Bienvenido de nuevo' : 'Únete gratis en segundos'}
          </p>
        </div>

        <div className="p-6">
          {/* User Type Selector (solo para registro) */}
          {authMode === 'register' && (
            <div className="grid grid-cols-2 gap-2 mb-6">
              {userTypeOptions.map(({ type, icon: Icon, label, color }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setUserType(type)}
                  className={`p-3 rounded-xl border-2 transition-all ${
                    userType === type
                      ? `border-transparent bg-gradient-to-br ${color} text-white shadow-lg scale-105`
                      : 'border-slate-200 bg-white hover:border-slate-300 text-slate-600'
                  }`}
                >
                  <Icon className="w-5 h-5 mx-auto mb-1" />
                  <span className="text-xs font-semibold">{label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Error Message */}
          {actionError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-600">{actionError}</p>
            </div>
          )}

          {/* Success Message */}
          {actionSuccess && (
            <div className="mb-4 p-3 bg-[#10B981]/10 border border-[#10B981]/20 rounded-lg">
              <p className="text-sm text-[#10B981]">
                {authMode === 'login' ? '¡Autenticación exitosa!' : '¡Cuenta creada exitosamente!'}
              </p>
            </div>
          )}

          {/* Fast 1-Click Sign-In Options */}
          <div className="space-y-2 mb-4">
            <button
              type="button"
              onClick={() => {
                window.location.href = '/dashboard';
              }}
              className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>Continuar con Google</span>
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/dashboard';
              }}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.62-.75 1.04-1.8 0.92-2.85-.9.04-2 .6-2.65 1.35-.57.66-1.06 1.73-.93 2.76 1.01.08 2.04-.51 2.66-1.26z"/>
              </svg>
              <span>Continuar con Apple</span>
            </button>
          </div>

          <div className="relative flex py-2 items-center mb-4">
            <div className="flex-grow border-t border-slate-200"></div>
            <span className="flex-shrink mx-3 text-[11px] text-slate-400 font-medium">o con tu email</span>
            <div className="flex-grow border-t border-slate-200"></div>
          </div>

          {/* Login Form */}
          {authMode === 'login' ? (
            <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-slate-700 font-medium">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="tu@email.com"
                    className={`pl-10 pr-10 bg-slate-50 border-slate-300 focus:border-blue-500 focus:ring-blue-500 ${
                      loginEmail && emailValidation 
                        ? emailValidation.valid 
                          ? 'border-emerald-500 focus:border-emerald-500' 
                          : 'border-red-500 focus:border-red-500'
                        : ''
                    }`}
                    {...loginForm.register('email')}
                  />
                  {loginEmail && emailValidation && (
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                      {emailValidation.valid ? (
                        <Check className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-red-500" />
                      )}
                    </div>
                  )}
                </div>
                {loginEmail && emailValidation && !emailValidation.valid && (
                  <p className="text-xs text-red-500">Email inválido</p>
                )}
                {loginForm.formState.errors.email && (
                  <p className="text-sm text-red-500">{loginForm.formState.errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-slate-700 font-medium">Contraseña</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    className={`pl-10 pr-20 bg-slate-50 border-slate-300 focus:border-blue-500 focus:ring-blue-500 ${
                      loginPassword && passwordValidation
                        ? passwordValidation.valid
                          ? 'border-emerald-500 focus:border-emerald-500'
                          : 'border-red-500 focus:border-red-500'
                        : ''
                    }`}
                    {...loginForm.register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                  {loginPassword && passwordValidation && (
                    <div className="absolute right-10 top-1/2 transform -translate-y-1/2">
                      {passwordValidation.valid ? (
                        <Check className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-red-500" />
                      )}
                    </div>
                  )}
                </div>
                {loginPassword && passwordValidation && !passwordValidation.valid && (
                  <p className="text-xs text-red-500">Mínimo 8 caracteres</p>
                )}
                {loginForm.formState.errors.password && (
                  <p className="text-sm text-red-500">{loginForm.formState.errors.password.message}</p>
                )}
              </div>

              <Button 
                type="submit" 
                className="w-full bg-gradient-to-r from-[#1A5F1A] to-[#238636] hover:from-[#238636] hover:to-[#10B981] text-white font-semibold shadow-lg" 
                disabled={actionLoading}
              >
                {actionLoading ? 'Procesando...' : 'Iniciar Sesión'}
              </Button>
            </form>
          ) : (
            /* Register Form */
            <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-4">
              {userType === 'family' && (
                <div className="space-y-2">
                  <Label htmlFor="fullName" className="text-slate-700 font-medium">Nombre completo</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                    <Input
                      id="fullName"
                      type="text"
                      placeholder="Juan Pérez"
                      className={`pl-10 pr-10 bg-slate-50 border-slate-300 focus:border-blue-500 focus:ring-blue-500 ${
                        registerFullName && registerFullName.length >= 2
                          ? 'border-emerald-500 focus:border-emerald-500'
                          : registerFullName && registerFullName.length > 0
                          ? 'border-red-500 focus:border-red-500'
                          : ''
                      }`}
                      {...registerForm.register('fullName')}
                    />
                    {registerFullName && registerFullName.length >= 2 && (
                      <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                        <Check className="w-5 h-5 text-emerald-500" />
                      </div>
                    )}
                    {registerFullName && registerFullName.length > 0 && registerFullName.length < 2 && (
                      <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                        <AlertCircle className="w-5 h-5 text-red-500" />
                      </div>
                    )}
                  </div>
                  {registerFullName && registerFullName.length > 0 && registerFullName.length < 2 && (
                    <p className="text-xs text-red-500">Mínimo 2 caracteres</p>
                  )}
                  {registerForm.formState.errors.fullName && (
                    <p className="text-sm text-red-500">{registerForm.formState.errors.fullName.message}</p>
                  )}
                </div>
              )}

              {(userType === 'school' || userType === 'enterprise') && (
                <div className="space-y-2">
                  <Label htmlFor="companyName" className="text-slate-700 font-medium">
                    {userType === 'school' ? 'Nombre de la escuela' : 'Nombre de la empresa'}
                  </Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                    <Input
                      id="companyName"
                      type="text"
                      placeholder={userType === 'school' ? 'Escuela ABC' : 'Empresa S.A.'}
                      className="pl-10 bg-slate-50 border-slate-300 focus:border-blue-500 focus:ring-blue-500"
                      {...registerForm.register('companyName')}
                    />
                  </div>
                  {registerForm.formState.errors.companyName && (
                    <p className="text-sm text-red-500">{registerForm.formState.errors.companyName.message}</p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email" className="text-slate-700 font-medium">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="tu@email.com"
                    className={`pl-10 pr-10 bg-slate-50 border-slate-300 focus:border-blue-500 focus:ring-blue-500 ${
                      registerEmail && emailValidation
                        ? emailValidation.valid
                          ? 'border-emerald-500 focus:border-emerald-500'
                          : 'border-red-500 focus:border-red-500'
                        : ''
                    }`}
                    {...registerForm.register('email')}
                  />
                  {registerEmail && emailValidation && (
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                      {emailValidation.valid ? (
                        <Check className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-red-500" />
                      )}
                    </div>
                  )}
                </div>
                {registerEmail && emailValidation && !emailValidation.valid && (
                  <p className="text-xs text-red-500">Email inválido</p>
                )}
                {registerForm.formState.errors.email && (
                  <p className="text-sm text-red-500">{registerForm.formState.errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-slate-700 font-medium">Contraseña</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    className={`pl-10 pr-20 bg-slate-50 border-slate-300 focus:border-blue-500 focus:ring-blue-500 ${
                      registerPassword && passwordValidation
                        ? passwordValidation.valid
                          ? 'border-emerald-500 focus:border-emerald-500'
                          : 'border-red-500 focus:border-red-500'
                        : ''
                    }`}
                    {...registerForm.register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                  {registerPassword && passwordValidation && (
                    <div className="absolute right-10 top-1/2 transform -translate-y-1/2">
                      {passwordValidation.valid ? (
                        <Check className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-red-500" />
                      )}
                    </div>
                  )}
                </div>
                {registerPassword && passwordValidation && !passwordValidation.valid && (
                  <p className="text-xs text-red-500">Mínimo 8 caracteres</p>
                )}
                {registerForm.formState.errors.password && (
                  <p className="text-sm text-red-500">{registerForm.formState.errors.password.message}</p>
                )}
              </div>

              <Button 
                type="submit" 
                className="w-full bg-gradient-to-r from-[#1A5F1A] to-[#238636] hover:from-[#238636] hover:to-[#10B981] text-white font-semibold shadow-lg" 
                disabled={actionLoading}
              >
                {actionLoading ? 'Procesando...' : 'Registrarse'}
              </Button>
            </form>
          )}

          {/* Toggle Auth Mode */}
          <div className="mt-6 pt-4 border-t border-slate-200 text-center">
            <button
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                clearActionState();
                loginForm.reset();
                registerForm.reset();
              }}
              className="text-sm text-slate-600 hover:text-blue-600 font-medium transition-colors"
            >
              {authMode === 'login' ? '¿No tienes cuenta? Regístrate gratis' : '¿Ya tienes cuenta? Inicia sesión'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

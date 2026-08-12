'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, User, Eye, EyeOff, X, Building2, ShieldCheck, Smartphone, Check, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/contexts/auth-store';
import { validateEmail, validatePassword, sanitizeInput } from '@/lib/security';

type AuthMode = 'login' | 'register';
type UserType = 'family' | 'enterprise' | 'government' | 'hospital';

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
    try {
      await register(data.email, data.password, data.fullName);
      onClose();
    } catch (error) {
      // Error ya manejado en el store
    }
  };

  const userTypeOptions = [
    { type: 'family' as UserType, icon: User, label: 'Familia', color: 'from-emerald-500 to-teal-400' },
    { type: 'enterprise' as UserType, icon: Building2, label: 'Empresa', color: 'from-blue-500 to-cyan-500' },
    { type: 'government' as UserType, icon: ShieldCheck, label: 'Gobierno', color: 'from-purple-500 to-indigo-500' },
    { type: 'hospital' as UserType, icon: Smartphone, label: 'Hospital', color: 'from-amber-500 to-orange-500' }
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
        <div className="bg-gradient-to-br from-blue-600 via-violet-600 to-purple-700 p-6 text-white">
          <h2 className="text-2xl font-bold mb-1">
            {authMode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
          </h2>
          <p className="text-blue-100 text-sm">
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
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
              <p className="text-sm text-emerald-600">
                {authMode === 'login' ? '¡Autenticación exitosa!' : '¡Cuenta creada exitosamente!'}
              </p>
            </div>
          )}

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
                className="w-full bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white font-semibold shadow-lg" 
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

              {userType !== 'family' && (
                <div className="space-y-2">
                  <Label htmlFor="companyName" className="text-slate-700 font-medium">Nombre de la empresa</Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                    <Input
                      id="companyName"
                      type="text"
                      placeholder="Empresa S.A."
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
                className="w-full bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white font-semibold shadow-lg" 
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

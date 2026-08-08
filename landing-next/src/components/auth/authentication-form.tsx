'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, User, Eye, EyeOff, ArrowRight, Building2, ShieldCheck, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/contexts/auth-store';
import { useI18nStore } from '@/contexts/i18n-store';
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

export default function AuthenticationForm() {
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [userType, setUserType] = useState<UserType>('family');
  const [showPassword, setShowPassword] = useState(false);
  
  const { currentLang } = useI18nStore();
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

  const onLoginSubmit = async (data: LoginFormData) => {
    clearActionState();
    try {
      await login(data.email, data.password);
    } catch (error) {
      // Error ya manejado en el store
    }
  };

  const onRegisterSubmit = async (data: RegisterFormData) => {
    clearActionState();
    try {
      await register(data.email, data.password, data.fullName);
      // Switch to login after successful registration
      setAuthMode('login');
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

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-4">
      <div className="w-full max-w-md">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
              {authMode === 'login' ? 'Iniciar Sesión' : 'Registrarse'}
            </h1>
            <p className="text-slate-600 dark:text-slate-400">
              {authMode === 'login' ? 'Bienvenido de nuevo' : 'Crea tu cuenta gratis'}
            </p>
          </div>

          {/* User Type Selector (solo para registro) */}
          {authMode === 'register' && (
            <div className="grid grid-cols-2 gap-3 mb-6">
              {userTypeOptions.map(({ type, icon: Icon, label, color }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setUserType(type)}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    userType === type
                      ? `border-transparent bg-gradient-to-br ${color} text-white shadow-lg scale-105`
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-6 h-6 mx-auto mb-2" />
                  <span className="text-xs font-bold">{label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Error Message */}
          {actionError && (
            <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-sm text-red-600 dark:text-red-400">{actionError}</p>
            </div>
          )}

          {/* Success Message */}
          {actionSuccess && (
            <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg">
              <p className="text-sm text-emerald-600 dark:text-emerald-400">
                {authMode === 'login' ? '¡Autenticación exitosa!' : '¡Cuenta creada exitosamente!'}
              </p>
            </div>
          )}

          {/* Login Form */}
          {authMode === 'login' ? (
            <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="tu@email.com"
                    className="pl-10"
                    {...loginForm.register('email')}
                  />
                </div>
                {loginForm.formState.errors.email && (
                  <p className="text-sm text-red-500">{loginForm.formState.errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Contraseña</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    className="pl-10 pr-10"
                    {...loginForm.register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {loginForm.formState.errors.password && (
                  <p className="text-sm text-red-500">{loginForm.formState.errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={actionLoading}>
                {actionLoading ? 'Procesando...' : 'Iniciar Sesión'}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </form>
          ) : (
            /* Register Form */
            <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-4">
              {userType === 'family' && (
                <div className="space-y-2">
                  <Label htmlFor="fullName">Nombre completo</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                    <Input
                      id="fullName"
                      type="text"
                      placeholder="Juan Pérez"
                      className="pl-10"
                      {...registerForm.register('fullName')}
                    />
                  </div>
                  {registerForm.formState.errors.fullName && (
                    <p className="text-sm text-red-500">{registerForm.formState.errors.fullName.message}</p>
                  )}
                </div>
              )}

              {userType !== 'family' && (
                <div className="space-y-2">
                  <Label htmlFor="companyName">Nombre de la empresa</Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                    <Input
                      id="companyName"
                      type="text"
                      placeholder="Empresa S.A."
                      className="pl-10"
                      {...registerForm.register('companyName')}
                    />
                  </div>
                  {registerForm.formState.errors.companyName && (
                    <p className="text-sm text-red-500">{registerForm.formState.errors.companyName.message}</p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="tu@email.com"
                    className="pl-10"
                    {...registerForm.register('email')}
                  />
                </div>
                {registerForm.formState.errors.email && (
                  <p className="text-sm text-red-500">{registerForm.formState.errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Contraseña</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    className="pl-10 pr-10"
                    {...registerForm.register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {registerForm.formState.errors.password && (
                  <p className="text-sm text-red-500">{registerForm.formState.errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={actionLoading}>
                {actionLoading ? 'Procesando...' : 'Registrarse'}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </form>
          )}

          {/* Toggle Auth Mode */}
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                clearActionState();
                loginForm.reset();
                registerForm.reset();
              }}
              className="text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {authMode === 'login' ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Inicia sesión'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

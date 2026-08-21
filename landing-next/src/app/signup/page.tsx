'use client';

import { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Mail, Lock, Globe, ArrowRight } from 'lucide-react';

function SignupContent() {
  const searchParams = useSearchParams();
  const plan = searchParams.get('plan') || 'trial-30';
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    country: '',
    agreeToTerms: false,
  });
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Validaciones básicas
      if (!formData.email || !formData.password || !formData.fullName) {
        throw new Error('Por favor completa todos los campos');
      }
      
      if (!formData.agreeToTerms) {
        throw new Error('Debes aceptar los términos y condiciones');
      }

      // TODO: Reemplazar con tu API de auth real (Supabase, etc)
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email,
          password: formData.password,
          fullName: formData.fullName,
          country: formData.country,
          plan: plan,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Error al crear cuenta');
      }

      setSuccess(true);
      // Redirect después de 2 segundos
      setTimeout(() => {
        window.location.href = '/dashboard?newUser=true';
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setIsLoading(false);
    }
  };

  // Mapeo de planes para mostrar en el form
  const planInfo: Record<string, { name: string; price: string; color: string }> = {
    'trial-30': { name: 'Trial Premium 30 días', price: 'Gratis', color: 'emerald' },
    'family-9.99': { name: 'Plan Familiar', price: '$9.99/mes', color: 'blue' },
    'family-14.99': { name: 'Plan Familiar Extendido', price: '$14.99/mes', color: 'indigo' },
  };

  const selectedPlan = planInfo[plan] || planInfo['trial-30'];

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-blue-50 flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <div className="mb-4">
            <svg className="w-16 h-16 text-emerald-600 mx-auto animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">¡Cuenta creada!</h1>
          <p className="text-gray-600 mb-6">Preparamos tu acceso al dashboard. Redirigiendo en segundos...</p>
          <Link href="/dashboard" className="text-emerald-600 font-semibold hover:text-emerald-700">
            O haz click aquí para continuar →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 py-12 px-4">
      <div className="max-w-md mx-auto">
        
        {/* Logo / Branding */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-block mb-6">
            <span className="text-2xl font-bold bg-gradient-to-r from-emerald-600 to-blue-600 bg-clip-text text-transparent">
              ByeBut
            </span>
          </Link>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Comienza tu viaje</h1>
          <p className="text-gray-600">Crea tu cuenta en 2 minutos</p>
        </div>

        {/* Plan Info Card */}
        <div className={`bg-${selectedPlan.color}-50 border border-${selectedPlan.color}-200 rounded-lg p-4 mb-6`}>
          <p className="text-sm text-gray-600 mb-1">Plan seleccionado</p>
          <h2 className="text-lg font-semibold text-gray-900 mb-1">{selectedPlan.name}</h2>
          <p className={`text-${selectedPlan.color}-600 font-bold`}>{selectedPlan.price}</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-lg p-8 mb-6">
          
          {/* Error Message */}
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          {/* Nombre Completo */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              Nombre Completo
            </label>
            <input
              type="text"
              name="fullName"
              autoComplete="name"
              value={formData.fullName}
              onChange={handleChange}
              placeholder="Tu nombre completo"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              disabled={isLoading}
            />
          </div>

          {/* Email */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
              <input
                type="email"
                name="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="tu@email.com"
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                disabled={isLoading}
                required
              />
            </div>
          </div>

          {/* Contraseña */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Mínimo 8 caracteres"
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                disabled={isLoading}
                required
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">Mínimo 8 caracteres, con mayúscula y número</p>
          </div>

          {/* País */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              País
            </label>
            <div className="relative">
              <Globe className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
              <select
                name="country"
                autoComplete="country"
                value={formData.country}
                onChange={handleChange}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                disabled={isLoading}
              >
                <option value="">Selecciona tu país</option>
                <option value="AR">🇦🇷 Argentina</option>
                <option value="BR">🇧🇷 Brasil</option>
                <option value="CL">🇨🇱 Chile</option>
                <option value="CO">🇨🇴 Colombia</option>
                <option value="MX">🇲🇽 México</option>
                <option value="PE">🇵🇪 Perú</option>
                <option value="ES">🇪🇸 España</option>
                <option value="OTHER">Otro país</option>
              </select>
            </div>
          </div>

          {/* Términos */}
          <div className="mb-6 flex items-start gap-3">
            <input
              type="checkbox"
              name="agreeToTerms"
              autoComplete="off"
              checked={formData.agreeToTerms}
              onChange={handleChange}
              className="mt-1"
              disabled={isLoading}
              id="terms"
            />
            <label htmlFor="terms" className="text-sm text-gray-600">
              Acepto los{' '}
              <Link href="/terms" className="text-emerald-600 font-semibold hover:underline">
                términos y condiciones
              </Link>
              {' '}y la{' '}
              <Link href="/privacy" className="text-emerald-600 font-semibold hover:underline">
                política de privacidad
              </Link>
            </label>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-emerald-600 text-white py-3 rounded-lg font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Creando cuenta...
              </>
            ) : (
              <>
                Crear Cuenta Gratis
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </form>

        {/* Login Link */}
        <p className="text-center text-gray-600">
          ¿Ya tienes cuenta?{' '}
          <Link href="/auth/login" className="text-emerald-600 font-semibold hover:text-emerald-700">
            Inicia sesión →
          </Link>
        </p>

        {/* Métodos de pago */}
        <div className="mt-8 pt-8 border-t border-gray-200 text-center">
          <p className="text-xs text-gray-500 mb-3">Pago seguro después del trial</p>
          <div className="flex justify-center gap-3">
            <img src="/logos/mercadopago-logo.svg" alt="Mercado Pago" className="h-6 opacity-50" />
            <img src="/logos/visa.svg" alt="Visa" className="h-6 opacity-50" />
            <img src="/logos/mastercard.svg" alt="Mastercard" className="h-6 opacity-50" />
          </div>
        </div>

      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-4 border-emerald-600 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Cargando...</p>
        </div>
      </div>
    }>
      <SignupContent />
    </Suspense>
  );
}

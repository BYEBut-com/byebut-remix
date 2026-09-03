'use client';

import { useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { CreditCard, Check, AlertCircle, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';

export default function BillingPage() {
  const { isAuthenticated, session } = useAuthStore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async () => {
    setLoading(true);
    try {
      // Get authentication token from Supabase session
      const accessToken = session?.access_token;

      if (!accessToken) {
        toast({
          title: 'Error de autenticación',
          description: 'Sesión expirada, ingresá nuevamente',
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      // Call checkout API route
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        // Handle error responses
        if (response.status === 401) {
          toast({
            title: 'Sesión expirada',
            description: 'Por favor ingresá nuevamente',
            variant: 'destructive',
          });
        } else if (response.status >= 500) {
          toast({
            title: 'Error de conexión',
            description: 'Intentá en unos minutos',
            variant: 'destructive',
          });
        } else {
          toast({
            title: 'Error al procesar pago',
            description: data.error || 'Contactá soporte',
            variant: 'destructive',
          });
        }
        setLoading(false);
        return;
      }

      // Redirect to Mercado Pago hosted checkout
      if (data.checkout_url) {
        window.location.href = data.checkout_url;
      } else {
        throw new Error('No se recibió URL de checkout');
      }
    } catch (error) {
      console.error('Checkout error:', error);
      toast({
        title: 'Error de conexión',
        description: 'Verificá tu conexión a internet',
        variant: 'destructive',
      });
      setLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-600 mb-4">Debes iniciar sesión para acceder a la suscripción</p>
          <Link href="/auth" className="text-emerald-600 hover:underline">Ir a autenticación</Link>
        </div>
      </div>
    );
  }

  const plans = [
    {
      name: 'Gratis',
      price: '$0',
      period: 'siempre',
      features: [
        '1 dispositivo',
        'Control básico de tiempo de pantalla',
        'Bloqueo de dominios',
        'Soporte por email',
      ],
      current: true,
    },
    {
      name: 'Premium',
      price: '$9.99',
      period: '/mes',
      features: [
        'Dispositivos ilimitados',
        'Control avanzado de tiempo de pantalla',
        'Bloqueo de aplicaciones',
        'Reportes detallados',
        'Soporte prioritario',
        'API access',
      ],
      current: false,
      popular: true,
    },
    {
      name: 'Familia',
      price: '$19.99',
      period: '/mes',
      features: [
        'Todo lo de Premium',
        'Hasta 5 miembros de familia',
        'Control parental compartido',
        'Gamificación y recompensas',
        'Chat familiar',
        'Soporte 24/7',
      ],
      current: false,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-6xl mx-auto px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Suscripción</h1>
          <p className="text-slate-600">Elige el plan que mejor se adapte a tu familia</p>
        </div>

        {/* Current Plan Alert */}
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-8 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-blue-600" />
          <div>
            <p className="font-medium text-blue-900">Plan actual: Gratis</p>
            <p className="text-sm text-blue-700">Actualmente estás usando el plan gratuito. Actualiza para desbloquear todas las funciones.</p>
          </div>
        </div>

        {/* Plans Grid */}
        <div className="grid md:grid-cols-3 gap-6 mb-8">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`bg-white rounded-xl shadow-sm p-6 border-2 ${
                plan.popular ? 'border-blue-500 relative' : 'border-slate-200'
              }`}
            >
              {plan.popular && (
                <div className="absolute -top-3 left-1/2 transform -translate-x-1/2">
                  <span className="bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full">
                    MÁS POPULAR
                  </span>
                </div>
              )}
              
              <h3 className="text-xl font-bold text-slate-900 mb-2">{plan.name}</h3>
              <div className="mb-6">
                <span className="text-3xl font-bold text-slate-900">{plan.price}</span>
                <span className="text-slate-500">{plan.period}</span>
              </div>
              
              <ul className="space-y-3 mb-6">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <Check className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <span className="text-sm text-slate-600">{feature}</span>
                  </li>
                ))}
              </ul>
              
              {plan.current ? (
                <Button variant="outline" className="w-full" disabled>
                  Plan actual
                </Button>
              ) : (
                <Button 
                  className="w-full" 
                  variant={plan.popular ? 'glow' : 'default'}
                  onClick={plan.popular ? handleUpgrade : undefined}
                  disabled={loading}
                >
                  {loading && plan.popular ? (
                    'Procesando...'
                  ) : plan.popular ? (
                    <>
                      Actualizar a Premium
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  ) : (
                    'Seleccionar plan'
                  )}
                </Button>
              )}
            </div>
          ))}
        </div>

        {/* Payment Methods */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-xl font-semibold text-slate-900 mb-4">Métodos de pago</h2>
          <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center">
            <CreditCard className="w-12 h-12 text-slate-400 mx-auto mb-4" />
            <p className="text-slate-600 mb-4">No tienes métodos de pago configurados</p>
            <Button variant="outline">Agregar tarjeta</Button>
          </div>
        </div>

        {/* Billing History */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-xl font-semibold text-slate-900 mb-4">Historial de facturación</h2>
          <div className="text-center py-8">
            <p className="text-slate-500">No hay facturas disponibles</p>
          </div>
        </div>
      </div>
    </div>
  );
}

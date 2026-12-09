'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CardPaymentForm } from '@/components/payment/CardPaymentForm';
import { Button } from '@/components/ui';
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { FAMILY_PRICING, convertCurrency } from '@byebut/pricing';

export default function CheckoutContent() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [paymentProvider, setPaymentProvider] = useState<'mercadopago' | 'dlocal'>('mercadopago');

  // Plan familiar a cobrar: 'family-basic' o 'family-premium' (default premium).
  // El backend (POST /api/payments/family-subscription) acepta ambos y cobra
  // el precio de FAMILY_PRICING según el planId recibido.
  const planParam = searchParams.get('plan');
  const planId = planParam === 'family-basic' ? 'family-basic' : 'family-premium';
  const billingCycle = (searchParams.get('cycle') as 'monthly' | 'annual') || 'annual';
  const currency = searchParams.get('currency') || 'USD';
  const trialExpired = searchParams.get('trial_expired') === 'true';
  const reason = searchParams.get('reason');

  const planConfig = planId === 'family-basic' ? FAMILY_PRICING.basic : FAMILY_PRICING.premium;
  const planDisplayName = planId === 'family-basic' ? 'Básico Familiar' : 'Premium Familiar';

  // En UYU se muestran los precios nativos que cobra Mercado Pago
  // (monthlyUYU/annualUYU); el resto de monedas se convierte desde USD.
  const isUYU = currency.toUpperCase() === 'UYU';
  const basePrice = isUYU
    ? billingCycle === 'annual'
      ? (planConfig.annualUYU as number)
      : (planConfig.monthlyUYU as number)
    : billingCycle === 'annual'
      ? planConfig.annualUSD
      : planConfig.monthlyUSD;
  const pricing = isUYU ? basePrice : convertCurrency(basePrice, currency);

  useEffect(() => {
    // Get user email from localStorage or Supabase
    const storedEmail = localStorage.getItem('userEmail');
    if (storedEmail) {
      setUserEmail(storedEmail);
    }
    setLoading(false);
  }, []);

  const handleCheckout = async () => {
    if (!userEmail) {
      setError('Por favor inicia sesión para continuar');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let endpoint: string;
      let body: any;

      if (paymentProvider === 'dlocal') {
        // dLocal checkout
        endpoint = '/api/v1/dlocal/checkout';
        body = {
          amount: pricing,
          currency,
          country: 'UY',
          payer: {
            name: userEmail.split('@')[0] || 'User',
            email: userEmail,
          },
          orderId: `BB-FAM-${Date.now()}`,
          description: `ByeBut ${planDisplayName} - ${billingCycle}`,
        };
      } else {
        // Mercado Pago checkout (legacy)
        endpoint = '/api/payments/family-subscription';
        body = {
          planId,
          billingCycle,
          currency,
          payerEmail: userEmail,
        };
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('accessToken') || ''}`,
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Error al crear checkout');
      }

      // Get redirect URL (different field names for different providers)
      const redirectUrl = data.redirectUrl || data.checkout_url;
      if (redirectUrl) {
        window.location.href = redirectUrl;
      } else {
        throw new Error('No se recibió URL de checkout válida');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al procesar el pago');
    } finally {
      setLoading(false);
    }
  };

  const handleTokenGenerated = (token: string) => {
    // Token generated - send to backend for processing if needed
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-900 from-orange-50 to-emerald-50">
        <div className="text-center p-8">
          <Loader2 className="w-12 h-12 animate-spin text-orange-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-zinc-100 mb-2">Cargando...</h1>
          <p className="text-zinc-400">Un momento por favor</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-900 from-orange-50 to-emerald-50 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center text-zinc-400 hover:text-zinc-100 mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Volver al inicio
          </Link>
          <h1 className="text-3xl font-bold text-zinc-100 mb-2">
            {trialExpired ? 'Reactivar Suscripción' : 'Checkout'}
          </h1>
          <p className="text-zinc-400">
            {trialExpired
              ? 'Tu trial ha expirado. Suscríbete para continuar disfrutando de ByeBut'
              : `Completa tu suscripción a ByeBut ${planDisplayName}`}
          </p>
        </div>

        {/* Trial Expired Banner */}
        {trialExpired && (
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm text-orange-800">
                <strong>Tu trial ha expirado</strong>. Suscríbete ahora para continuar accediendo a
                todas las funciones Premium.
              </p>
            </div>
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-8">
          {/* Plan Summary */}
          <div className="bg-zinc-900 rounded-xl shadow-sm p-6">
            <h2 className="text-xl font-semibold text-zinc-100 mb-4">Resumen del Plan</h2>

            <div className="space-y-4">
              <div className="flex justify-between items-center py-3 border-b">
                <span className="text-zinc-400">Plan</span>
                <span className="font-semibold text-zinc-100">{planDisplayName}</span>
              </div>

              <div className="flex justify-between items-center py-3 border-b">
                <span className="text-zinc-400">Ciclo de facturación</span>
                <span className="font-semibold text-zinc-100">
                  {billingCycle === 'annual' ? 'Anual' : 'Mensual'}
                </span>
              </div>

              <div className="flex justify-between items-center py-3 border-b">
                <span className="text-zinc-400">Moneda</span>
                <span className="font-semibold text-zinc-100">{currency}</span>
              </div>

              <div className="flex justify-between items-center py-3">
                <span className="text-zinc-400">Total</span>
                <span className="text-2xl font-bold text-zinc-100">
                  {currency === 'UYU'
                    ? `$ ${pricing.toLocaleString('es-UY')}`
                    : `$${pricing.toFixed(2)}`}
                  <span className="text-sm font-normal text-zinc-400 ml-1.5">{currency}</span>
                </span>
              </div>

              {billingCycle === 'annual' && (
                <div className="bg-green-50 rounded-lg p-3 mt-4">
                  <p className="text-sm text-green-800">
                    Ahorrás {planConfig.annualSavingsPct}% con el plan anual
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Payment Form */}
          <div className="space-y-6">
            {/* Email Input */}
            <div className="bg-zinc-900 rounded-xl shadow-sm p-6">
              <label
                htmlFor="checkout-email"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Email
              </label>
              <input
                id="checkout-email"
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                placeholder="tu@email.com"
              />
            </div>

            {/* Payment Method Selection */}
            <div className="bg-zinc-900 rounded-xl shadow-sm p-6">
              <h3 className="text-lg font-semibold text-zinc-100 mb-4">Método de Pago</h3>

              <div className="space-y-4">
                {/* Mercado Pago Option (Primary / Uruguay) */}
                <div
                  className={`border rounded-lg p-4 hover:border-orange-500 cursor-pointer transition-colors ${
                    paymentProvider === 'mercadopago' ? 'border-orange-500 bg-orange-50' : ''
                  }`}
                  onClick={() => setPaymentProvider('mercadopago')}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-8 bg-emerald-500 rounded flex items-center justify-center">
                        <span className="text-white text-xs font-bold">MP</span>
                      </div>
                      <div>
                        <p className="font-medium text-zinc-100">Mercado Pago (Uruguay)</p>
                        <p className="text-sm text-zinc-400">
                          Tarjeta de crédito, débito, dinero en cuenta (UYU)
                        </p>
                      </div>
                    </div>
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentProvider === 'mercadopago'}
                      onChange={() => setPaymentProvider('mercadopago')}
                      className="text-orange-500"
                    />
                  </div>
                </div>

                {/* dLocal Option */}
                <div
                  className={`border rounded-lg p-4 hover:border-orange-500 cursor-pointer transition-colors ${
                    paymentProvider === 'dlocal' ? 'border-orange-500 bg-orange-50' : ''
                  }`}
                  onClick={() => setPaymentProvider('dlocal')}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-8 bg-emerald-600 rounded flex items-center justify-center">
                        <span className="text-white text-xs font-bold">dL</span>
                      </div>
                      <div>
                        <p className="font-medium text-zinc-100">dLocal</p>
                        <p className="text-sm text-zinc-400">
                          Tarjeta de crédito, débito, Abitab, Redpagos
                        </p>
                      </div>
                    </div>
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentProvider === 'dlocal'}
                      onChange={() => setPaymentProvider('dlocal')}
                      className="text-orange-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Error Display */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm text-red-800">{error}</p>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <Button
              onClick={handleCheckout}
              disabled={loading || !userEmail}
              className="w-full"
              size="lg"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Procesando...
                </>
              ) : (
                `Pagar ${currency === 'USD' ? '$' : 'U$'}${isUYU ? Math.round(pricing).toLocaleString('es-UY') : pricing.toFixed(2)}`
              )}
            </Button>

            {/* Security Notice */}
            <div className="text-center">
              <p className="text-xs text-zinc-400">
                Tus datos están protegidos con encriptación de 256-bit
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

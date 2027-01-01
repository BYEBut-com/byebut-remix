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
      <div className="min-h-screen flex items-center justify-center bg-[var(--le-paper)]">
        <div className="text-center p-8">
          <Loader2 className="w-12 h-12 animate-spin text-[var(--le-vermilion)] mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-[var(--le-ink)] mb-2">Cargando...</h1>
          <p className="text-[var(--le-muted)]">Un momento por favor</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--le-paper)] py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center text-[var(--le-muted)] hover:text-[var(--le-ink)] mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Volver al inicio
          </Link>
          <h1 className="text-3xl font-bold text-[var(--le-ink)] mb-2 font-editorial">
            {trialExpired ? 'Reactivar Suscripción' : 'Checkout'}
          </h1>
          <p className="text-[var(--le-muted)]">
            {trialExpired
              ? 'Tu trial ha expirado. Suscríbete para continuar disfrutando de ByeBut'
              : `Completa tu suscripción a ByeBut ${planDisplayName}`}
          </p>
        </div>

        {/* Trial Expired Banner */}
        {trialExpired && (
          <div className="bg-[var(--le-vermilion-soft)] border border-[var(--le-vermilion)]/25 rounded-lg p-4 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[var(--le-vermilion)] flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm text-[var(--le-ink)]">
                <strong>Tu trial ha expirado</strong>. Suscríbete ahora para continuar accediendo a
                todas las funciones Premium.
              </p>
            </div>
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-8">
          {/* Plan Summary */}
          <div className="bg-[var(--le-card)] rounded-xl border border-[var(--le-rule)] shadow-sm p-6">
            <h2 className="text-xl font-semibold text-[var(--le-ink)] mb-4 font-editorial">
              Resumen del Plan
            </h2>

            <div className="space-y-4">
              <div className="flex justify-between items-center py-3 border-b border-[var(--le-rule)]">
                <span className="text-[var(--le-muted)]">Plan</span>
                <span className="font-semibold text-[var(--le-ink)]">{planDisplayName}</span>
              </div>

              <div className="flex justify-between items-center py-3 border-b border-[var(--le-rule)]">
                <span className="text-[var(--le-muted)]">Ciclo de facturación</span>
                <span className="font-semibold text-[var(--le-ink)]">
                  {billingCycle === 'annual' ? 'Anual' : 'Mensual'}
                </span>
              </div>

              <div className="flex justify-between items-center py-3 border-b border-[var(--le-rule)]">
                <span className="text-[var(--le-muted)]">Moneda</span>
                <span className="font-semibold text-[var(--le-ink)]">{currency}</span>
              </div>

              <div className="flex justify-between items-center py-3">
                <span className="text-[var(--le-muted)]">Total</span>
                <span className="text-2xl font-bold text-[var(--le-ink)]">
                  {currency === 'UYU'
                    ? `$ ${pricing.toLocaleString('es-UY')}`
                    : `$${pricing.toFixed(2)}`}
                  <span className="text-sm font-normal text-[var(--le-muted)] ml-1.5">
                    {currency}
                  </span>
                </span>
              </div>

              {billingCycle === 'annual' && (
                <div className="bg-[var(--le-vermilion-soft)] rounded-lg p-3 mt-4">
                  <p className="text-sm text-[var(--le-ink)]">
                    Ahorrás {planConfig.annualSavingsPct}% con el plan anual
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Payment Form */}
          <div className="space-y-6">
            {/* Email Input */}
            <div className="bg-[var(--le-card)] rounded-xl border border-[var(--le-rule)] shadow-sm p-6">
              <label
                htmlFor="checkout-email"
                className="block text-sm font-medium text-[var(--le-ink)] mb-2"
              >
                Email
              </label>
              <input
                id="checkout-email"
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                className="w-full px-3 py-2 border border-[var(--le-rule)] rounded-lg focus:ring-2 focus:ring-[var(--le-vermilion)] focus:border-transparent bg-[var(--le-card)] text-[var(--le-ink)]"
                placeholder="tu@email.com"
              />
            </div>

            {/* Payment Method Selection */}
            <div className="bg-[var(--le-card)] rounded-xl border border-[var(--le-rule)] shadow-sm p-6">
              <h3 className="text-lg font-semibold text-[var(--le-ink)] mb-4 font-editorial">
                Método de Pago
              </h3>

              <div className="space-y-4">
                {/* Mercado Pago Option (Primary / Uruguay) */}
                <div
                  className={`border rounded-lg p-4 hover:border-[var(--le-vermilion)] cursor-pointer transition-colors ${
                    paymentProvider === 'mercadopago'
                      ? 'border-[var(--le-vermilion)] bg-[var(--le-vermilion-soft)]'
                      : 'border-[var(--le-rule)]'
                  }`}
                  onClick={() => setPaymentProvider('mercadopago')}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-8 bg-[var(--le-vermilion)] rounded flex items-center justify-center">
                        <span className="text-white text-xs font-bold">MP</span>
                      </div>
                      <div>
                        <p className="font-medium text-[var(--le-ink)]">Mercado Pago (Uruguay)</p>
                        <p className="text-sm text-[var(--le-muted)]">
                          Tarjeta de crédito, débito, dinero en cuenta (UYU)
                        </p>
                      </div>
                    </div>
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentProvider === 'mercadopago'}
                      onChange={() => setPaymentProvider('mercadopago')}
                      className="text-[var(--le-vermilion)]"
                    />
                  </div>
                </div>

                {/* dLocal Option */}
                <div
                  className={`border rounded-lg p-4 hover:border-[var(--le-vermilion)] cursor-pointer transition-colors ${
                    paymentProvider === 'dlocal'
                      ? 'border-[var(--le-vermilion)] bg-[var(--le-vermilion-soft)]'
                      : 'border-[var(--le-rule)]'
                  }`}
                  onClick={() => setPaymentProvider('dlocal')}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-8 bg-[var(--le-vermilion)] rounded flex items-center justify-center">
                        <span className="text-white text-xs font-bold">dL</span>
                      </div>
                      <div>
                        <p className="font-medium text-[var(--le-ink)]">dLocal</p>
                        <p className="text-sm text-[var(--le-muted)]">
                          Tarjeta de crédito, débito, Abitab, Redpagos
                        </p>
                      </div>
                    </div>
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentProvider === 'dlocal'}
                      onChange={() => setPaymentProvider('dlocal')}
                      className="text-[var(--le-vermilion)]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Error Display */}
            {error && (
              <div className="bg-[var(--le-vermilion-soft)] border border-[var(--le-vermilion)]/25 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-[var(--le-vermilion)] flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm text-[var(--le-ink)]">{error}</p>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <Button
              onClick={handleCheckout}
              disabled={loading || !userEmail}
              className="w-full bg-[var(--le-vermilion)] hover:bg-[var(--le-vermilion-hover)] text-white"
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
              <p className="text-xs text-[var(--le-muted)]">
                Pago seguro procesado por Mercado Pago
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

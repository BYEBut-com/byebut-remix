'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FAMILY_PRICING, CORPORATE_TIERS, getCorporateTier } from '@/lib/lib/pricing';

export default function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentData, setPaymentData] = useState<any>(null);
  
  // Parse URL params
  const plan = searchParams.get('plan') || 'family-premium';
  const billingCycle = searchParams.get('cycle') || 'annual';
  const seats = parseInt(searchParams.get('seats') || '10');
  const segment = searchParams.get('segment') || 'family';

  useEffect(() => {
    // Fetch payment config from backend
    const fetchPaymentConfig = async () => {
      if (segment === 'family' && plan !== 'family-premium') {
        setError('Este plan no tiene checkout disponible. Elegí Premium Familiar para continuar.');
        setPaymentData(null);
        return;
      }

      try {
        const response = await fetch('/api/payments/config');
        const config = await response.json();
        
        if (!config.configured) {
          setError('El sistema de pagos no está configurado. Contacta a soporte.');
          return;
        }
        
        // Calculate pricing based on plan
        let amount = 0;
        let currency = 'USD';
        let description = '';
        
        if (segment === 'family') {
          const familyPlan = plan === 'basic' ? FAMILY_PRICING.basic : FAMILY_PRICING.premium;
          amount = billingCycle === 'annual' ? familyPlan.annualUSD : familyPlan.monthlyUSD;
          description = `ByeBut ${plan === 'basic' ? 'Basic' : 'Premium'} - ${billingCycle}`;
        } else if (segment === 'enterprise') {
          const tier = getCorporateTier(seats);
          amount = billingCycle === 'annual' ? tier.annualPerSeatUSD * seats : tier.monthlyPerSeatUSD * seats;
          description = `ByeBut Enterprise ${tier.label} - ${seats} seats - ${billingCycle}`;
        } else if (segment === 'school') {
          // School pricing logic
          amount = 25 * seats; // $25/student/year (simplified)
          description = `ByeBut Schools - ${seats} students`;
        }
        
        setPaymentData({
          amount,
          currency,
          description,
          plan,
          billingCycle,
          seats,
          segment,
          publicKey: config.publicKey
        });
      } catch (err) {
        setError('Error al cargar configuración de pagos');
        console.error('Payment config error:', err);
      }
    };
    
    fetchPaymentConfig();
  }, [plan, billingCycle, seats, segment]);

  const handlePayment = async () => {
    if (!paymentData) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const isFamilyPremium = segment === 'family' && plan === 'family-premium';
      const response = await fetch(isFamilyPremium ? '/api/checkout' : '/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(isFamilyPremium
          ? {
              planId: 'family-premium',
              billingCycle,
              currency: paymentData.currency,
              payerEmail: 'user@example.com',
            }
          : {
              items: [{
                title: paymentData.description,
                quantity: 1,
                unitPrice: paymentData.amount,
                currencyId: paymentData.currency,
              }],
              payerEmail: 'user@example.com',
              externalReference: `BB-${segment}-${plan}-${Date.now()}`,
            }),
      });
      
      const data = await response.json();
      
      const checkoutUrl = data.checkout_url || data.order?.init_point;
      if ((data.success || isFamilyPremium) && checkoutUrl) {
        window.location.href = checkoutUrl;
      } else {
        setError('Error al crear el pago. Por favor intenta nuevamente.');
      }
    } catch (err) {
      setError('Error al procesar el pago. Por favor intenta nuevamente.');
      console.error('Payment error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-lg shadow-lg max-w-md">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Error</h1>
          <p className="text-gray-600 mb-6">{error}</p>
          <button
            onClick={() => router.push('/')}
            className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700"
          >
            Volver al Inicio
          </button>
        </div>
      </div>
    );
  }

  if (!paymentData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-600">Cargando configuración de pagos...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">
            Checkout - {paymentData.description}
          </h1>
          
          <div className="bg-gray-50 rounded-lg p-6 mb-6">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <div className="text-sm text-gray-600 mb-1">Plan</div>
                <div className="text-lg font-semibold text-gray-900">{paymentData.plan}</div>
              </div>
              <div>
                <div className="text-sm text-gray-600 mb-1">Billing Cycle</div>
                <div className="text-lg font-semibold text-gray-900">{paymentData.billingCycle}</div>
              </div>
              {segment === 'enterprise' && (
                <>
                  <div>
                    <div className="text-sm text-gray-600 mb-1">Seats</div>
                    <div className="text-lg font-semibold text-gray-900">{paymentData.seats}</div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-600 mb-1">Tier</div>
                    <div className="text-lg font-semibold text-gray-900">{getCorporateTier(paymentData.seats).label}</div>
                  </div>
                </>
              )}
            </div>
          </div>
          
          <div className="bg-indigo-50 rounded-lg p-6 mb-6">
            <div className="text-sm text-indigo-700 mb-1">Total a Pagar</div>
            <div className="text-4xl font-bold text-indigo-900">
              {paymentData.currency} ${paymentData.amount.toLocaleString()}
            </div>
          </div>
          
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
            <div className="flex items-start">
              <svg className="w-6 h-6 text-yellow-600 mr-3 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.532-3L16.5 6a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2v4a2 2 0 0 0 2 2h2a2 2 0 0 0 2 2v2a2 2 0 0 0 2-2h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="text-sm text-yellow-800">
                <strong>Modo Sandbox:</strong> Este es un entorno de prueba. No se realizará ningún cargo real.
                Serás redirigido a Mercado Pago para completar el pago.
              </div>
            </div>
          </div>
          
          <button
            onClick={handlePayment}
            disabled={loading}
            className="w-full bg-indigo-600 text-white py-4 rounded-lg font-semibold hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Procesando...' : 'Continuar a Mercado Pago'}
          </button>
          
          <button
            onClick={() => router.back()}
            className="w-full mt-4 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}

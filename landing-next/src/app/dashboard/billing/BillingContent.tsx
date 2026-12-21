'use client';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/contexts/auth-store';
import { authenticatedFetch } from '@/lib/api';
import {
  CreditCard,
  Check,
  AlertCircle,
  ArrowRight,
  FileText,
  Calendar,
  X,
  Coins,
} from 'lucide-react';
import { Button } from '@/components/ui';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useConfirm } from '@/components/ui/confirm-dialog';
import InvoiceGenerator from '@/components/payment/InvoiceGenerator';

import { FAMILY_PRICING, FREE_LIMITS } from '@/lib/pricing';

interface SubscriptionStatus {
  plan: string;
  deviceCount: number;
  trialStatus?: {
    isActive: boolean;
    daysRemaining?: number;
  };
  subscriptionId: string;
}

export default function BillingContent() {
  const { isAuthenticated, session } = useAuthStore();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [subscriptionLoading, setSubscriptionLoading] = useState(true);
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus | null>(null);

  // Pago con $BYE (circuito cerrado — sin comisión de pasarela)
  const [byeAvailable, setByeAvailable] = useState<number | null>(null);
  const [byeTier, setByeTier] = useState<'basic' | 'premium'>('premium');
  const [byeCycle, setByeCycle] = useState<'monthly' | 'annual'>('monthly');
  const [byeQuote, setByeQuote] = useState<{
    amount_bye: number;
    cost_usd: number;
    bye_per_usd: number;
  } | null>(null);
  const [payingBye, setPayingBye] = useState(false);

  const autoCheckout = searchParams?.get('autoCheckout') === 'true';
  // Plan a cobrar en el checkout: 'family-basic' o 'family-premium' (default premium).
  const checkoutPlanId =
    searchParams?.get('plan') === 'family-basic' ? 'family-basic' : 'family-premium';

  // Fetch subscription status from backend
  useEffect(() => {
    if (isAuthenticated) {
      fetchSubscriptionStatus();
      // Balance $BYE disponible (best effort — si falla, el panel muestra "—")
      authenticatedFetch('/api/v1/tokens/balance', { method: 'GET' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (typeof data?.available_bye === 'number') setByeAvailable(data.available_bye);
        })
        .catch(() => {});
    }
  }, [isAuthenticated]);

  // Preseleccionar tier según ?plan= de la URL
  useEffect(() => {
    setByeTier(checkoutPlanId === 'family-basic' ? 'basic' : 'premium');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutPlanId]);

  // Cotización $BYE para el tier/ciclo elegidos
  useEffect(() => {
    if (!isAuthenticated) return;
    authenticatedFetch(
      `/api/v1/layer2/subscription/quote?plan_tier=${byeTier}&billing_cycle=${byeCycle}`,
      { method: 'GET' }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.amount_bye === 'number') setByeQuote(data);
      })
      .catch(() => {});
  }, [isAuthenticated, byeTier, byeCycle]);

  const fetchSubscriptionStatus = async () => {
    setSubscriptionLoading(true);
    try {
      const response = await authenticatedFetch('/api/v1/subscriptions/status', {
        method: 'GET',
      });

      if (response.ok) {
        const data = await response.json();
        setSubscriptionStatus(data);
      }
    } catch (error) {
      console.error('Error fetching subscription status:', error);
    } finally {
      setSubscriptionLoading(false);
    }
  };

  const handleUpgrade = async (billingCycle: 'annual' | 'monthly' = 'annual') => {
    setLoading(true);
    try {
      // Get authentication token from Supabase session if present (otherwise uses httpOnly cookie)
      const accessToken = session?.access_token;

      // Call checkout API route
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          planId: checkoutPlanId,
          billingCycle,
          currency: 'USD',
        }),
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
        throw new Error('No se recibió URL de checkout de Mercado Pago');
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

  const handlePayWithBye = async () => {
    setPayingBye(true);
    try {
      const res = await authenticatedFetch('/api/v1/layer2/subscription/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan_tier: byeTier, billing_cycle: byeCycle }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data?.error === 'INSUFFICIENT_BALANCE' || res.status === 400) {
          toast({
            title: 'Saldo $BYE insuficiente',
            description: `Necesitás ${data?.required ?? byeQuote?.amount_bye ?? '?'} $BYE. Cargá en tu billetera.`,
            variant: 'destructive',
          });
        } else {
          toast({
            title: 'Error al pagar con $BYE',
            description: data?.message || data?.error || `HTTP ${res.status}`,
            variant: 'destructive',
          });
        }
        setPayingBye(false);
        return;
      }

      toast({
        title: '¡Plan pagado con $BYE!',
        description: `Se debitaron ${data.amount_bye} $BYE. Tu plan está activo.`,
      });
      await fetchSubscriptionStatus();
      // Refrescar balance
      authenticatedFetch('/api/v1/tokens/balance', { method: 'GET' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (typeof d?.available_bye === 'number') setByeAvailable(d.available_bye);
        })
        .catch(() => {});
    } catch (error) {
      console.error('BYE payment error:', error);
      toast({
        title: 'Error de conexión',
        description: 'Verificá tu conexión a internet',
        variant: 'destructive',
      });
    } finally {
      setPayingBye(false);
    }
  };

  const handleChangePlan = async (newBillingCycle: 'annual' | 'monthly') => {
    if (!subscriptionStatus?.subscriptionId) {
      toast({
        title: 'Error',
        description: 'No se encontró suscripción activa',
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);
    try {
      const accessToken = session?.access_token;

      const response = await fetch('/api/payments/change-family-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          subscriptionId: subscriptionStatus.subscriptionId,
          newBillingCycle,
          enableProrating: true,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast({
          title: 'Error al cambiar plan',
          description: data.message || 'Contactá soporte',
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      toast({
        title: 'Plan actualizado',
        description: `Tu plan ha sido cambiado a ${newBillingCycle === 'annual' ? 'anual' : 'mensual'}`,
      });

      // Reload subscription status
      await fetchSubscriptionStatus();
    } catch (error) {
      console.error('Change plan error:', error);
      toast({
        title: 'Error de conexión',
        description: 'Verificá tu conexión a internet',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const confirm = useConfirm();

  const handleCancelSubscription = async () => {
    if (!subscriptionStatus?.subscriptionId) {
      toast({
        title: 'Error',
        description: 'No se encontró suscripción activa',
        variant: 'destructive',
      });
      return;
    }

    const confirmed = await confirm({
      title: '¿Estás seguro de que quieres cancelar tu suscripción?',
      message: 'Perderás acceso a las funciones Premium al final del ciclo actual.',
      confirmLabel: 'Sí, cancelar',
      cancelLabel: 'Volver',
      destructive: true,
    });

    if (!confirmed) return;

    setLoading(true);
    try {
      const accessToken = session?.access_token;

      const response = await fetch('/api/payments/cancel-subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          subscriptionId: subscriptionStatus.subscriptionId,
          reason: 'Cliente solicitó cancelación',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast({
          title: 'Error al cancelar suscripción',
          description: data.message || 'Contactá soporte',
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      toast({
        title: 'Suscripción cancelada',
        description: 'Tu suscripción se cancelará al final del ciclo actual',
      });

      // Reload subscription status
      await fetchSubscriptionStatus();
    } catch (error) {
      console.error('Cancel subscription error:', error);
      toast({
        title: 'Error de conexión',
        description: 'Verificá tu conexión a internet',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (autoCheckout && isAuthenticated) {
      // Básico arranca en ciclo mensual (precio anunciado $/mes); Premium mantiene anual.
      handleUpgrade(checkoutPlanId === 'family-basic' ? 'monthly' : 'annual');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCheckout, isAuthenticated, checkoutPlanId]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para acceder a la suscripción</p>
          <Link href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }

  const plans = [
    {
      id: 'free',
      name: 'Plan Free',
      price: '$0',
      period: 'para siempre',
      features: [
        `${FREE_LIMITS.maxDevices} dispositivo protegido`,
        `${FREE_LIMITS.historyDays} días de historial`,
        `${FREE_LIMITS.maxSchedules} horario o curfew activo`,
        'Reportes semanales automáticos',
        'Filtrado básico de contenidos',
      ],
      current: subscriptionStatus?.plan === 'free' || !subscriptionStatus,
      popular: false,
      cta: 'Plan actual',
    },
    {
      id: 'annual',
      name: 'Premium Anual',
      price: `$${FAMILY_PRICING.premium.annualMonthlyEquivUSD}`,
      period: '/mes',
      billingDesc: `$${FAMILY_PRICING.premium.annualUSD}/año · Ahorrás ${FAMILY_PRICING.premium.annualSavingsPct}%`,
      features: [
        'Dispositivos ilimitados',
        'Historial de actividad completo',
        'Reglas y horarios ilimitados',
        'Reportes diarios detallados',
        '7 días de prueba gratis con Mercado Pago',
        'Filtrado inteligente en tiempo real',
        'Soporte prioritario',
      ],
      current: subscriptionStatus?.plan === 'premium-annual',
      popular: true,
      badge: 'RECOMENDADO · MEJOR VALOR',
      cta: 'Probar 7 días gratis con Mercado Pago',
    },
    {
      id: 'monthly',
      name: 'Premium Mensual',
      price: `$${FAMILY_PRICING.premium.monthlyUSD}`,
      period: '/mes',
      billingDesc: 'Sin compromiso anual, cancelá cuando quieras',
      features: [
        'Dispositivos ilimitados',
        'Historial completo',
        'Horarios y reglas sin límite',
        'Reportes diarios automáticos',
        '7 días de prueba gratis',
        'Cancelación en 1 clic',
      ],
      current: subscriptionStatus?.plan === 'premium-monthly',
      popular: false,
      cta: 'Elegir plan mensual',
    },
  ];

  const currentPlan = plans.find((p) => p.current);

  return (
    <div className="min-h-screen bg-[#0B0F19] py-8">
      <div className="max-w-6xl mx-auto px-4">
        <div className="mb-8">
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold text-slate-100">Suscripción</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Billing
            </span>
          </div>
          <p className="text-slate-400">Elige el plan que mejor se adapte a tu familia</p>
        </div>

        {/* Current Plan Alert */}
        {!subscriptionLoading && subscriptionStatus && (
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 mb-8 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-blue-400" />
            <div>
              <p className="font-medium text-blue-200">
                Plan actual: {currentPlan?.name || 'Free'}
                {subscriptionStatus.trialStatus?.isActive &&
                  ` · Trial (${subscriptionStatus.trialStatus.daysRemaining} días restantes)`}
              </p>
              <p className="text-sm text-blue-300/80">
                {subscriptionStatus.deviceCount} dispositivo
                {subscriptionStatus.deviceCount !== 1 ? 's' : ''} registrado
                {subscriptionStatus.deviceCount !== 1 ? 's' : ''}
                {currentPlan?.id === 'free' && ' · Actualiza para desbloquear todas las funciones.'}
              </p>
            </div>
          </div>
        )}

        {/* Plans Grid */}
        <div className="grid md:grid-cols-3 gap-6 mb-8">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`bg-[#151B2E] rounded-xl shadow-sm p-6 border-2 ${
                plan.popular ? 'border-blue-500 relative' : 'border-white/[0.08]'
              }`}
            >
              {plan.popular && (
                <div className="absolute -top-3 left-1/2 transform -translate-x-1/2">
                  <span className="bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full">
                    MÁS POPULAR
                  </span>
                </div>
              )}

              <h3 className="text-xl font-bold text-slate-100 mb-2">{plan.name}</h3>
              <div className="mb-6">
                <span className="text-3xl font-bold text-slate-100">{plan.price}</span>
                <span className="text-slate-500">{plan.period}</span>
              </div>

              <ul className="space-y-3 mb-6">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <Check className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <span className="text-sm text-slate-400">{feature}</span>
                  </li>
                ))}
              </ul>

              {plan.current ? (
                <Button variant="outline" className="w-full" disabled>
                  Plan actual
                </Button>
              ) : subscriptionStatus?.plan !== 'free' &&
                (plan.id === 'annual' || plan.id === 'monthly') ? (
                <Button
                  className="w-full"
                  variant="default"
                  onClick={() => handleChangePlan(plan.id === 'annual' ? 'annual' : 'monthly')}
                  disabled={loading}
                >
                  {loading ? (
                    'Cambiando plan...'
                  ) : (
                    <>
                      Cambiar a {plan.id === 'annual' ? 'Anual' : 'Mensual'}
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>
              ) : (
                <Button
                  className="w-full"
                  variant={plan.popular ? 'glow' : 'default'}
                  onClick={() => handleUpgrade(plan.id === 'annual' ? 'annual' : 'monthly')}
                  disabled={loading}
                >
                  {loading ? (
                    'Conectando con Mercado Pago...'
                  ) : (
                    <>
                      {plan.cta}
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>
              )}
            </div>
          ))}
        </div>

        {/* Payment Methods — las tarjetas se tokenizan con Mercado Pago durante el checkout;
            en suscripciones activas MP administra la tarjeta del preapproval. */}
        <div className="bg-[#151B2E] rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-xl font-semibold text-slate-100 mb-4">Métodos de pago</h2>
          {subscriptionStatus?.plan && subscriptionStatus.plan !== 'free' ? (
            <div className="flex items-center gap-3 border border-white/[0.08] rounded-lg p-4">
              <CreditCard className="w-8 h-8 text-emerald-500" />
              <div>
                <p className="text-sm font-medium text-slate-200">
                  Tarjeta administrada por Mercado Pago
                </p>
                <p className="text-xs text-slate-500">
                  Tu suscripción se cobra con la tarjeta registrada en Mercado Pago. Para cambiarla,
                  contactá a soporte.
                </p>
              </div>
            </div>
          ) : (
            <div className="border-2 border-dashed border-white/[0.15] rounded-lg p-8 text-center">
              <CreditCard className="w-12 h-12 text-slate-400 mx-auto mb-4" />
              <p className="text-slate-400 mb-2">Todavía no tenés una tarjeta registrada</p>
              <p className="text-xs text-slate-500 mb-4">
                Al suscribirte a Premium registrás tu tarjeta de forma segura con Mercado Pago.
              </p>
              <Button variant="outline" onClick={() => handleUpgrade('annual')} disabled={loading}>
                Suscribirse con Mercado Pago
              </Button>
            </div>
          )}
        </div>

        {/* Pagar con $BYE — circuito cerrado, sin comisión de pasarela */}
        <div className="bg-[#151B2E] rounded-xl shadow-sm p-6 mb-6 border border-cyan-500/30">
          <div className="flex items-center gap-2 mb-1">
            <Coins className="w-5 h-5 text-cyan-400" />
            <h2 className="text-xl font-semibold text-slate-100">Pagar con $BYE</h2>
          </div>
          <p className="text-sm text-slate-400 mb-4">
            Usá tus $BYE para pagar el plan sin comisión de Mercado Pago. Tu saldo disponible:{' '}
            <span className="font-mono text-cyan-300">
              {byeAvailable != null ? `${byeAvailable.toLocaleString()} $BYE` : '—'}
            </span>
            {byeAvailable == null && (
              <>
                {' '}
                <Link href="/dashboard/wallet" className="text-cyan-400 hover:underline">
                  Cargar $BYE
                </Link>
              </>
            )}
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <select
              value={byeTier}
              onChange={(e) => setByeTier(e.target.value as 'basic' | 'premium')}
              className="bg-[#0B0F19] border border-white/[0.12] rounded-lg px-3 py-2.5 text-sm text-slate-200"
              aria-label="Plan"
            >
              <option value="basic">Básico</option>
              <option value="premium">Premium</option>
            </select>
            <select
              value={byeCycle}
              onChange={(e) => setByeCycle(e.target.value as 'monthly' | 'annual')}
              className="bg-[#0B0F19] border border-white/[0.12] rounded-lg px-3 py-2.5 text-sm text-slate-200"
              aria-label="Ciclo de facturación"
            >
              <option value="monthly">Mensual</option>
              <option value="annual">Anual</option>
            </select>
            <div className="col-span-2 flex items-center justify-between rounded-lg bg-[#0B0F19] border border-white/[0.08] px-3 py-2.5">
              <span className="text-xs text-slate-400">Costo</span>
              <span className="text-sm font-mono text-slate-200">
                {byeQuote ? `${byeQuote.amount_bye.toLocaleString()} $BYE` : '…'}
                {byeQuote && (
                  <span className="text-slate-500 text-xs"> (USD {byeQuote.cost_usd})</span>
                )}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Button
              className="flex-1"
              variant="glow"
              onClick={handlePayWithBye}
              disabled={payingBye || byeQuote == null}
            >
              {payingBye ? 'Procesando…' : 'Pagar suscripción con $BYE'}
            </Button>
            <Link
              href="/dashboard/wallet"
              className="text-center text-xs text-cyan-400 hover:underline px-2 py-2"
            >
              ¿Sin saldo? Cargá $BYE
            </Link>
          </div>
        </div>

        {/* Cancel Subscription */}
        {subscriptionStatus?.plan !== 'free' && (
          <div className="bg-[#151B2E] rounded-xl shadow-sm p-6 mb-6 border border-red-200">
            <h2 className="text-xl font-semibold text-slate-100 mb-4">Cancelar suscripción</h2>
            <p className="text-slate-400 mb-4">
              Tu suscripción se cancelará al final del ciclo actual. Podrás seguir usando las
              funciones Premium hasta esa fecha.
            </p>
            <Button variant="destructive" onClick={handleCancelSubscription} disabled={loading}>
              {loading ? 'Procesando...' : 'Cancelar suscripción'}
            </Button>
          </div>
        )}

        {/* Billing History */}
        <div className="bg-[#151B2E] rounded-xl shadow-sm p-6">
          <h2 className="text-xl font-semibold text-slate-100 mb-4">Historial de facturación</h2>
          <InvoiceGenerator userId={session?.user?.id} />
        </div>
      </div>
    </div>
  );
}

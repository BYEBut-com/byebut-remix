'use client';

import { useState } from 'react';
import { Check, Shield, Zap, Sparkles } from 'lucide-react';
import { FAMILY_PRICING, FREE_LIMITS } from '@/lib/lib/pricing';

type PlanChoice = 'annual' | 'monthly' | 'lifetime';

interface OnboardingPaywallProps {
  /** Se llama cuando el usuario elige un plan pago y quiere proceder al checkout */
  onUpgrade: (plan: PlanChoice) => void;
  /** Se llama cuando el usuario elige continuar con free */
  onSkip: () => void;
}

/**
 * OnboardingPaywall
 *
 * Se muestra como paso final del onboarding, después del aha moment.
 * El usuario ya configuró su familia, conectó dispositivo, puso reglas y vio el tutorial.
 * Ahora sabe qué hace ByeBut. Este es el momento de la oferta.
 *
 * Doctrina:
 * - Copy = problema resuelto, no "desbloqueá Pro"
 * - Anual como default (mejor LTV)
 * - Lifetime opcional (sube conversión 15-25%)
 * - Dismiss posible → free con techo
 */
export default function OnboardingPaywall({ onUpgrade, onSkip }: OnboardingPaywallProps) {
  const [selected, setSelected] = useState<PlanChoice>('annual');

  const plans: {
    id: PlanChoice;
    name: string;
    price: string;
    detail: string;
    badge: string | null;
    perMonth: string | null;
  }[] = [
    {
      id: 'annual',
      name: 'Anual',
      price: `$${FAMILY_PRICING.premium.annualUSD}`,
      detail: '/año',
      badge: 'Mejor valor',
      perMonth: `$${FAMILY_PRICING.premium.annualMonthlyEquivUSD}/mes`,
    },
    {
      id: 'monthly',
      name: 'Mensual',
      price: `$${FAMILY_PRICING.premium.monthlyUSD}`,
      detail: '/mes',
      badge: null,
      perMonth: null,
    },
    {
      id: 'lifetime',
      name: 'Para siempre',
      price: `$${FAMILY_PRICING.lifetime.oneTimeUSD}`,
      detail: 'pago único',
      badge: 'Sin renovación',
      perMonth: null,
    },
  ];

  const benefits = [
    'Dispositivos ilimitados para toda la familia',
    'Historial completo — no solo los últimos 7 días',
    'Horarios personalizados para cada hijo',
    'Reportes diarios de actividad',
    'Filtrado avanzado de contenido',
    'Pausa y reanudación remota',
    'Soporte prioritario',
  ];

  return (
    <div className="text-center">
      {/* Header — celebración + oferta */}
      <div className="mb-8">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-orange-100 dark:bg-orange-900/30">
          <Sparkles className="h-8 w-8 text-orange-600 dark:text-orange-400" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
          Todo listo. ¿Querés seguir sin límites?
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Tu familia ya está protegida. El plan Premium quita los techos para que no tengas que
          pensar en eso.
        </p>
      </div>

      {/* Plan selector — 3 opciones */}
      <div className="mx-auto mb-6 grid max-w-lg grid-cols-3 gap-3">
        {plans.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => setSelected(plan.id)}
            className={`relative flex flex-col items-center rounded-xl border-2 p-4 transition-all duration-200 ${
              selected === plan.id
                ? 'border-orange-500 bg-orange-50 shadow-md dark:border-orange-400 dark:bg-orange-900/20'
                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600'
            }`}
          >
            {plan.badge && (
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-orange-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                {plan.badge}
              </span>
            )}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {plan.name}
            </span>
            <span className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
              {plan.price}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{plan.detail}</span>
            {plan.perMonth && (
              <span className="mt-1 text-[11px] text-orange-600 dark:text-orange-400">
                {plan.perMonth}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Lo que se desbloquea */}
      <div className="mx-auto mb-6 max-w-md rounded-xl border border-slate-200 bg-slate-50 p-5 text-left dark:border-slate-700 dark:bg-slate-800/50">
        <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
          Con Premium, quitás todos los techos:
        </h3>
        <ul className="space-y-2">
          {benefits.map((b) => (
            <li
              key={b}
              className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-400"
            >
              <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-orange-500" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Trial note (solo para annual/monthly) */}
      {selected !== 'lifetime' && (
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          Los primeros 7 días son gratis. Cancelá en cualquier momento.
        </p>
      )}

      {/* CTA principal */}
      <button
        type="button"
        onClick={() => onUpgrade(selected)}
        className="mb-3 w-full rounded-xl bg-orange-500 px-8 py-3.5 text-base font-semibold text-white shadow-lg shadow-orange-500/20 transition-all hover:bg-orange-600 hover:-translate-y-0.5 active:translate-y-0"
      >
        {selected === 'lifetime'
          ? `Activar Premium · $${FAMILY_PRICING.lifetime.oneTimeUSD}`
          : 'Probar 7 días gratis'}
      </button>

      {/* Dismiss — no agresivo */}
      <button
        type="button"
        onClick={onSkip}
        className="w-full py-2.5 text-sm text-slate-500 transition-colors hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300"
      >
        Seguir con el plan Free ({FREE_LIMITS.maxDevices} dispositivo, {FREE_LIMITS.historyDays}{' '}
        días de historial)
      </button>

      {/* Trust indicators */}
      <div className="mt-5 flex items-center justify-center gap-5 border-t border-slate-200 pt-4 dark:border-slate-700">
        <span className="flex items-center gap-1.5 text-xs text-slate-400">
          <Shield className="h-3.5 w-3.5" />
          Cancela cuando quieras
        </span>
        <span className="flex items-center gap-1.5 text-xs text-slate-400">
          <Zap className="h-3.5 w-3.5" />
          Activación instantánea
        </span>
      </div>
    </div>
  );
}

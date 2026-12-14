'use client';

import Link from 'next/link';
import { Clock, Sparkles } from 'lucide-react';
import { useSubscription } from '@/hooks/useSubscription';

/**
 * Banner de ciclo de vida de suscripción — soft paywall.
 *
 * - Trial vigente: muestra días restantes + CTA de upgrade.
 * - Trial vencido (la fila subscriptions quedó status='expired'/plan='free'
 *   pero conserva trial_ends_at en el pasado): banner persistente de
 *   reactivación. Los datos del usuario quedan intactos — solo se
 *   restringen los módulos pagos (ModulePaywall) y las features premium.
 * - Sin trialEndsAt (free puro o pago activo): no renderiza nada.
 */
export default function TrialBanner() {
  const { subscription, isLoading } = useSubscription();

  if (isLoading || subscription.plan === 'admin') return null;

  const trialEndsAt = subscription.trialEndsAt;
  if (!trialEndsAt) return null;

  const endsAt = new Date(trialEndsAt).getTime();
  if (Number.isNaN(endsAt)) return null;

  const now = Date.now();
  const daysLeft = Math.ceil((endsAt - now) / (1000 * 60 * 60 * 24));
  const isTrialActive = subscription.hasActiveSubscription && daysLeft > 0;
  // Solo trials que cayeron a free — un ex-pago cancelado conserva plan pago
  // y no debe ver "tu prueba venció".
  const isFreeLikePlan =
    !subscription.plan || subscription.plan === 'free' || subscription.plan.startsWith('trial');
  const isTrialExpired = !subscription.hasActiveSubscription && daysLeft <= 0 && isFreeLikePlan;

  if (!isTrialActive && !isTrialExpired) return null;

  if (isTrialActive) {
    return (
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] px-4 py-3">
        <div className="flex items-center gap-2 text-amber-300 text-sm font-medium">
          <Clock className="w-4 h-4 shrink-0" />
          {daysLeft === 1
            ? 'Tu período de prueba vence mañana'
            : `Te quedan ${daysLeft} días de prueba`}
        </div>
        <p className="text-xs text-slate-400 sm:flex-1">
          Después vas a pasar al plan gratuito. Suscribite ahora y no perdés acceso.
        </p>
        <Link
          href="/dashboard/billing"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/90 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Ver planes
        </Link>
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
      <div className="flex items-center gap-2 text-slate-200 text-sm font-medium">
        <Clock className="w-4 h-4 shrink-0 text-slate-400" />
        Tu período de prueba venció
      </div>
      <p className="text-xs text-slate-400 sm:flex-1">
        Tu cuenta sigue activa en el plan gratuito — tus datos están seguros. Reactivá un plan para
        volver a tener acceso completo.
      </p>
      <Link
        href="/dashboard/billing"
        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/90 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors shrink-0"
      >
        <Sparkles className="w-3.5 h-3.5" />
        Reactivar plan
      </Link>
    </div>
  );
}

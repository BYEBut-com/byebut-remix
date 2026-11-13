import { FAMILY_PRICING } from '@byebut/pricing';

export type BillingCycle = 'monthly' | 'annual';

export interface ResolvedPlan {
  planKey: keyof typeof FAMILY_PRICING;
  amountUSD: number;
  interval: BillingCycle;
  displayName: string;
}

/**
 * Resuelve el plan y su precio SIEMPRE del lado del servidor.
 * El cliente solo puede elegir planId/billingCycle — nunca el monto.
 *
 * Acepta:
 * - IDs canónicos de FAMILY_PRICING ('premium', 'basic', 'free')
 * - Aliases legacy del frontend: 'family-monthly', 'family-annual',
 *   'monthly', 'annual', 'family-premium'
 *
 * NOTA: no existe plan "lifetime" — nunca fue parte del modelo de pagos.
 */
export function resolvePlan(
  planId: unknown,
  billingCycle?: unknown
): ResolvedPlan | null {
  const rawId = typeof planId === 'string' ? planId : 'family-premium';

  // Aliases que además implican el ciclo de facturación
  const cycleAliases: Record<string, BillingCycle> = {
    monthly: 'monthly',
    'family-monthly': 'monthly',
    annual: 'annual',
    'family-annual': 'annual',
  };

  const planKey = (
    rawId in FAMILY_PRICING
      ? rawId
      : rawId === 'family-premium' || rawId === 'premium'
        ? 'premium'
        : undefined
  ) as keyof typeof FAMILY_PRICING | undefined;

  if (!planKey) return null;

  const plan = FAMILY_PRICING[planKey];

  // Plan free: no requiere cobro
  if ('oneTimeUSD' in plan || plan.monthlyUSD === 0) {
    return null;
  }

  const cycle: BillingCycle =
    cycleAliases[rawId] ?? (billingCycle === 'annual' ? 'annual' : 'monthly');

  const amountUSD = cycle === 'annual' ? plan.annualUSD : plan.monthlyUSD;
  return {
    planKey,
    amountUSD,
    interval: cycle,
    displayName:
      planKey === 'premium'
        ? cycle === 'annual'
          ? 'ByeBut Plan Anual Ilimitado'
          : 'ByeBut Plan Mensual'
        : `ByeBut Plan ${String(planKey)}`,
  };
}

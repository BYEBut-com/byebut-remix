/**
 * MediaForge — entitlements de créditos por organización.
 *
 * Decide cuántos créditos MediaForge (1 crédito = 1 imagen ó 1s de video,
 * ver docs/decisions/2026-12-08-pricing-mediaforge.md) puede consumir cada
 * API key `bb_*` de la org, en función de su suscripción API activa.
 *
 * Reglas (MVP honesto):
 *   - Sin suscripción API activa → FREE_CREDITS/mes (trial self-serve).
 *   - Con data_analytics_subscriptions service_type 'api' activa
 *     (SKU DATA_PRICING.apiAccess $200/mes, checkout en
 *     /api/v1/tasacion-keys/checkout) → credits del plan 'pro'
 *     (MEDIAFORGE_PRICING.pro.monthlyCredits).
 *
 * Los planes standalone de MEDIAFORGE_PRICING (starter/pro/studio $29-299)
 * tienen checkout propio en routes/tasacionKeys.ts (/mediaforge/checkout|
 * subscription|cancel, external_reference `mfsub_`, webhook MP
 * handlePreapprovalEvent) y persisten en organizations.settings.mediaforge.
 * Este servicio es el único punto a tocar para mapear plan →
 * monthly_credit_limit.
 */

import { MEDIAFORGE_PRICING } from '@byebut/pricing';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';

/** Créditos/mes para orgs sin suscripción API paga (trial de evaluación). */
export const MEDIAFORGE_FREE_CREDITS = 50;

/**
 * ¿La org tiene una suscripción API (service_type 'api') activa?
 * Es la misma fila que mide trackMediaForgeUsage en routes/mediaForge.ts.
 */
export async function orgHasActiveApiSubscription(organizationId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('service_type', 'api')
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();

  if (error) {
    logger.warn('[MediaForgeEntitlements] subscription lookup failed', {
      organizationId,
      error: error.message,
    });
    return false;
  }
  return Boolean(data?.id);
}

/** Plan MediaForge standalone persistido en organizations.settings.mediaforge. */
export type MediaforgePlanId = 'starter' | 'pro' | 'studio';

interface OrgMediaforgeSettings {
  plan?: string;
  status?: string;
  external_reference?: string;
  updated_at?: string;
}

/**
 * Lee organizations.settings->mediaforge. Devuelve el plan solo si está
 * 'active' y es un plan válido de MEDIAFORGE_PRICING.
 */
async function activeMediaforgePlan(organizationId: string): Promise<MediaforgePlanId | null> {
  const { data, error } = await supabaseAdmin
    .from('organizations')
    .select('settings')
    .eq('id', organizationId)
    .maybeSingle();

  if (error || !data) return null;
  const mf = (data.settings as Record<string, unknown> | null)?.mediaforge as
    OrgMediaforgeSettings | undefined;
  if (mf?.status !== 'active') return null;
  const plan = mf.plan;
  if (plan === 'starter' || plan === 'pro' || plan === 'studio') return plan;
  return null;
}

/**
 * Persiste/baja el plan MediaForge de la org en organizations.settings.
 * Merge sobre settings existente (no pisa otras keys del JSONB).
 * Lo llama el webhook MP (rama mfsub_) y el cancel self-serve.
 */
export async function setOrgMediaforgePlan(
  organizationId: string,
  plan: MediaforgePlanId | null
): Promise<void> {
  const { data: org, error: readError } = await supabaseAdmin
    .from('organizations')
    .select('settings')
    .eq('id', organizationId)
    .maybeSingle();
  if (readError || !org) {
    logger.warn('[MediaForgeEntitlements] org not found for plan update', {
      organizationId,
      error: readError?.message,
    });
    return;
  }

  const settings = { ...((org.settings as Record<string, unknown> | null) ?? {}) };
  if (plan === null) {
    delete settings.mediaforge;
  } else {
    settings.mediaforge = {
      plan,
      status: 'active',
      updated_at: new Date().toISOString(),
    };
  }

  const { error } = await supabaseAdmin
    .from('organizations')
    .update({ settings, updated_at: new Date().toISOString() })
    .eq('id', organizationId);
  if (error) {
    logger.warn('[MediaForgeEntitlements] failed to persist mediaforge plan', {
      organizationId,
      plan,
      error: error.message,
    });
  }
}

/** Alias semántico para el camino de cancelación (webhook + self-serve). */
export async function clearOrgMediaforgePlan(organizationId: string): Promise<void> {
  await setOrgMediaforgePlan(organizationId, null);
}

/**
 * monthly_credit_limit que le corresponde a una key nueva de la org.
 * Prioridad: plan MediaForge standalone activo > suscripción API
 * (apiAccess $200 → cuota pro) > trial free.
 */
export async function mediaforgeCreditLimitForOrg(organizationId: string): Promise<number> {
  const plan = await activeMediaforgePlan(organizationId);
  if (plan) {
    const credits = MEDIAFORGE_PRICING.plans[plan]?.monthlyCredits;
    // monthlyCredits es number|null en el tipo (plan 'enterprise' = null =
    // ilimitado); los planes self-serve siempre tienen número.
    if (typeof credits === 'number' && credits > 0) return credits;
  }

  const hasApiSub = await orgHasActiveApiSubscription(organizationId);
  return hasApiSub
    ? (MEDIAFORGE_PRICING.plans.pro.monthlyCredits ?? MEDIAFORGE_FREE_CREDITS)
    : MEDIAFORGE_FREE_CREDITS;
}

/**
 * Re-sincroniza monthly_credit_limit de TODAS las keys activas de la org
 * según su estado de suscripción actual. Llamar al activar/cancelar la
 * suscripción API (webhook MP + cancel self-serve) y al emitir keys nuevas
 * queda cubierto por mediaforgeCreditLimitForOrg en el INSERT.
 *
 * Nunca toca credits_used_this_month: el consumo del ciclo sigue valiendo.
 */
export async function syncOrgMediaforgeCreditLimits(organizationId: string): Promise<number> {
  const limit = await mediaforgeCreditLimitForOrg(organizationId);
  const { error, count } = await supabaseAdmin
    .from('api_keys')
    .update({ monthly_credit_limit: limit })
    .eq('organization_id', organizationId)
    .eq('is_active', true);

  if (error) {
    logger.warn('[MediaForgeEntitlements] credit limit sync failed', {
      organizationId,
      error: error.message,
    });
    return 0;
  }
  logger.info('[MediaForgeEntitlements] credit limits synced', {
    organizationId,
    monthly_credit_limit: limit,
    keys_updated: count ?? null,
  });
  return limit;
}

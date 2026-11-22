/**
 * FactCheck Key Service — provisión de API keys (self-serve y webhook MP).
 *
 * Única vía para crear/revocar keys: Express → admin API del sidecar
 * (:8087) → registro de ownership en Supabase (factcheck_key_owners).
 * Usado por routes/factcheckKeys.ts (self-serve) y el webhook de
 * Mercado Pago (auto-activación de suscripciones fcsub_*).
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';

const SIDECAR_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';
const ADMIN_KEY = process.env.BYEBUT_FACTCHECK_ADMIN_KEY || '';

export const FC_SUB_PREFIX = 'fcsub_';
export const FC_PLANS = new Set(['free', 'pro', 'business', 'enterprise', 'credits']);

// ─── Créditos pay-per-use (O2) ──────────────────────────────────────────────
// Prefijo de external_reference para compras únicas de packs de créditos.
// Distinto de fcsub_* (suscripciones recurrentes) y cca-* (licencias).
export const FC_CRED_PREFIX = 'fccred_';

export interface CreditPack {
  id: string;
  credits: number;
  priceUsd: number;
  title: string;
}

/**
 * Catálogo server-side de packs de créditos. El cliente NUNCA elige
 * cantidad/precio — solo el pack id. Precios en USD (misma convención que
 * fcsub_*). Override completo vía BYEBUT_FC_CREDIT_PACKS (JSON array).
 */
const DEFAULT_CREDIT_PACKS: CreditPack[] = [
  { id: 'starter', credits: 500, priceUsd: 10, title: 'FactCheck Credits — 500' },
  { id: 'growth', credits: 2500, priceUsd: 40, title: 'FactCheck Credits — 2.500' },
  { id: 'scale', credits: 10000, priceUsd: 120, title: 'FactCheck Credits — 10.000' },
];

export function creditPacks(): CreditPack[] {
  const raw = process.env.BYEBUT_FC_CREDIT_PACKS;
  if (!raw) return DEFAULT_CREDIT_PACKS;
  try {
    const parsed = JSON.parse(raw) as CreditPack[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CREDIT_PACKS;
  } catch {
    return DEFAULT_CREDIT_PACKS;
  }
}

export function getCreditPack(packId: string): CreditPack | null {
  return creditPacks().find((p) => p.id === packId) ?? null;
}

/** Parse `fccred_<packId>_<userId>_<rand>` → { pack, userId } o null. */
export function parseFccredRef(
  ref: string | null | undefined
): { pack: string; userId: string } | null {
  if (!ref || !ref.startsWith(FC_CRED_PREFIX)) return null;
  const parts = ref.slice(FC_CRED_PREFIX.length).split('_');
  if (parts.length < 3) return null;
  const pack = parts[0]!;
  const rand = parts[parts.length - 1]!;
  const userId = parts.slice(1, -1).join('_');
  if (!getCreditPack(pack) || !userId || !rand) return null;
  return { pack, userId };
}

/**
 * Devuelve la key 'credits' activa del usuario, provisionándola si no
 * existe. Los packs de créditos se acreditan SIEMPRE a la wallet de esta
 * key — separada de las keys de suscripción (pro/business) para que el
 * cobro por uso no contamine el límite diario del plan.
 */
export async function getOrProvisionCreditsKey(
  userId: string
): Promise<{ key: string } | { error: string }> {
  const { data: existing } = await supabaseAdmin
    .from('factcheck_key_owners')
    .select('api_key')
    .eq('user_id', userId)
    .eq('plan', 'credits')
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();
  if (existing?.api_key) return { key: existing.api_key };

  const prov = await provisionFactCheckKey({ userId, plan: 'credits', source: 'webhook' });
  if ('error' in prov) return prov;
  return { key: prov.key };
}

export function factCheckAdminConfigured(): boolean {
  return ADMIN_KEY.length > 0;
}

/** Parse `fcsub_<plan>_<userId>_<rand>` → { plan, userId } o null. */
export function parseFcsubRef(
  ref: string | null | undefined
): { plan: string; userId: string } | null {
  if (!ref || !ref.startsWith(FC_SUB_PREFIX)) return null;
  // fcsub_pro_<uuid>_<rand8> — userId es un UUID (con guiones), tomamos
  // plan = segundo segmento y userId = todo menos el último segmento.
  const parts = ref.slice(FC_SUB_PREFIX.length).split('_');
  if (parts.length < 3) return null;
  const plan = parts[0]!;
  const rand = parts[parts.length - 1]!;
  const userId = parts.slice(1, -1).join('_');
  if (!FC_PLANS.has(plan) || !userId || !rand) return null;
  return { plan, userId };
}

async function sidecarAdmin(
  method: 'POST' | 'DELETE',
  path: string,
  body?: unknown
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const res = await fetch(`${SIDECAR_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ADMIN_KEY}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

/**
 * Reporta un evento de billing al sidecar (fc_subscriptions) para medir el
 * embudo de conversión en /api/v1/factcheck/metrics. Best-effort fire-and-
 * forget: nunca rompe el flujo de pago si el sidecar no responde.
 * event: 'checkout' | 'paid' | 'cancelled' | 'refunded'.
 */
export function reportBillingEvent(event: {
  externalReference: string;
  event:
    | 'checkout'
    | 'paid'
    | 'cancelled'
    | 'refunded'
    | 'credits_checkout'
    | 'credits_purchase'
    | 'credits_refunded';
  plan?: string;
  apiKey?: string;
  paymentId?: string;
  amount?: number;
  currency?: string;
  payerEmail?: string;
  /** Créditos del pack (solo eventos credits_*). */
  credits?: number;
}): void {
  if (!factCheckAdminConfigured()) return;
  void fetch(`${SIDECAR_URL}/api/v1/factcheck/admin/billing-events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ADMIN_KEY}`,
    },
    body: JSON.stringify({
      external_reference: event.externalReference,
      event: event.event,
      plan: event.plan,
      api_key: event.apiKey,
      payment_id: event.paymentId,
      amount: event.amount,
      currency: event.currency,
      payer_email: event.payerEmail,
      credits: event.credits,
    }),
  })
    .then((res) => {
      if (!res.ok) {
        logger.warn('[FactCheckKeyService] billing-event rejected', {
          status: res.status,
          event: event.event,
        });
      }
    })
    .catch((err) => {
      logger.warn('[FactCheckKeyService] billing-event failed', {
        error: err instanceof Error ? err.message : String(err),
        event: event.event,
      });
    });
}

export interface ProvisionResult {
  key: string;
  plan: string;
  alreadyProvisioned: boolean;
}

/**
 * Provisiona una key para el usuario si no tiene una activa del mismo plan.
 * Idempotente: si ya existe, devuelve la key existente enmascarada=false flag.
 */
export async function provisionFactCheckKey(params: {
  userId: string;
  plan: string;
  source: 'self_serve' | 'webhook';
}): Promise<ProvisionResult | { error: string }> {
  const { userId, plan, source } = params;
  if (!FC_PLANS.has(plan)) return { error: `invalid_plan:${plan}` };
  if (!factCheckAdminConfigured()) return { error: 'admin_not_configured' };

  // Idempotencia: una key activa por usuario+plan.
  const { data: existing } = await supabaseAdmin
    .from('factcheck_key_owners')
    .select('api_key, plan')
    .eq('user_id', userId)
    .eq('plan', plan)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();

  if (existing?.api_key) {
    return { key: existing.api_key, plan, alreadyProvisioned: true };
  }

  const upstream = await sidecarAdmin('POST', '/api/v1/factcheck/admin/keys', { plan });
  if (!upstream.ok) {
    logger.error('[FactCheckKeyService] sidecar create failed', {
      status: upstream.status,
      source,
    });
    return { error: 'sidecar_unavailable' };
  }
  const key = (upstream.data as { key?: string })?.key;
  if (!key) return { error: 'bad_sidecar_response' };

  const { error: dbError } = await supabaseAdmin.from('factcheck_key_owners').insert({
    user_id: userId,
    api_key: key,
    plan,
    status: 'active',
  });
  if (dbError) {
    logger.error('[FactCheckKeyService] ownership insert failed', {
      error: dbError.message,
      source,
    });
  }

  logger.info('[FactCheckKeyService] key provisioned', { userId, plan, source });
  return { key, plan, alreadyProvisioned: false };
}

/** Revoca todas las keys activas de un usuario para un plan (refund/cancel). */
export async function revokeFactCheckKeysForPlan(params: {
  userId: string;
  plan: string;
  reason: string;
}): Promise<number> {
  const { userId, plan, reason } = params;
  const { data: rows } = await supabaseAdmin
    .from('factcheck_key_owners')
    .select('api_key')
    .eq('user_id', userId)
    .eq('plan', plan)
    .eq('status', 'active');

  let revoked = 0;
  for (const row of rows ?? []) {
    if (factCheckAdminConfigured()) {
      const upstream = await sidecarAdmin(
        'DELETE',
        `/api/v1/factcheck/admin/keys/${encodeURIComponent(row.api_key)}`
      );
      if (!upstream.ok) {
        logger.warn('[FactCheckKeyService] sidecar revoke failed', {
          status: upstream.status,
          plan,
          reason,
        });
      }
    }
    await supabaseAdmin
      .from('factcheck_key_owners')
      .update({ status: 'revoked', revoked_at: new Date().toISOString() })
      .eq('api_key', row.api_key);
    revoked++;
  }
  if (revoked > 0) {
    logger.info('[FactCheckKeyService] keys revoked', { userId, plan, reason, revoked });
  }
  return revoked;
}

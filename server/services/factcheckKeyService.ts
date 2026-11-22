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
export const FC_PLANS = new Set(['free', 'pro', 'business', 'enterprise']);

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

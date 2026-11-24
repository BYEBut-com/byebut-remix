/**
 * FactCheck API Keys — self-serve issuance for authenticated users.
 *
 * Flow: user → POST /api/v1/factcheck-keys {plan} → Express proxies to the
 * rust-prediction-sidecar admin API (:8087 /api/v1/factcheck/admin/keys)
 * using BYEBUT_FACTCHECK_ADMIN_KEY, then records ownership in Supabase
 * (factcheck_key_owners) for billing/support.
 *
 * Plans:
 *   free      — 10 req/día, self-serve inmediato (lead-gen).
 *   pro / business / enterprise — requieren FACTCHECK_SELF_SERVE_PAID=on
 *               o checkout vía /api/payments/*; mientras tanto 402.
 *
 * Env:
 *   BYEBUT_FACTCHECK_ADMIN_KEY   — bearer del admin API del sidecar.
 *   FACTCHECK_SELF_SERVE_PAID=on — habilita emisión self-serve de planes pagos.
 */

import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const SIDECAR_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';
const ADMIN_KEY = process.env.BYEBUT_FACTCHECK_ADMIN_KEY || '';
const PAID_SELF_SERVE = process.env.FACTCHECK_SELF_SERVE_PAID === 'on';
const VALID_PLANS = new Set(['free', 'pro', 'business', 'enterprise']);
const PAID_PLANS = new Set(['pro', 'business', 'enterprise']);

function adminConfigured(): boolean {
  return ADMIN_KEY.length > 0;
}

async function sidecarAdmin(
  method: 'POST' | 'GET' | 'DELETE',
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

/** POST /api/v1/factcheck-keys — emite una API key para el usuario. */
router.post('/', async (req: AuthenticatedRequest, res: Response) => {
  if (!adminConfigured()) {
    return res.status(503).json({
      error: 'factcheck_keys_unavailable',
      message: 'Emisión de keys no configurada (falta BYEBUT_FACTCHECK_ADMIN_KEY).',
    });
  }

  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const plan = typeof req.body?.plan === 'string' ? req.body.plan : 'free';
  if (!VALID_PLANS.has(plan)) {
    return res.status(400).json({ error: `plan inválido: ${plan}` });
  }

  if (PAID_PLANS.has(plan) && !PAID_SELF_SERVE) {
    return res.status(402).json({
      error: 'checkout_required',
      message:
        `El plan "${plan}" requiere suscripción activa. ` +
        'Contactanos para activarlo o usá el plan free (10 req/día).',
      pricing: {
        pro: '$49/mes — 1000 req/día',
        business: '$299/mes — volumen alto',
        enterprise: 'a convenir — ilimitado',
      },
    });
  }

  try {
    const upstream = await sidecarAdmin('POST', '/api/v1/factcheck/admin/keys', { plan });
    if (!upstream.ok) {
      logger.error('[FactCheckKeys] sidecar create failed', { status: upstream.status });
      return res.status(502).json({ error: 'key_service_unavailable' });
    }
    const key = (upstream.data as { key?: string })?.key;
    if (!key) return res.status(502).json({ error: 'key_service_bad_response' });

    const { error: dbError } = await supabaseAdmin.from('factcheck_key_owners').insert({
      user_id: userId,
      api_key: key,
      plan,
      status: 'active',
    });
    if (dbError) {
      // La key existe y es válida en el sidecar; el registro de ownership
      // falló — logueamos y devolvemos igual (no bloqueamos el signup).
      logger.error('[FactCheckKeys] ownership insert failed', { error: dbError.message });
    }

    return res.status(201).json({
      success: true,
      api_key: key,
      plan,
      usage_url: `${SIDECAR_URL}/api/v1/factcheck/usage`,
      docs: 'GET /api/v1/factcheck (self-docs en el sidecar)',
      note: 'Guardá esta key — se muestra una sola vez.',
    });
  } catch (err) {
    logger.error('[FactCheckKeys] create error', { error: err });
    return res.status(502).json({ error: 'key_service_unreachable' });
  }
});

/** GET /api/v1/factcheck-keys — lista las keys activas del usuario. */
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const { data, error } = await supabaseAdmin
    .from('factcheck_key_owners')
    .select('id, api_key, plan, status, created_at')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (error) {
    logger.error('[FactCheckKeys] list error', { error: error.message });
    return res.status(500).json({ error: 'list_failed' });
  }

  // Mostramos la key enmascarada — el raw se pide por /reveal (owner only).
  const keys = (data ?? []).map((row) => ({
    id: row.id,
    api_key: `${row.api_key.slice(0, 10)}…${row.api_key.slice(-4)}`,
    plan: row.plan,
    status: row.status,
    created_at: row.created_at,
  }));

  return res.json({ success: true, count: keys.length, keys });
});

/**
 * GET /api/v1/factcheck-keys/reveal — devuelve las keys CRUDAS del dueño.
 *
 * Necesario para keys provisionadas por webhook post-pago: el usuario pagó
 * pero nunca vio la clave (el POST de emisión solo corre para plan free o
 * self-serve pago, y el GET de listado las enmascara). Solo el owner
 * autenticado puede revelarlas; queda auditado en logs.
 */
router.get('/reveal', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const { data, error } = await supabaseAdmin
    .from('factcheck_key_owners')
    .select('id, api_key, plan, status, created_at')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (error) {
    logger.error('[FactCheckKeys] reveal error', { error: error.message });
    return res.status(500).json({ error: 'reveal_failed' });
  }

  logger.info('[FactCheckKeys] keys revealed to owner', {
    userId,
    count: data?.length ?? 0,
  });
  return res.json({ success: true, keys: data ?? [] });
});

/** DELETE /api/v1/factcheck-keys/:key — revoca una key del usuario. */
router.delete('/:key', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const key = Array.isArray(req.params.key) ? req.params.key[0] : req.params.key;
  if (!key) return res.status(400).json({ error: 'key required' });

  const { data: owned } = await supabaseAdmin
    .from('factcheck_key_owners')
    .select('api_key')
    .eq('user_id', userId)
    .eq('api_key', key)
    .eq('status', 'active')
    .maybeSingle();

  if (!owned) return res.status(404).json({ error: 'key_not_found' });

  if (adminConfigured()) {
    const upstream = await sidecarAdmin(
      'DELETE',
      `/api/v1/factcheck/admin/keys/${encodeURIComponent(key)}`
    );
    if (!upstream.ok) {
      logger.warn('[FactCheckKeys] sidecar revoke failed', { status: upstream.status });
    }
  }

  await supabaseAdmin
    .from('factcheck_key_owners')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .eq('api_key', key);

  return res.json({ success: true, revoked: true });
});

/**
 * GET /api/v1/factcheck-keys/credits/wallet — saldo de créditos del usuario.
 *
 * Resuelve la key 'credits' activa del usuario (factcheck_key_owners) y
 * proxea al wallet del sidecar. El usuario nunca manipula la API key cruda.
 * Si no tiene key de créditos todavía → balance 0 + has_key:false (el pack
 * se compra vía /api/v1/factcheck/billing/credits/checkout).
 */
router.get('/credits/wallet', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const { data: owned } = await supabaseAdmin
    .from('factcheck_key_owners')
    .select('api_key')
    .eq('user_id', userId)
    .eq('plan', 'credits')
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();

  if (!owned?.api_key) {
    return res.json({
      success: true,
      has_key: false,
      credits_balance: 0,
      message: 'Todavía no tenés una wallet de créditos. Comprá un pack para activarla.',
    });
  }

  try {
    const upstream = await fetch(`${SIDECAR_URL}/api/v1/factcheck/wallet`, {
      headers: { Authorization: `Bearer ${owned.api_key}` },
    });
    const wallet = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
    if (!upstream.ok || !wallet) {
      return res.status(502).json({ error: 'wallet_unavailable' });
    }
    // Solo exponemos campos seguros — nunca la api_key completa.
    return res.json({
      success: true,
      has_key: true,
      credits_balance: wallet.credits_balance ?? 0,
      low_balance: wallet.low_balance ?? false,
      negative_balance: wallet.negative_balance ?? false,
      credits_per_claim: wallet.credits_per_claim ?? null,
      policy: wallet.policy ?? null,
      recent_ledger: Array.isArray(wallet.ledger) ? wallet.ledger.slice(0, 10) : [],
    });
  } catch (err) {
    logger.error('[FactCheckKeys] wallet proxy error', { error: err });
    return res.status(502).json({ error: 'wallet_unreachable' });
  }
});

export default router;

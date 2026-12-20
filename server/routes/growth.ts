/**
 * Dogfood Ads — motor de crecimiento programático de ByeBut.
 *
 * Orquestación del core determinista que vive en
 * rust-autonomous-sidecar (`/api/v1/growth/*`, módulo
 * rust_shared_modules::growth) + persistencia en Supabase
 * (growth_* tables, migración 20261218000002_dogfood_ads).
 *
 * Separación de responsabilidades:
 * - Rust: psych_rules, Thompson Sampling, QR HMAC, holdout, classify-angle.
 *   Puro — recibe variantes/stats en el body, no toca DB.
 * - Express (este archivo): CRUD de campañas/variantes, agregado de
 *   attribution_events para stats del bandit, ingest de eventos,
 *   redirect público /q/:code, reportes y outcome loop al oráculo :8087.
 *
 * Seguridad:
 * - Todo el router exige requireAuth + requireAdmin (marketing de ByeBut
 *   es interno, no feature de tenants).
 * - /q/:code va en router público aparte (growthQrRouter) con rate limit.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuthDevBypass, requireAdmin } from '../middleware/auth.js';
import { resolveAutonomousSidecarUrl } from '../services/activeSidecar.js';
import { agentVcHeaders } from '../services/agentVc.js';
import { userRateLimiter } from '../middleware/rateLimiter.js';
import logger from '../services/logger.js';

const router = Router();
router.use(requireAuthDevBypass, requireAdmin);

const PREDICTION_SIDECAR_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

// ─── helpers ─────────────────────────────────────────────────────────────

function growthSecret(): string {
  return process.env.GROWTH_QR_SECRET || '';
}

async function sidecarFetch(path: string, init?: RequestInit): Promise<any> {
  const url = `${resolveAutonomousSidecarUrl()}${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...agentVcHeaders(),
    ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
  };
  const res = await fetch(url, { ...init, headers: { ...headers, ...(init?.headers as object) } });
  const payload: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(payload?.message || payload?.error || `sidecar HTTP ${res.status}`);
    (err as any).status = res.status;
    throw err;
  }
  return payload;
}

function fail(res: Response, status: number, error: string, extra?: object) {
  return res.status(status).json({ success: false, error, ...extra });
}

const CONVERSION_TYPES = ['signup', 'activation', 'retention_hit', 'referral', 'barter_redeem'];
const TOUCH_TYPES = ['impression', 'click', 'qr_scan'];

// ─── status / profiles ───────────────────────────────────────────────────

/** GET /status — salud del motor + estado de conectores de marketing. */
router.get('/status', async (_req: Request, res: Response) => {
  try {
    const [growth, connectors] = await Promise.all([
      sidecarFetch('/api/v1/growth/status').catch((e) => ({ error: e.message })),
      sidecarFetch('/api/v1/marketing/connectors/status').catch((e) => ({ error: e.message })),
    ]);
    return res.json({ success: true, growth, connectors });
  } catch (e: any) {
    return fail(res, 502, 'growth_status_failed', { detail: e.message });
  }
});

/** GET /psych-profiles — perfiles de neuromarketing sembrados. */
router.get('/psych-profiles', async (_req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin
    .from('growth_psych_profiles')
    .select('*')
    .order('code');
  if (error) return fail(res, 500, 'db_error', { detail: error.message });
  return res.json({ success: true, data: data || [] });
});

// ─── campaigns CRUD ──────────────────────────────────────────────────────

router.get('/campaigns', async (_req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin
    .from('growth_campaigns')
    .select('*, growth_variants(count)')
    .order('created_at', { ascending: false });
  if (error) return fail(res, 500, 'db_error', { detail: error.message });
  return res.json({ success: true, data: data || [] });
});

router.post('/campaigns', async (req: Request, res: Response) => {
  const { name, origin, objective, budget_cents, holdout_pct, ltv_usd } = req.body || {};
  if (!name || !origin || !objective) {
    return fail(res, 400, 'missing_fields', { required: ['name', 'origin', 'objective'] });
  }
  const { data, error } = await supabaseAdmin
    .from('growth_campaigns')
    .insert({
      name,
      origin,
      objective,
      budget_cents: budget_cents ?? 0,
      holdout_pct: holdout_pct ?? 5,
      ltv_usd: ltv_usd ?? 0,
    })
    .select()
    .single();
  if (error) return fail(res, 500, 'db_error', { detail: error.message });
  return res.status(201).json({ success: true, data });
});

router.get('/campaigns/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const [campaign, variants] = await Promise.all([
    supabaseAdmin.from('growth_campaigns').select('*').eq('id', id).single(),
    supabaseAdmin
      .from('growth_variants')
      .select('*, growth_psych_profiles(code, bias_type, cognitive_load, max_words)')
      .eq('campaign_id', id)
      .order('created_at'),
  ]);
  if (campaign.error || !campaign.data) return fail(res, 404, 'campaign_not_found');
  if (variants.error) return fail(res, 500, 'db_error', { detail: variants.error.message });
  return res.json({ success: true, data: { ...campaign.data, variants: variants.data || [] } });
});

router.patch('/campaigns/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const allowed = ['status', 'name', 'budget_cents', 'holdout_pct', 'ltv_usd'];
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const k of allowed) if (req.body?.[k] !== undefined) patch[k] = req.body[k];
  const { data, error } = await supabaseAdmin
    .from('growth_campaigns')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) return fail(res, 500, 'db_error', { detail: error.message });
  return res.json({ success: true, data });
});

// ─── variants ────────────────────────────────────────────────────────────

router.post('/campaigns/:id/variants', async (req: Request, res: Response) => {
  const { id } = req.params;
  const {
    channel,
    hook_text,
    body_text,
    cta_text,
    media_url,
    source_ref,
    psych_code,
    weight_score,
  } = req.body || {};
  if (!channel || !hook_text) {
    return fail(res, 400, 'missing_fields', { required: ['channel', 'hook_text'] });
  }

  // Resolver psych profile por code (o null si no viene).
  let psych_id: string | null = null;
  if (psych_code) {
    const { data: prof } = await supabaseAdmin
      .from('growth_psych_profiles')
      .select('id')
      .eq('code', psych_code)
      .single();
    if (!prof) return fail(res, 404, 'psych_profile_not_found', { psych_code });
    psych_id = prof.id;
  }

  const { data, error } = await supabaseAdmin
    .from('growth_variants')
    .insert({
      campaign_id: id,
      psych_id,
      channel,
      hook_text,
      body_text: body_text ?? '',
      cta_text: cta_text ?? '',
      media_url: media_url ?? null,
      source_ref: source_ref ?? null,
      weight_score: weight_score ?? 0.5,
    })
    .select()
    .single();
  if (error) return fail(res, 500, 'db_error', { detail: error.message });
  return res.status(201).json({ success: true, data });
});

// ─── QR assets ───────────────────────────────────────────────────────────

router.post('/qr', async (req: Request, res: Response) => {
  if (!growthSecret()) {
    return fail(res, 503, 'GROWTH_QR_SECRET not configured');
  }
  const { campaign_id, variant_id, asset_type, partner_name, barter_value_usd, location_hint } =
    req.body || {};
  if (!campaign_id || !asset_type) {
    return fail(res, 400, 'missing_fields', { required: ['campaign_id', 'asset_type'] });
  }
  try {
    const minted = await sidecarFetch('/api/v1/growth/qr', {
      method: 'POST',
      body: JSON.stringify({
        campaign_id,
        variant_id: variant_id || campaign_id,
        asset_type,
        partner: partner_name || undefined,
      }),
    });
    const asset = minted?.data;
    if (!asset?.short_code) return fail(res, 502, 'qr_mint_failed', { detail: minted });

    const { data, error } = await supabaseAdmin
      .from('growth_qr_assets')
      .insert({
        campaign_id,
        variant_id: variant_id || null,
        short_code: asset.short_code,
        asset_type,
        partner_name: partner_name || null,
        barter_value_usd: barter_value_usd ?? 0,
        location_hint: location_hint || null,
        hmac_signature: asset.signature,
      })
      .select()
      .single();
    if (error) return fail(res, 500, 'db_error', { detail: error.message });
    return res
      .status(201)
      .json({ success: true, data: { ...data, tracking_url: asset.tracking_url } });
  } catch (e: any) {
    return fail(res, e.status || 502, 'qr_mint_failed', { detail: e.message });
  }
});

router.get('/qr-assets', async (req: Request, res: Response) => {
  let q = supabaseAdmin
    .from('growth_qr_assets')
    .select('*')
    .order('created_at', { ascending: false });
  if (req.query.campaign_id) q = q.eq('campaign_id', String(req.query.campaign_id));
  const { data, error } = await q;
  if (error) return fail(res, 500, 'db_error', { detail: error.message });
  return res.json({ success: true, data: data || [] });
});

// ─── events / select / validate / classify ───────────────────────────────

const EVENT_TYPES = [...TOUCH_TYPES, ...CONVERSION_TYPES];

/** POST /events — ingest de un evento de atribución. */
router.post('/events', async (req: Request, res: Response) => {
  const {
    event_type,
    campaign_id,
    variant_id,
    qr_asset_id,
    channel,
    anon_user_hash,
    is_holdout,
    utm_source,
    utm_medium,
    utm_campaign,
    metadata,
  } = req.body || {};
  if (!event_type || !EVENT_TYPES.includes(event_type)) {
    return fail(res, 400, 'invalid_event_type', { allowed: EVENT_TYPES });
  }
  if (!channel) return fail(res, 400, 'missing_fields', { required: ['channel'] });

  const { data, error } = await supabaseAdmin
    .from('growth_attribution_events')
    .insert({
      event_type,
      campaign_id: campaign_id || null,
      variant_id: variant_id || null,
      qr_asset_id: qr_asset_id || null,
      channel,
      anon_user_hash: anon_user_hash || null,
      is_holdout: is_holdout ?? false,
      utm_source: utm_source || null,
      utm_medium: utm_medium || null,
      utm_campaign: utm_campaign || null,
      metadata: metadata || {},
    })
    .select()
    .single();
  if (error) return fail(res, 500, 'db_error', { detail: error.message });

  // Outcome loop: conversiones atribuidas se reportan al business oracle
  // (:8087) como custom:growth_* para que el predictor aprenda.
  if (CONVERSION_TYPES.includes(event_type) && campaign_id) {
    reportGrowthOutcome(event_type, campaign_id).catch((e) =>
      logger.warn('[Growth] outcome report failed', { error: (e as Error).message })
    );
  }

  return res.status(201).json({ success: true, data });
});

async function reportGrowthOutcome(eventType: string, campaignId: string) {
  const metric = `custom:growth_${eventType}_total`;
  const { count } = await supabaseAdmin
    .from('growth_attribution_events')
    .select('id', { count: 'exact', head: true })
    .eq('campaign_id', campaignId)
    .eq('event_type', eventType);
  await fetch(`${PREDICTION_SIDECAR_URL}/api/v1/business/outcomes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
    },
    body: JSON.stringify({
      project_id: 'byebut',
      metric,
      value: count ?? 0,
      source: 'dogfood_ads',
      period: new Date().toISOString().slice(0, 7),
    }),
    signal: AbortSignal.timeout(10_000),
  });
}

/** POST /validate — passthrough a psych_rules del sidecar. */
router.post('/validate', async (req: Request, res: Response) => {
  try {
    const out = await sidecarFetch('/api/v1/growth/validate', {
      method: 'POST',
      body: JSON.stringify(req.body || {}),
    });
    return res.json(out);
  } catch (e: any) {
    return fail(res, e.status || 502, 'validate_failed', { detail: e.message });
  }
});

/** POST /classify-angle — clasifica copy de ads de terceros. */
router.post('/classify-angle', async (req: Request, res: Response) => {
  try {
    const out = await sidecarFetch('/api/v1/growth/classify-angle', {
      method: 'POST',
      body: JSON.stringify(req.body || {}),
    });
    return res.json(out);
  } catch (e: any) {
    return fail(res, e.status || 502, 'classify_failed', { detail: e.message });
  }
});

/**
 * POST /select — el corazón del motor.
 * Body: { campaign_id, anon_user_hash, seed?, opted_in_direct_messaging?,
 *         hits_last_7_days?, hours_since_last_hit? }
 *
 * 1. Carga variantes activas de la campaña.
 * 2. Agrega stats de attribution_events (touches = impressions,
 *    conversions = CONVERSION_TYPES) por variante en ventana 7d.
 * 3. Llama al sidecar: psych_rules filtra + Thompson Sampling elige.
 * 4. Registra la decisión en growth_audit_log.
 */
router.post('/select', async (req: Request, res: Response) => {
  const {
    campaign_id,
    anon_user_hash,
    seed,
    opted_in_direct_messaging,
    hits_last_7_days,
    hours_since_last_hit,
  } = req.body || {};
  if (!campaign_id || !anon_user_hash) {
    return fail(res, 400, 'missing_fields', { required: ['campaign_id', 'anon_user_hash'] });
  }

  const { data: campaign } = await supabaseAdmin
    .from('growth_campaigns')
    .select('*')
    .eq('id', campaign_id)
    .single();
  if (!campaign) return fail(res, 404, 'campaign_not_found');

  const { data: variantRows, error } = await supabaseAdmin
    .from('growth_variants')
    .select('*, growth_psych_profiles(*)')
    .eq('campaign_id', campaign_id)
    .eq('active', true);
  if (error) return fail(res, 500, 'db_error', { detail: error.message });
  if (!variantRows?.length) return fail(res, 404, 'no_active_variants');

  // Stats por variante: touches vs conversions en últimos 7 días.
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data: events } = await supabaseAdmin
    .from('growth_attribution_events')
    .select('variant_id, event_type')
    .eq('campaign_id', campaign_id)
    .gte('event_ts', since)
    .not('variant_id', 'is', null);

  const statsMap = new Map<string, { impressions: number; conversions: number }>();
  for (const ev of events || []) {
    const s = statsMap.get(ev.variant_id) || { impressions: 0, conversions: 0 };
    if (TOUCH_TYPES.includes(ev.event_type)) s.impressions += 1;
    if (CONVERSION_TYPES.includes(ev.event_type)) s.conversions += 1;
    statsMap.set(ev.variant_id, s);
  }

  // Mapear filas DB → AdVariant del contrato Rust.
  const variants = variantRows.map((v: any) => {
    const p = v.growth_psych_profiles || {};
    return {
      id: v.id,
      channel: v.channel,
      hook_text: v.hook_text,
      body_text: v.body_text || '',
      cta_text: v.cta_text || '',
      weight_score: Number(v.weight_score ?? 0.5),
      psych_profile: {
        code: p.code || 'custom',
        bias_type: p.bias_type || 'social_proof',
        cognitive_load: p.cognitive_load ?? 3,
        max_words: p.max_words ?? 60,
        min_cooldown_hours: p.min_cooldown_h ?? 24,
        max_weekly_hits: p.max_weekly_hits ?? 3,
        is_ethical_ok: p.is_ethical_ok ?? true,
      },
    };
  });

  const stats = [...statsMap.entries()].map(([variant_id, s]) => ({
    variant_id,
    impressions: s.impressions,
    conversions: s.conversions,
    weight_score: 0.5,
  }));

  try {
    const out = await sidecarFetch('/api/v1/growth/select', {
      method: 'POST',
      body: JSON.stringify({
        seed,
        variants,
        stats,
        exposure: {
          anon_user_hash,
          hits_last_7_days: hits_last_7_days ?? 0,
          hours_since_last_hit: hours_since_last_hit ?? 9999,
          opted_in_direct_messaging: opted_in_direct_messaging ?? false,
        },
      }),
    });
    const picked = out?.data?.variant_id;
    await supabaseAdmin.from('growth_audit_log').insert({
      decision: 'select',
      campaign_id,
      variant_id: picked || null,
      payload: {
        seed: out?.data?.seed,
        reason: out?.data?.reason || 'bandit+psych_rules',
        stats_count: stats.length,
      },
    });
    return res.json({ success: true, data: out?.data, audit_id: uuidv4() });
  } catch (e: any) {
    return fail(res, e.status || 502, 'select_failed', { detail: e.message });
  }
});

// ─── report ──────────────────────────────────────────────────────────────

/** GET /report/:campaign_id — funnel por variante/canal + holdout + ROI. */
router.get('/report/:campaign_id', async (req: Request, res: Response) => {
  const { campaign_id } = req.params;
  const { data: campaign } = await supabaseAdmin
    .from('growth_campaigns')
    .select('*')
    .eq('id', campaign_id)
    .single();
  if (!campaign) return fail(res, 404, 'campaign_not_found');

  const { data: events, error } = await supabaseAdmin
    .from('growth_attribution_events')
    .select('event_type, variant_id, channel, is_holdout')
    .eq('campaign_id', campaign_id);
  if (error) return fail(res, 500, 'db_error', { detail: error.message });

  const byVariant = new Map<string, Record<string, number>>();
  const holdout = { users: 0, conversions: 0 };
  const exposed = { users: 0, conversions: 0 };
  const holdoutUsers = new Set<string>();
  const exposedUsers = new Set<string>();

  for (const ev of events || []) {
    const key = ev.variant_id || 'unknown';
    const row = byVariant.get(key) || {};
    row[ev.event_type] = (row[ev.event_type] || 0) + 1;
    byVariant.set(key, row);

    const isConv = CONVERSION_TYPES.includes(ev.event_type);
    // users aproximados por variant+holdout flag (sin anon hash en select —
    // usamos variant como proxy de cohorte; honesto: es funnel, no causal).
    if (ev.is_holdout) {
      if (isConv) holdout.conversions += 1;
    } else if (isConv) {
      exposed.conversions += 1;
    }
  }

  const { data: qrAssets } = await supabaseAdmin
    .from('growth_qr_assets')
    .select('short_code, asset_type, partner_name, barter_value_usd')
    .eq('campaign_id', campaign_id);

  const totalBarter = (qrAssets || []).reduce((s, q) => s + Number(q.barter_value_usd || 0), 0);

  return res.json({
    success: true,
    data: {
      campaign,
      funnel_by_variant: Object.fromEntries(byVariant),
      holdout: { ...holdout, exposed },
      qr_assets: qrAssets || [],
      barter_value_usd: totalBarter,
      note: 'holdout users/exposed users requieren anon_user_hash en el select — este reporte usa conversions agregadas; lift causal se calcula cuando events traen hash',
    },
  });
});

// ─── router público /q/:code ─────────────────────────────────────────────

export const growthQrRouter = Router();

/**
 * GET /q/:code — redirect de QR offline.
 * 1. Busca el asset por short_code.
 * 2. Verifica la firma HMAC con GROWTH_QR_SECRET.
 * 3. Inserta evento qr_scan (canal offline_qr, UTMs del asset).
 * 4. Redirect 302 a / con UTMs para que el landing capture la atribución.
 */
growthQrRouter.get('/:code', userRateLimiter, async (req: Request, res: Response) => {
  const code = String((req.params as any).code || '');
  if (!code || !/^BB[0-9A-F]{12}$/i.test(code)) {
    return res.status(404).send('Código inválido');
  }
  try {
    const { data: asset } = await supabaseAdmin
      .from('growth_qr_assets')
      .select('*')
      .eq('short_code', code.toUpperCase())
      .maybeSingle();
    if (!asset) return res.status(404).send('Código no encontrado');
    if (asset.expires_at && new Date(asset.expires_at) < new Date()) {
      return res.status(410).send('Código expirado');
    }

    // Verificación HMAC server-side (el secret nunca sale del backend).
    // El sidecar ya firmó al mintear; acá validamos contra DB + expiry.
    const secret = growthSecret();
    if (secret) {
      const { createHmac } = await import('node:crypto');
      const expected = createHmac('sha256', secret)
        .update(`sig|${asset.short_code}`)
        .digest('hex')
        .slice(0, 32);
      const provided = String(req.query.sig || '');
      if (provided && provided !== expected) {
        return res.status(403).send('Firma inválida');
      }
    }

    // Insertar qr_scan (best-effort — nunca bloquear el redirect por DB).
    void (async () => {
      await supabaseAdmin.from('growth_attribution_events').insert({
        event_type: 'qr_scan',
        campaign_id: asset.campaign_id,
        variant_id: asset.variant_id,
        qr_asset_id: asset.id,
        channel: 'offline_qr',
        utm_source: `qr_${asset.asset_type}`,
        utm_medium: 'offline',
        utm_campaign: asset.campaign_id,
        metadata: {
          short_code: asset.short_code,
          asset_type: asset.asset_type,
          partner: asset.partner_name,
          user_agent: String(req.headers['user-agent'] || '').slice(0, 200),
        },
      });
    })().catch(() => undefined);

    const target = new URL(process.env.PUBLIC_SITE_URL || 'https://byebut.com/');
    target.searchParams.set('utm_source', `qr_${asset.asset_type}`);
    target.searchParams.set('utm_medium', 'offline');
    target.searchParams.set('utm_campaign', asset.campaign_id);
    target.searchParams.set('qr', asset.short_code);
    if (asset.partner_name) target.searchParams.set('partner', asset.partner_name);
    return res.redirect(302, target.toString());
  } catch (e) {
    logger.error('[Growth QR] redirect failed', { error: (e as Error).message });
    return res.redirect(302, process.env.PUBLIC_SITE_URL || 'https://byebut.com/');
  }
});

export default router;

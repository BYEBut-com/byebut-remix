/**
 * Motor de Tasación — API keys self-service (JWT de usuario).
 *
 * Emite/revoca/lista claves `bb_*` de la tabla `api_keys` — las MISMAS que
 * consume /api/v1/tasacion (y /api/public/v1/*, /api/v1/mediaforge, etc.:
 * son credenciales org-scoped, no product-scoped). El usuario autenticado
 * administra las keys de las orgs donde es owner/admin.
 *
 * Montado en /api/v1/tasacion-keys por routes/loader.ts.
 * Patrón copiado de carbonOrg.ts (/org/:id/api-keys) + factcheckKeys.ts.
 *
 * Endpoints:
 *   POST   /              - emite key {org_id?, name?, monthly_request_limit?}
 *   GET    /?org_id=      - lista keys enmascaradas de la(s) org(s) admin
 *   DELETE /:keyId?org_id=- revoca una key de la org
 *   POST   /checkout      - checkout MP del plan API (USD/mes, preapproval)
 *   GET    /subscription  - estado de la suscripción API de la(s) org(s)
 *
 * La clave cruda se devuelve UNA sola vez (createApiKey). Default de quota:
 * 1.000 requests/mes (self-serve prudente); el org admin puede emitir quotas
 * custom vía carbon org api-keys o este endpoint con monthly_request_limit.
 */

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { requireAuthDevBypass } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { createApiKey, listApiKeys } from '../services/apiKeys.js';
import {
  createDataApiSubscription,
  createMediaforgePlanSubscription,
  cancelPreapprovalSubscription,
} from '../services/mercadoPago.js';
import { createDataAnalyticsSubscription } from '../services/dataAnalyticsService.js';
import { DATA_PRICING, MEDIAFORGE_PRICING } from '../config/pricing.js';
import {
  mediaforgeCreditLimitForOrg,
  syncOrgMediaforgeCreditLimits,
  clearOrgMediaforgePlan,
} from '../services/mediaforgeEntitlements.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();
router.use(requireAuthDevBypass);

const DEFAULT_MONTHLY_LIMIT = 1000;
const MAX_MONTHLY_LIMIT = 1_000_000;

function readIdempotencyKey(req: Request): string | null {
  const hdr = req.headers['idempotency-key'];
  if (typeof hdr === 'string' && hdr.trim()) return hdr.trim().slice(0, 128);
  const bodyKey = req.body?.idempotency_key;
  if (typeof bodyKey === 'string' && bodyKey.trim()) return bodyKey.trim().slice(0, 128);
  return null;
}

async function acquireCheckoutIdempotency(
  scope: string,
  orgId: string,
  idempotencyKey: string
): Promise<
  | { action: 'acquired' }
  | { action: 'replay'; response: Record<string, unknown> }
  | { action: 'in_progress' }
  | { action: 'unavailable' }
> {
  if (typeof supabaseAdmin.rpc !== 'function') return { action: 'unavailable' };
  const { data, error } = await supabaseAdmin.rpc('checkout_acquire_idempotency_atomic', {
    p_scope: scope,
    p_org_id: orgId,
    p_idempotency_key: idempotencyKey,
  });
  if (error || !data) {
    logger.warn('[TasacionKeys] idempotency acquire RPC failed', { scope, orgId, error });
    return { action: 'unavailable' };
  }
  const obj = data as { action?: string; response?: Record<string, unknown> };
  if (obj.action === 'replay') return { action: 'replay', response: obj.response ?? {} };
  if (obj.action === 'in_progress') return { action: 'in_progress' };
  return { action: 'acquired' };
}

async function completeCheckoutIdempotency(
  scope: string,
  orgId: string,
  idempotencyKey: string,
  status: 'completed' | 'failed',
  externalReference?: string,
  responseJson?: Record<string, unknown>
): Promise<void> {
  if (typeof supabaseAdmin.rpc !== 'function') return;
  const { error } = await supabaseAdmin.rpc('checkout_complete_idempotency_atomic', {
    p_scope: scope,
    p_org_id: orgId,
    p_idempotency_key: idempotencyKey,
    p_status: status,
    p_external_reference: externalReference ?? null,
    p_response_json: responseJson ?? null,
  });
  if (error) {
    logger.warn('[TasacionKeys] idempotency complete RPC failed', { scope, orgId, error });
  }
}

type OrgRole = { id: string; name: string | null; slug: string | null; role: string };

/** Orgs donde el usuario es owner o member owner/admin aceptado. */
async function adminOrgsForUser(userId: string): Promise<OrgRole[]> {
  const [{ data: owned }, { data: memberships }] = await Promise.all([
    supabaseAdmin
      .from('organizations')
      .select('id, name, slug')
      .or(`owner_id.eq.${userId},owner_user_id.eq.${userId}`),
    supabaseAdmin
      .from('organization_members')
      .select('org_id, role, organizations(id, name, slug)')
      .eq('user_id', userId)
      .not('accepted_at', 'is', null)
      .in('role', ['owner', 'admin']),
  ]);

  const orgs: OrgRole[] = (owned ?? []).map((o: any) => ({
    id: o.id,
    name: o.name ?? null,
    slug: o.slug ?? null,
    role: 'owner',
  }));
  const seen = new Set(orgs.map((o) => o.id));
  for (const m of memberships ?? []) {
    // Doble filtro de rol: la query ya pide owner/admin vía .in(), pero si el
    // backend ignorara el filtro no queremos que un 'member' quede admin.
    if (!['owner', 'admin'].includes(m.role)) continue;
    const org = (m as any).organizations;
    if (org && !seen.has(org.id)) {
      seen.add(org.id);
      orgs.push({ id: org.id, name: org.name ?? null, slug: org.slug ?? null, role: m.role });
    }
  }
  return orgs;
}

/**
 * Resuelve la org target: org_id explícito (debe ser admin) o la primera org
 * admin del usuario. Devuelve null + ya respondió el error si no hay acceso.
 */
async function resolveAdminOrg(req: AuthenticatedRequest, res: Response): Promise<OrgRole | null> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }

  const requested =
    typeof req.body?.org_id === 'string'
      ? req.body.org_id
      : typeof req.query?.org_id === 'string'
        ? req.query.org_id
        : null;

  const orgs = await adminOrgsForUser(userId);
  if (requested) {
    const match = orgs.find((o) => o.id === requested);
    if (!match) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Solo owner/admin de la organización puede gestionar sus API keys',
      });
      return null;
    }
    return match;
  }

  if (orgs.length === 0) {
    res.status(404).json({
      error: 'NO_ORGANIZATION',
      message:
        'No tenés una organización donde seas owner/admin. Creá una desde el dashboard para emitir API keys.',
    });
    return null;
  }
  return orgs[0] ?? null;
}

function parseMonthlyLimit(raw: unknown): number | null | 'invalid' {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0 || n > MAX_MONTHLY_LIMIT) return 'invalid';
  return n;
}

/** POST /api/v1/tasacion-keys — emite una API key para el Motor de Tasación. */
router.post('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveAdminOrg(req, res);
    if (!org) return;

    const name =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 120)
        : 'tasacion';
    const limit = parseMonthlyLimit(req.body?.monthly_request_limit);
    if (limit === 'invalid') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `monthly_request_limit debe ser entero positivo (máx ${MAX_MONTHLY_LIMIT}) o null`,
      });
      return;
    }

    // Cuota de requests (self-serve) + cuota de créditos MediaForge según
    // suscripción API de la org (free trial vs plan pago — ver
    // services/mediaforgeEntitlements.ts).
    const creditLimit = await mediaforgeCreditLimitForOrg(org.id);
    const created = await createApiKey(
      org.id,
      name,
      ['read'],
      limit ?? DEFAULT_MONTHLY_LIMIT,
      creditLimit
    );
    logger.info('[TasacionKeys] key issued', { org_id: org.id, name, user_id: req.user?.id });

    res.status(201).json({
      success: true,
      api_key: created,
      organization: { id: org.id, name: org.name, slug: org.slug },
      usage: {
        base_url: '/api/v1/tasacion',
        auth_header: 'X-Tasacion-Key',
        docs: 'GET /api/v1/tasacion/ (catálogo público)',
      },
      note: 'Guardá la clave — se muestra una sola vez. Es una credencial de la organización: sirve para /tasacion y el resto de APIs públicas.',
    });
  } catch (error) {
    logger.error('[TasacionKeys] create failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create API key' });
  }
});

/** GET /api/v1/tasacion-keys — lista keys enmascaradas de las orgs admin. */
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const requested = typeof req.query?.org_id === 'string' ? req.query.org_id : null;
    const orgs = await adminOrgsForUser(userId);
    const targets = requested ? orgs.filter((o) => o.id === requested) : orgs;

    if (requested && targets.length === 0) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Sin acceso de admin a esa organización',
      });
      return;
    }

    const groups = await Promise.all(
      targets.map(async (org) => ({
        organization: { id: org.id, name: org.name, slug: org.slug },
        api_keys: await listApiKeys(org.id),
      }))
    );

    res.json({ success: true, organizations: groups });
  } catch (error) {
    logger.error('[TasacionKeys] list failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list API keys' });
  }
});

/**
 * POST /api/v1/tasacion-keys/checkout — checkout self-serve del plan API.
 *
 * Crea suscripción recurrente en Mercado Pago (preapproval plan, USD/mes
 * desde DATA_PRICING.apiAccess) + fila data_analytics_subscriptions
 * (service_type 'api', status 'pending') + fila unificada `subscriptions`
 * con external_reference `tasub_<orgId>_<rand>` — el webhook de MP
 * (handlePreapprovalEvent) las activa cuando el preapproval queda
 * 'authorized'. Nunca se activa localmente al crear el checkout.
 */
router.post('/checkout', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveAdminOrg(req, res);
    if (!org) return;

    const userId = req.user?.id;
    const payerEmail =
      (req.user?.email as string | undefined) ??
      (typeof req.body?.payerEmail === 'string' ? req.body.payerEmail : '');
    if (!userId || !payerEmail) {
      res.status(400).json({ error: 'payer_email_required' });
      return;
    }

    // Idempotencia persistida con advisory lock por (scope, org_id) si el
    // cliente envía Idempotency-Key / idempotency_key.
    const idempotencyKey = readIdempotencyKey(req);
    let acquiredIdempotency = false;
    if (idempotencyKey) {
      const idem = await acquireCheckoutIdempotency(
        'tasacion_api_checkout',
        org.id,
        idempotencyKey
      );
      if (idem.action === 'replay') {
        res.status(200).json({ ...idem.response, idempotent: true });
        return;
      }
      if (idem.action === 'in_progress') {
        res.status(409).json({
          error: 'CHECKOUT_IN_PROGRESS',
          message: 'Ya hay un checkout en curso con esa idempotency_key',
        });
        return;
      }
      acquiredIdempotency = idem.action === 'acquired';
    }

    // Un solo plan API activo o pendiente por org — evita duplicar suscripciones MP.
    const { data: activeSub } = await supabaseAdmin
      .from('data_analytics_subscriptions')
      .select('id, status')
      .eq('organization_id', org.id)
      .eq('service_type', 'api')
      .in('status', ['active', 'pending'])
      .maybeSingle();
    if (activeSub) {
      if (acquiredIdempotency && idempotencyKey) {
        await completeCheckoutIdempotency(
          'tasacion_api_checkout',
          org.id,
          idempotencyKey,
          'failed'
        );
      }
      res.status(409).json({
        error: 'ALREADY_SUBSCRIBED',
        message: 'La organización ya tiene una suscripción API activa o pendiente',
        subscription_id: activeSub.id,
      });
      return;
    }

    const externalReference = `tasub_${org.id}_${crypto.randomUUID().slice(0, 8)}`;
    const baseUrl = process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com';

    // 1) Fila data_analytics (pending) — es la que mide trackTasacionUsage.
    const dataSub = await createDataAnalyticsSubscription({
      customer_id: userId,
      organization_id: org.id,
      service_type: 'api',
    });

    // 2) Plan recurrente en MP.
    const mpPlan = await createDataApiSubscription({
      payerEmail,
      externalReference,
      backUrl: `${baseUrl}/tasacion?payment_status=`,
    });
    if (!mpPlan.initPoint) {
      if (acquiredIdempotency && idempotencyKey) {
        await completeCheckoutIdempotency(
          'tasacion_api_checkout',
          org.id,
          idempotencyKey,
          'failed'
        );
      }
      res.status(502).json({ error: 'checkout_url_missing' });
      return;
    }

    // 3) Fila unificada `subscriptions` — el webhook de preapproval la
    //    matchea por external_reference / mercado_pago_id (plan id) y
    //    propaga active/cancelled a dataSub vía data_subscription_id.
    const { error: subError } = await supabaseAdmin.from('subscriptions').insert({
      user_id: userId,
      billing_model: 'data_analytics',
      plan_type: 'enterprise',
      billing_cycle: 'monthly',
      status: 'pending',
      external_reference: externalReference,
      mercado_pago_id: mpPlan.preapprovalPlanId,
      data_subscription_id: dataSub.id,
      current_period_ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    if (subError) {
      logger.error('[TasacionKeys] unified subscription insert failed', {
        error: subError.message,
        externalReference,
      });
      // No bloqueamos el checkout: el pago igual puede activarse por
      // external_reference si la fila unificada se crea a mano después.
    }

    logger.info('[TasacionKeys] checkout created', {
      org_id: org.id,
      user_id: userId,
      externalReference,
    });

    const responsePayload = {
      success: true,
      checkout_url: mpPlan.initPoint,
      external_reference: externalReference,
      subscription_id: dataSub.id,
      plan: {
        service_type: 'api',
        monthly_fee_usd: DATA_PRICING.apiAccess?.monthlyFeeUSD ?? null,
        api_calls_included: DATA_PRICING.apiAccess?.apiCallsIncluded ?? null,
      },
    };
    if (acquiredIdempotency && idempotencyKey) {
      await completeCheckoutIdempotency(
        'tasacion_api_checkout',
        org.id,
        idempotencyKey,
        'completed',
        externalReference,
        responsePayload
      );
    }

    res.status(200).json(responsePayload);
  } catch (error) {
    logger.error('[TasacionKeys] checkout failed', error);
    res.status(500).json({
      error: 'checkout_failed',
      message: error instanceof Error ? error.message : 'Failed to create checkout',
    });
  }
});

/**
 * GET /api/v1/tasacion-keys/subscription — estado de la suscripción API
 * (service_type 'api') de las orgs admin del usuario.
 */
router.get('/subscription', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const orgs = await adminOrgsForUser(userId);
    if (orgs.length === 0) {
      res.json({ success: true, subscriptions: [] });
      return;
    }
    const { data, error } = await supabaseAdmin
      .from('data_analytics_subscriptions')
      .select(
        'id, organization_id, service_type, status, monthly_fee_usd, api_calls_included, api_calls_used, subscription_start, subscription_end, created_at'
      )
      .in(
        'organization_id',
        orgs.map((o) => o.id)
      )
      .eq('service_type', 'api');
    if (error) throw error;
    res.json({ success: true, subscriptions: data ?? [] });
  } catch (error) {
    logger.error('[TasacionKeys] subscription status failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load subscription' });
  }
});

/**
 * POST /api/v1/tasacion-keys/subscription/cancel — baja self-serve.
 *
 * Cancela el preapproval en Mercado Pago (si ya fue autorizado) y marca
 * cancelled las filas locales (subscriptions unificada +
 * data_analytics_subscriptions). Si MP falla, NO se cancela local —
 * mejor un 502 honesto que una baja local con cobro recurrente activo.
 * Las API keys de la org NO se revocan: siguen válidas hasta su quota
 * mensual (son credenciales org-scoped compartidas con otras APIs).
 */
router.post('/subscription/cancel', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveAdminOrg(req, res);
    if (!org) return;

    const { data: dataSub } = await supabaseAdmin
      .from('data_analytics_subscriptions')
      .select('id, status')
      .eq('organization_id', org.id)
      .eq('service_type', 'api')
      .in('status', ['active', 'pending'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!dataSub) {
      res.status(404).json({
        error: 'NO_SUBSCRIPTION',
        message: 'La organización no tiene una suscripción API activa o pendiente',
      });
      return;
    }

    // Fila unificada → preapproval id de MP (null si el checkout nunca se pagó).
    const { data: unified } = await supabaseAdmin
      .from('subscriptions')
      .select('id, status, mp_preapproval_id, mercado_pago_id')
      .eq('data_subscription_id', dataSub.id)
      .maybeSingle();

    const preapprovalId = unified?.mp_preapproval_id as string | undefined;
    if (preapprovalId) {
      await cancelPreapprovalSubscription(preapprovalId);
    }

    const now = new Date().toISOString();
    if (unified?.id) {
      await supabaseAdmin
        .from('subscriptions')
        .update({ status: 'cancelled', cancelled_at: now, updated_at: now })
        .eq('id', unified.id);
    }
    await supabaseAdmin
      .from('data_analytics_subscriptions')
      .update({ status: 'cancelled', updated_at: now })
      .eq('id', dataSub.id);

    // Baja de suscripción → las keys de la org vuelven a cuota free de
    // créditos MediaForge (siguen activas, pero con tope de trial).
    void syncOrgMediaforgeCreditLimits(org.id).catch((syncErr) =>
      logger.warn('[TasacionKeys] mediaforge credit sync failed', {
        org_id: org.id,
        error: syncErr instanceof Error ? syncErr.message : String(syncErr),
      })
    );

    logger.info('[TasacionKeys] subscription cancelled', {
      org_id: org.id,
      data_subscription_id: dataSub.id,
      preapproval_id: preapprovalId ?? null,
    });

    res.json({
      success: true,
      cancelled: true,
      subscription_id: dataSub.id,
      mp_cancelled: Boolean(preapprovalId),
      note: 'La suscripción dejó de renovarse. Las API keys emitidas siguen válidas hasta el fin de su quota mensual.',
    });
  } catch (error) {
    logger.error('[TasacionKeys] cancel failed', error);
    res.status(502).json({
      error: 'cancel_failed',
      message: error instanceof Error ? error.message : 'Failed to cancel subscription',
    });
  }
});

// ─── MediaForge planes standalone (checkout propio) ──────────────────────────
// Los planes starter/pro/studio de MEDIAFORGE_PRICING se venden por
// suscripción MP recurrente (preapproval_plan). external_reference
// `mfsub_<orgId>_<plan>_<rand>`; el webhook (handlePreapprovalEvent) activa
// el plan en organizations.settings.mediaforge y sincroniza
// monthly_credit_limit de las API keys de la org. Distinto del plan
// apiAccess ($200/mes, tasub_) que también eleva la cuota a pro.

const MF_SUB_PREFIX = (orgId: string) => `mfsub_${orgId}_`;
const MF_PLANS = ['starter', 'pro', 'studio'] as const;
type MfPlan = (typeof MF_PLANS)[number];

/** POST /api/v1/tasacion-keys/mediaforge/checkout — checkout de plan MediaForge. */
router.post('/mediaforge/checkout', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveAdminOrg(req, res);
    if (!org) return;

    const plan = req.body?.plan as string | undefined;
    if (!plan || !MF_PLANS.includes(plan as MfPlan)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `plan debe ser uno de: ${MF_PLANS.join(', ')}`,
        plans: MEDIAFORGE_PRICING.plans,
      });
      return;
    }

    const userId = req.user?.id;
    const payerEmail =
      (req.user?.email as string | undefined) ??
      (typeof req.body?.payerEmail === 'string' ? req.body.payerEmail : '');
    if (!userId || !payerEmail) {
      res.status(400).json({ error: 'payer_email_required' });
      return;
    }

    const idempotencyKey = readIdempotencyKey(req);
    let acquiredIdempotency = false;
    if (idempotencyKey) {
      const idem = await acquireCheckoutIdempotency(
        'mediaforge_plan_checkout',
        org.id,
        idempotencyKey
      );
      if (idem.action === 'replay') {
        res.status(200).json({ ...idem.response, idempotent: true });
        return;
      }
      if (idem.action === 'in_progress') {
        res.status(409).json({
          error: 'CHECKOUT_IN_PROGRESS',
          message: 'Ya hay un checkout en curso con esa idempotency_key',
        });
        return;
      }
      acquiredIdempotency = idem.action === 'acquired';
    }

    // Una sola suscripción MediaForge viva por org (pending o active).
    const { data: existing } = await supabaseAdmin
      .from('subscriptions')
      .select('id, status, external_reference')
      .eq('billing_model', 'mediaforge')
      .like('external_reference', `${MF_SUB_PREFIX(org.id)}%`)
      .in('status', ['pending', 'active', 'pending_cancellation'])
      .limit(1)
      .maybeSingle();
    if (existing) {
      if (acquiredIdempotency && idempotencyKey) {
        await completeCheckoutIdempotency(
          'mediaforge_plan_checkout',
          org.id,
          idempotencyKey,
          'failed'
        );
      }
      res.status(409).json({
        error: 'ALREADY_SUBSCRIBED',
        message: 'La organización ya tiene una suscripción MediaForge vigente',
        subscription_id: existing.id,
        status: existing.status,
      });
      return;
    }

    const externalReference = `mfsub_${org.id}_${plan}_${crypto.randomUUID().slice(0, 8)}`;
    const baseUrl = process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com';

    const mpPlan = await createMediaforgePlanSubscription({
      payerEmail,
      plan: plan as MfPlan,
      externalReference,
      backUrl: `${baseUrl}/dashboard/api?payment_status=`,
    });
    if (!mpPlan.initPoint) {
      if (acquiredIdempotency && idempotencyKey) {
        await completeCheckoutIdempotency(
          'mediaforge_plan_checkout',
          org.id,
          idempotencyKey,
          'failed'
        );
      }
      res.status(502).json({ error: 'checkout_url_missing' });
      return;
    }

    // Fila unificada `subscriptions` — el webhook la matchea por
    // external_reference / mercado_pago_id (plan id) igual que tasub_.
    // plan_type 'data_analytics' por el CHECK constraint vigente;
    // billing_model 'mediaforge' + prefijo mfsub_ la distinguen.
    const { error: subError } = await supabaseAdmin.from('subscriptions').insert({
      user_id: userId,
      billing_model: 'mediaforge',
      plan_type: 'data_analytics',
      billing_cycle: 'monthly',
      status: 'pending',
      external_reference: externalReference,
      mercado_pago_id: mpPlan.preapprovalPlanId,
      current_period_ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    if (subError) {
      logger.error('[TasacionKeys] mediaforge subscription insert failed', {
        error: subError.message,
        externalReference,
      });
    }

    const planCfg = MEDIAFORGE_PRICING.plans[plan as MfPlan];
    logger.info('[TasacionKeys] mediaforge checkout created', {
      org_id: org.id,
      plan,
      user_id: userId,
      externalReference,
    });

    const responsePayload = {
      success: true,
      checkout_url: mpPlan.initPoint,
      external_reference: externalReference,
      plan: {
        id: plan,
        label: planCfg?.label ?? plan,
        monthly_usd: planCfg?.monthlyUSD ?? null,
        monthly_credits: planCfg?.monthlyCredits ?? null,
        description: planCfg?.description ?? null,
      },
    };
    if (acquiredIdempotency && idempotencyKey) {
      await completeCheckoutIdempotency(
        'mediaforge_plan_checkout',
        org.id,
        idempotencyKey,
        'completed',
        externalReference,
        responsePayload
      );
    }

    res.status(200).json(responsePayload);
  } catch (error) {
    logger.error('[TasacionKeys] mediaforge checkout failed', error);
    res.status(500).json({
      error: 'checkout_failed',
      message: error instanceof Error ? error.message : 'Failed to create checkout',
    });
  }
});

/** GET /api/v1/tasacion-keys/mediaforge/subscription — estado del plan MediaForge. */
router.get('/mediaforge/subscription', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveAdminOrg(req, res);
    if (!org) return;

    const [{ data: orgRow }, { data: subRows }, { data: keyRows }] = await Promise.all([
      supabaseAdmin.from('organizations').select('settings').eq('id', org.id).maybeSingle(),
      supabaseAdmin
        .from('subscriptions')
        .select('id, status, external_reference, created_at, current_period_ends_at')
        .eq('billing_model', 'mediaforge')
        .like('external_reference', `${MF_SUB_PREFIX(org.id)}%`)
        .order('created_at', { ascending: false })
        .limit(5),
      supabaseAdmin
        .from('api_keys')
        .select('credits_used_this_month, requests_this_month, is_active')
        .eq('organization_id', org.id),
    ]);

    const mf = (orgRow?.settings as Record<string, unknown> | null)?.mediaforge as
      { plan?: string; status?: string; updated_at?: string } | undefined;

    // Consumo agregado del ciclo: los límites son POR KEY (no pool de org),
    // así que el total es informativo — cada key tiene su propio tope.
    const activeKeys = (keyRows ?? []).filter((k) => k.is_active !== false);
    const creditsUsed = activeKeys.reduce(
      (sum, k) => sum + Number(k.credits_used_this_month ?? 0),
      0
    );
    const requestsUsed = activeKeys.reduce((sum, k) => sum + Number(k.requests_this_month ?? 0), 0);
    const now = new Date();
    const usageResetsAt = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
    ).toISOString();

    res.json({
      success: true,
      organization: { id: org.id, name: org.name, slug: org.slug },
      mediaforge: {
        plan: mf?.status === 'active' ? (mf.plan ?? null) : null,
        status: mf?.status ?? 'none',
        monthly_credit_limit: await mediaforgeCreditLimitForOrg(org.id),
        usage: {
          credits_used_this_month: creditsUsed,
          requests_this_month: requestsUsed,
          active_keys: activeKeys.length,
          usage_resets_at: usageResetsAt,
          note: 'Los límites de créditos/requests son por API key, no un pool compartido de la organización.',
        },
        plans: MEDIAFORGE_PRICING.plans,
        subscriptions: subRows ?? [],
      },
    });
  } catch (error) {
    logger.error('[TasacionKeys] mediaforge subscription status failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load subscription' });
  }
});

/**
 * POST /api/v1/tasacion-keys/mediaforge/cancel — baja self-serve del plan.
 * Cancela el preapproval en MP (si existe) y limpia organizations.settings
 * + monthly_credit_limit de las keys. Mismo criterio que /subscription/cancel:
 * si MP falla no se cancela local.
 */
router.post('/mediaforge/cancel', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveAdminOrg(req, res);
    if (!org) return;

    const { data: sub } = await supabaseAdmin
      .from('subscriptions')
      .select('id, status, mp_preapproval_id, mercado_pago_id')
      .eq('billing_model', 'mediaforge')
      .like('external_reference', `${MF_SUB_PREFIX(org.id)}%`)
      .in('status', ['active', 'pending', 'pending_cancellation'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!sub) {
      res.status(404).json({
        error: 'NO_SUBSCRIPTION',
        message: 'La organización no tiene una suscripción MediaForge vigente',
      });
      return;
    }

    const preapprovalId = sub.mp_preapproval_id as string | undefined;
    if (preapprovalId) {
      await cancelPreapprovalSubscription(preapprovalId);
    }

    const now = new Date().toISOString();
    await supabaseAdmin
      .from('subscriptions')
      .update({ status: 'cancelled', cancelled_at: now, updated_at: now })
      .eq('id', sub.id);

    await clearOrgMediaforgePlan(org.id);
    void syncOrgMediaforgeCreditLimits(org.id).catch((syncErr) =>
      logger.warn('[TasacionKeys] mediaforge credit sync failed', {
        org_id: org.id,
        error: syncErr instanceof Error ? syncErr.message : String(syncErr),
      })
    );

    logger.info('[TasacionKeys] mediaforge subscription cancelled', {
      org_id: org.id,
      subscription_id: sub.id,
      mp_cancelled: Boolean(preapprovalId),
    });

    res.json({
      success: true,
      cancelled: true,
      subscription_id: sub.id,
      mp_cancelled: Boolean(preapprovalId),
      note: 'El plan deja de renovarse. Las API keys vuelven a la cuota free (50 créditos/mes) o a la del plan apiAccess si sigue activo.',
    });
  } catch (error) {
    logger.error('[TasacionKeys] mediaforge cancel failed', error);
    res.status(502).json({
      error: 'cancel_failed',
      message: error instanceof Error ? error.message : 'Failed to cancel subscription',
    });
  }
});

/** DELETE /api/v1/tasacion-keys/:keyId — revoca una key de la org. */
router.delete('/:keyId', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveAdminOrg(req, res);
    if (!org) return;
    const keyId = String(req.params.keyId ?? '');
    if (!keyId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'keyId required' });
      return;
    }

    const { error } = await supabaseAdmin
      .from('api_keys')
      .update({ is_active: false })
      .eq('id', keyId)
      .eq('organization_id', org.id);
    if (error) throw error;

    logger.info('[TasacionKeys] key revoked', { org_id: org.id, key_id: keyId });
    res.json({ success: true, revoked: true });
  } catch (error) {
    logger.error('[TasacionKeys] revoke failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to revoke API key' });
  }
});

export default router;

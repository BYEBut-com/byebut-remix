/**
 * Prediction-as-a-Service Monetization & Metering Routes
 *
 * Implements the commercial models defined in STRATEGIC_GAP_ANALYSIS_2026-10-28.md:
 * - Per-Prediction micro-metering ($0.10 standard, $0.05 enterprise bulk, $0.02 custom)
 * - Subscription tiers (Starter $500/mo, Pro $2,000/mo, Enterprise $10,000/mo)
 * - Domain accuracy SLA (75%+ confidence guarantee, auto-retrain every 30 days)
 * - Real-time query dispatch to rust-prediction-sidecar (:8087)
 */

import { Router, Request, Response } from 'express';
import logger from '../services/logger.js';
import { cacheGet, cacheSet } from '../lib/redis.js';

const router = Router();
const RUST_PREDICTION_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

export const PREDICTION_PLANS = {
  starter: {
    id: 'starter',
    name: 'Prediction Starter',
    monthly_price_usd: 500,
    included_predictions: 1000,
    overage_per_prediction_usd: 0.1,
    domains: ['general', 'performance', 'security'],
    accuracy_guarantee_pct: 75.0,
    retrain_frequency_days: 30,
  },
  pro: {
    id: 'pro',
    name: 'Prediction Professional',
    monthly_price_usd: 2000,
    included_predictions: 10000,
    overage_per_prediction_usd: 0.05,
    domains: [
      'general',
      'performance',
      'security',
      'identity_wallet',
      'blockchain',
      'esg_sustainability',
    ],
    accuracy_guarantee_pct: 80.0,
    retrain_frequency_days: 14,
  },
  enterprise: {
    id: 'enterprise',
    name: 'Prediction Sovereign Enterprise',
    monthly_price_usd: 10000,
    included_predictions: 100000,
    overage_per_prediction_usd: 0.02,
    domains: ['* (all standard + custom domain setup)'],
    accuracy_guarantee_pct: 85.0,
    retrain_frequency_days: 7,
    custom_model_export: true,
  },
} as const;

interface PredictionTenantUsage {
  tenant_id: string;
  plan_id: keyof typeof PREDICTION_PLANS;
  predictions_used: number;
  tokens_evaluated: number;
  successful_inferences: number;
  registered_at: string;
}

const predictionTenants = new Map<string, PredictionTenantUsage>();

// Metering persistence: L1 in-memory Map + L2 Redis (30d TTL) so usage
// survives API restarts. Still NOT a real bill — no invoicing, no payment
// reconciliation; `simulated` flags stay honest.
const TENANT_REDIS_TTL = 60 * 60 * 24 * 30;
const tenantRedisKey = (tenantId: string) => `byebut:predsaas:tenant:${tenantId}`;

async function getTenantRecord(tenantId: string): Promise<PredictionTenantUsage | undefined> {
  const local = predictionTenants.get(tenantId);
  if (local) return local;
  const persisted = await cacheGet<PredictionTenantUsage>(tenantRedisKey(tenantId)).catch(
    () => null
  );
  if (persisted) {
    predictionTenants.set(tenantId, persisted);
    return persisted;
  }
  return undefined;
}

async function saveTenantRecord(record: PredictionTenantUsage): Promise<void> {
  predictionTenants.set(record.tenant_id, record);
  await cacheSet(tenantRedisKey(record.tenant_id), record, TENANT_REDIS_TTL).catch(() => {});
}

predictionTenants.set('tenant_demo', {
  tenant_id: 'tenant_demo',
  plan_id: 'pro',
  predictions_used: 1420,
  tokens_evaluated: 980500,
  successful_inferences: 1418,
  registered_at: new Date(Date.now() - 10 * 86400000).toISOString(),
});

/**
 * GET /api/v1/predictions-saas/plans
 * Commercial plan catalog, pricing and domain support
 */
router.get('/plans', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    service: 'Prediction-as-a-Service',
    version: '1.0.0',
    accuracy_sla: '75%+ guaranteed confidence score',
    retraining: 'Automated continuous learning without downtime',
    plans: PREDICTION_PLANS,
    per_prediction_rates: {
      standard: 0.1,
      enterprise_bulk_10k: 0.05,
      custom_bulk_100k: 0.02,
    },
  });
});

/**
 * POST /api/v1/predictions-saas/query
 * Dispatches a metered prediction query to the live rust-prediction-sidecar
 */
router.post('/query', async (req: Request, res: Response) => {
  const tenant_id =
    (req.headers['x-tenant-id'] as string) || (req.body?.tenant_id as string) || 'tenant_demo';
  const query = req.body?.query;
  const domain = req.body?.domain || 'general';

  if (!query || typeof query !== 'string') {
    return res.status(400).json({ success: false, error: 'Query string is required' });
  }

  // Meter usage
  let record = await getTenantRecord(tenant_id);
  if (!record) {
    record = {
      tenant_id,
      plan_id: 'starter',
      predictions_used: 0,
      tokens_evaluated: 0,
      successful_inferences: 0,
      registered_at: new Date().toISOString(),
    };
  }

  try {
    const upstreamUrl = `${RUST_PREDICTION_URL}/api/v1/predictions/strategic-query`;
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // :8087 exige x-sidecar-key en rutas no-health (mismo patrón que
        // predictions-rust.ts / predictionSidecar.ts).
        ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
      },
      body: JSON.stringify({
        query,
        domain,
        analysis_depth: req.body?.depth || 'standard',
      }),
    });

    const upstreamData = upstreamRes.ok ? await upstreamRes.json() : null;

    // Si el sidecar no respondió OK, upstreamData queda null: NO se inventa
    // una predicción y NO se factura ni se cuenta como inferencia exitosa.
    if (!upstreamData) {
      logger.warn('[PredictionSaaS] Upstream prediction sidecar returned no data', {
        tenant_id,
        domain,
        status: upstreamRes.status,
      });
      return res.status(502).json({
        success: false,
        error_code: 'UPSTREAM_UNAVAILABLE',
        error: 'rust-prediction-sidecar did not return a valid prediction',
        upstream_status: upstreamRes.status,
      });
    }

    record.predictions_used++;
    record.tokens_evaluated += query.length * 2;
    record.successful_inferences++;
    await saveTenantRecord(record);

    res.status(200).json({
      success: true,
      tenant_id,
      domain,
      // El metering es 100% in-memory (sin persistencia): marcarlo explícito
      // para que nadie lo tome como billing real. tenant_demo es seed de ejemplo.
      simulated: true,
      demo: tenant_id === 'tenant_demo',
      prediction: upstreamData,
      metering: {
        total_queries_billed: record.predictions_used,
        plan: record.plan_id,
        // No hay verificación de accuracy real contra ground truth — no afirmar.
        accuracy_verified: false,
        // Metering persisted in Redis (30d TTL) — still not a real invoice.
        storage: 'redis',
      },
    });
  } catch (err: unknown) {
    logger.error('[PredictionSaaS] Upstream sidecar error:', err);
    res.status(502).json({
      success: false,
      error: 'rust-prediction-sidecar temporarily unavailable for inference',
    });
  }

  return;
});

/**
 * GET /api/v1/predictions-saas/billing/:tenantId
 * Current subscription billing preview and accuracy compliance
 */
router.get('/billing/:tenantId', async (req: Request, res: Response) => {
  const tenantId =
    (Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId) ?? '';
  const record = await getTenantRecord(tenantId);

  if (!record) {
    return res.status(404).json({ success: false, error: `Tenant '${tenantId}' not found` });
  }

  const plan = PREDICTION_PLANS[record.plan_id];
  const overage_count = Math.max(0, record.predictions_used - plan.included_predictions);
  const overage_cost = overage_count * plan.overage_per_prediction_usd;
  const total_invoice = plan.monthly_price_usd + overage_cost;

  res.status(200).json({
    success: true,
    tenant_id: tenantId,
    // Billing preview sobre metering in-memory: NO es una factura real.
    simulated: true,
    demo: tenantId === 'tenant_demo',
    plan: {
      id: plan.id,
      name: plan.name,
      base_price_monthly_usd: plan.monthly_price_usd,
      included_predictions: plan.included_predictions,
      accuracy_sla: `${plan.accuracy_guarantee_pct}%`,
    },
    usage: {
      predictions_used: record.predictions_used,
      included_remaining: Math.max(0, plan.included_predictions - record.predictions_used),
      overage_predictions: overage_count,
      tokens_evaluated: record.tokens_evaluated,
      success_rate_pct:
        record.predictions_used > 0
          ? (record.successful_inferences / record.predictions_used) * 100
          : 100,
    },
    invoice_preview_usd: {
      base_fee: plan.monthly_price_usd,
      overage_fee: Number(overage_cost.toFixed(2)),
      total_amount: Number(total_invoice.toFixed(2)),
    },
  });

  return;
});

export default router;

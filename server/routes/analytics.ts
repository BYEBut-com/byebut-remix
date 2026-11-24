/**
 * ByeBut Backend - Local analytics routes
 */

import express, { Request, Response } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

const externalAnalyticsDisabled = (_req: Request, res: Response) => {
  res.status(410).json({
    error: 'ANALYTICS_DISABLED',
    message: 'External event telemetry is disabled; user events are not collected.',
  });
};

router.get('/status', externalAnalyticsDisabled);
router.get('/events', externalAnalyticsDisabled);
router.post('/event', externalAnalyticsDisabled);
router.post('/identify', externalAnalyticsDisabled);

router.get('/conversion', requireAuth, requireAdmin, async (_req: Request, res: Response) => {
  try {
    const [usersResult, subscriptionsResult, trialsResult] = await Promise.all([
      supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
      supabaseAdmin
        .from('subscriptions')
        .select('status, payment_provider', { count: 'exact' })
        .eq('status', 'active'),
      supabaseAdmin
        .from('subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'trial'),
    ]);

    const errors = [usersResult.error, subscriptionsResult.error, trialsResult.error].filter(
      (error): error is NonNullable<typeof error> => error !== null
    );
    if (
      errors.length > 0 ||
      usersResult.count === null ||
      trialsResult.count === null ||
      !Array.isArray(subscriptionsResult.data)
    ) {
      logger.error('ANALYTICS_CONVERSION_QUERY_FAILED', {
        errors: errors.map((error) => error.message),
      });
      res.status(503).json({
        error: 'METRICS_UNAVAILABLE',
        message: 'Conversion metrics could not be verified.',
      });
      return;
    }

    const activeSubscriptions = subscriptionsResult.data;
    const activeCount = activeSubscriptions.length;
    const conversionRate =
      usersResult.count > 0 ? ((activeCount / usersResult.count) * 100).toFixed(2) : '0.00';

    res.json({
      funnel: {
        totalRegistered: usersResult.count,
        trial: trialsResult.count,
        paid: activeCount,
        conversionRate: `${conversionRate}%`,
      },
      byProvider: {
        mercadopago: activeSubscriptions.filter((s) => s.payment_provider === 'mercadopago').length,
      },
    });
  } catch (error) {
    logger.error('ANALYTICS_CONVERSION_QUERY_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({
      error: 'METRICS_FAILED',
      message: 'Conversion metrics could not be retrieved.',
    });
  }
});

/**
 * GET /api/v1/analytics/funnel — funnel de producto con datos reales.
 *
 * Signup → API key emitida → uso FactCheck (sidecar :8087) → pago.
 * Fuentes: Supabase (profiles, factcheck_key_owners, subscriptions,
 * factcheck_bot_events) + sidecar factcheck /metrics (billing embudo
 * checkout→paid, credits, activated_keys). El bloque `factcheck` es null
 * si el sidecar no responde — el resto siempre responde.
 */
router.get('/funnel', requireAuth, requireAdmin, async (_req: Request, res: Response) => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [profiles, keyOwners, subs, botEvents] = await Promise.all([
      supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('factcheck_key_owners').select('plan, status'),
      supabaseAdmin
        .from('subscriptions')
        .select('status', { count: 'exact' })
        .eq('status', 'active'),
      supabaseAdmin
        .from('factcheck_bot_events')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', thirtyDaysAgo),
    ]);

    const dbError = [profiles.error, keyOwners.error, subs.error, botEvents.error].find(Boolean);
    if (dbError) {
      logger.error('ANALYTICS_FUNNEL_QUERY_FAILED', { error: dbError.message });
      res.status(503).json({ error: 'METRICS_UNAVAILABLE' });
      return;
    }

    const byPlan: Record<string, number> = {};
    for (const row of keyOwners.data ?? []) {
      if (row.status !== 'active') continue;
      byPlan[row.plan] = (byPlan[row.plan] ?? 0) + 1;
    }

    // FactCheck usage/billing del sidecar (best-effort, auth admin).
    let factcheck: Record<string, unknown> | null = null;
    const sidecarUrl = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';
    const adminKey = process.env.BYEBUT_FACTCHECK_ADMIN_KEY || '';
    if (adminKey) {
      try {
        const upstream = await fetch(`${sidecarUrl}/api/v1/factcheck/metrics`, {
          headers: { Authorization: `Bearer ${adminKey}` },
          signal: AbortSignal.timeout(5000),
        });
        if (upstream.ok) {
          const data = (await upstream.json()) as Record<string, unknown>;
          factcheck = {
            totals: data.totals ?? null,
            activated_keys: data.activated_keys ?? null,
            billing: data.billing ?? null,
            credits: data.credits ?? null,
          };
        }
      } catch {
        // sidecar caído — el funnel de Supabase igual responde
      }
    }

    res.json({
      funnel: {
        signups: profiles.count ?? 0,
        api_keys_issued: Object.values(byPlan).reduce((a, b) => a + b, 0),
        api_keys_by_plan: byPlan,
        paid_subscriptions: subs.count ?? 0,
        bot_events_30d: botEvents.count ?? 0,
      },
      factcheck,
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('ANALYTICS_FUNNEL_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({ error: 'METRICS_FAILED' });
  }
});

export default router;

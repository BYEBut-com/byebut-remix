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
        stripe: activeSubscriptions.filter((s) => s.payment_provider === 'stripe').length,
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

export default router;

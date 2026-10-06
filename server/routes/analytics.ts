/**
 * ByeBut Backend - Analytics Routes (PostHog)
 *
 *  POST /api/analytics/event       — track a client-side event server-side
 *  POST /api/analytics/identify    — identify a user with traits
 *  GET  /api/analytics/conversion  — freemium funnel metrics (admin)
 *  GET  /api/analytics/status      — PostHog connection status
 */

import express, { Request, Response } from 'express';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import {
  track,
  identify,
  isAnalyticsEnabled,
  AnalyticsEvents,
  type AnalyticsEvent,
} from '../services/analytics.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

// ─── Status ──────────────────────────────────────────────────────────────────

/**
 * GET /api/analytics/status
 */
router.get('/status', (_req: Request, res: Response) => {
  res.json({
    enabled: isAnalyticsEnabled(),
    provider: 'posthog',
    host: process.env.POSTHOG_HOST || 'https://eu.posthog.com',
  });
});

// ─── Track Event ──────────────────────────────────────────────────────────────

/**
 * POST /api/analytics/event
 * Allows the frontend to send events through the backend (avoids ad-blockers,
 * enriches with server-side data, and ensures GDPR compliance).
 *
 * Body: { event, distinctId?, properties? }
 */
router.post('/event', optionalAuth, (req: Request, res: Response) => {
  try {
    const { event, distinctId, properties } = req.body;

    if (!event || typeof event !== 'string') {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'event name is required' });
      return;
    }

    // Use authenticated user ID if available; fall back to client-provided distinctId
    const resolvedId = req.user?.id || distinctId || 'anonymous';

    const payload: AnalyticsEvent = {
      event,
      distinctId: resolvedId,
      properties: {
        ...(properties || {}),
        // Enrich with server context
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        source: 'server_relay',
        authenticatedUser: !!req.user?.id,
      },
    };

    track(payload);
    res.json({ tracked: true, event, distinctId: resolvedId });
  } catch (error) {
    // Analytics failures must NEVER break the client
    res.json({ tracked: false, error: error instanceof Error ? error.message : 'Unknown error' });
  }
});

// ─── Identify ────────────────────────────────────────────────────────────────

/**
 * POST /api/analytics/identify
 * Body: { distinctId?, properties }
 */
router.post('/identify', optionalAuth, (req: Request, res: Response) => {
  try {
    const { distinctId, properties } = req.body;
    const resolvedId = req.user?.id || distinctId;

    if (!resolvedId) {
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'distinctId or auth token required' });
      return;
    }

    identify({
      distinctId: resolvedId,
      properties: {
        ...(properties || {}),
        email: req.user?.email || properties?.email,
      },
    });

    res.json({ identified: true, distinctId: resolvedId });
  } catch (error) {
    res.json({ identified: false });
  }
});

// ─── Conversion Funnel Metrics (Admin) ───────────────────────────────────────

/**
 * GET /api/analytics/conversion
 * Returns real conversion metrics from our Supabase DB.
 * Requires auth. Returns aggregated counts, not personal data.
 */
router.get('/conversion', requireAuth, async (req: Request, res: Response) => {
  try {
    // Pull subscription + user counts from DB for in-app funnel view
    const [usersResult, subsResult, trialResult] = await Promise.allSettled([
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

    const totalUsers = usersResult.status === 'fulfilled' ? (usersResult.value.count ?? 0) : 0;
    const activeSubs = subsResult.status === 'fulfilled' ? subsResult.value.data || [] : [];
    const trialSubs = trialResult.status === 'fulfilled' ? (trialResult.value.count ?? 0) : 0;

    const activeCount = activeSubs.length;
    const mpActive = activeSubs.filter((s: any) => s.payment_provider === 'mercadopago').length;
    const stripeActive = activeSubs.filter((s: any) => s.payment_provider === 'stripe').length;

    const conversionRate = totalUsers > 0 ? ((activeCount / totalUsers) * 100).toFixed(2) : '0.00';

    res.json({
      funnel: {
        totalRegistered: totalUsers,
        trial: trialSubs,
        paid: activeCount,
        conversionRate: `${conversionRate}%`,
      },
      byProvider: {
        mercadopago: mpActive,
        stripe: stripeActive,
      },
      posthogDashboard: process.env.POSTHOG_DASHBOARD_URL || null,
      note: 'For detailed funnel analysis, open the PostHog dashboard linked above.',
    });
  } catch (error) {
    console.error('[Analytics] Conversion metrics error:', error);
    res.status(500).json({
      error: 'METRICS_FAILED',
      message: error instanceof Error ? error.message : 'Failed to retrieve metrics',
    });
  }
});

// ─── Freemium Funnel Events Reference ────────────────────────────────────────

/**
 * GET /api/analytics/events
 * Returns the canonical list of tracked events for documentation.
 */
router.get('/events', (_req: Request, res: Response) => {
  res.json({
    provider: 'posthog',
    events: AnalyticsEvents,
  });
});

export default router;

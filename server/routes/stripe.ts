/**
 * ByeBut Backend - Stripe Payment Routes
 *
 * International (USD) payment endpoints:
 *  - GET  /api/stripe/config          — public config & pricing tiers
 *  - POST /api/stripe/checkout        — create Checkout Session
 *  - POST /api/stripe/portal          — create Customer Portal session
 *  - GET  /api/stripe/subscription    — fetch subscription status
 *  - POST /api/stripe/webhook         — Stripe webhook receiver
 */

import express, { Request, Response } from 'express';
import {
  createStripeCheckoutSession,
  createCustomerPortalSession,
  verifyStripeWebhookSignature,
  processStripeWebhook,
  getStripeTierPricing,
  isStripeConfigured,
  isStripeWebhookConfigured,
  isStripeSimulation,
} from '../services/stripe.js';
import { requireAuth } from '../middleware/auth.js';
import { webhookRateLimiter } from '../middleware/rateLimiter.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { CORPORATE_PRICING } from '../config/pricing.js';

const router = express.Router();
type StripeWebhookRequest = Request & { rawBody?: Buffer };

// ─── Config ──────────────────────────────────────────────────────────────────

/**
 * GET /api/stripe/config
 * Returns Stripe public config, pricing tiers, and mode.
 */
router.get('/config', (_req: Request, res: Response) => {
  res.json({
    configured: isStripeConfigured(),
    webhookConfigured: isStripeWebhookConfigured(),
    simulationMode: isStripeSimulation(),
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '',
    currency: 'USD',
    tiers: [
      { minSeats: 1, maxSeats: 50, usdMonthlyPerSeat: 6.0, discountPct: 0, name: 'Starter (1-50)' },
      {
        minSeats: 51,
        maxSeats: 250,
        usdMonthlyPerSeat: 4.5,
        discountPct: 25,
        name: 'Mid-Market (51-250)',
      },
      {
        minSeats: 251,
        maxSeats: 1000,
        usdMonthlyPerSeat: 3.5,
        discountPct: 41,
        name: 'Enterprise (251-1000)',
      },
      {
        minSeats: 1001,
        maxSeats: null,
        usdMonthlyPerSeat: 2.5,
        discountPct: 58,
        name: 'Custom Scale (>1000)',
      },
    ],
    annualDiscount: '20%',
    trialDays: CORPORATE_PRICING.trialDays,
    supportedCurrencies: ['USD'],
    supportedRegions: ['US', 'EU', 'CA', 'AU', 'GB', 'MX', 'BR', 'CO', 'CL', 'PE'],
  });
});

// ─── Checkout Session ─────────────────────────────────────────────────────────

/**
 * POST /api/stripe/checkout
 * Creates a Stripe Checkout Session for a subscription.
 *
 * Body: { customerName, seats, billingCycle? }
 */
router.post('/checkout', requireAuth, async (req: Request, res: Response) => {
  try {
    const { customerName, seats, billingCycle = 'monthly' } = req.body;
    const userId = req.user?.id;
    const customerEmail = req.user?.email;

    if (!userId || !customerEmail) {
      res
        .status(401)
        .json({ error: 'UNAUTHORIZED', message: 'Authenticated account email required' });
      return;
    }

    if (!customerName || !seats) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Required: customerName, seats',
      });
      return;
    }

    if (!['monthly', 'annual'].includes(billingCycle)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'billingCycle must be "monthly" or "annual"',
      });
      return;
    }

    const seatCount = parseInt(seats, 10);
    if (isNaN(seatCount) || seatCount < 1) {
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'seats must be a positive integer' });
      return;
    }

    const { data: currentSubscription, error: subscriptionError } = await supabaseAdmin
      .from('subscriptions')
      .select('external_reference, payment_provider, status')
      .eq('user_id', userId)
      .maybeSingle();

    if (subscriptionError) {
      throw new Error(`Failed to verify existing subscription: ${subscriptionError.message}`);
    }

    if (
      currentSubscription?.payment_provider &&
      ['active', 'pending', 'pending_cancellation', 'past_due'].includes(currentSubscription.status)
    ) {
      res.status(409).json({
        error: 'SUBSCRIPTION_ALREADY_EXISTS',
        message: 'Manage the existing subscription instead of creating a second checkout.',
      });
      return;
    }

    const ref = currentSubscription?.external_reference || `BB-STRIPE-${userId}`;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

    const session = await createStripeCheckoutSession({
      userId,
      customerEmail,
      customerName,
      seats: seatCount,
      billingCycle,
      externalReference: ref,
      successUrl: `${frontendUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}&ref=${ref}`,
      cancelUrl: `${frontendUrl}/billing/cancel?ref=${ref}`,
    });

    const tier = getStripeTierPricing(seatCount);

    res.status(201).json({
      success: true,
      session,
      pricing: {
        tier: tier.name,
        usdMonthlyPerSeat: tier.usdMonthlyPerSeat,
        discountPct: tier.discountPct,
        billingCycle,
        currency: 'USD',
      },
    });
  } catch (error) {
    console.error('[Stripe] Checkout error:', error);
    res.status(500).json({
      error: 'CHECKOUT_CREATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to create checkout session',
    });
  }
});

// ─── Customer Portal ──────────────────────────────────────────────────────────

/**
 * POST /api/stripe/portal
 * Creates a Stripe Customer Portal session for billing self-management.
 *
 * Uses the authenticated account email; request-supplied email is ignored.
 */
router.post('/portal', requireAuth, async (req: Request, res: Response) => {
  try {
    const email = req.user?.email;

    if (!email) {
      res
        .status(401)
        .json({ error: 'UNAUTHORIZED', message: 'Authenticated account email required' });
      return;
    }

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const portalSession = await createCustomerPortalSession(email, `${frontendUrl}/billing`);

    res.json({ success: true, url: portalSession.url });
  } catch (error) {
    console.error('[Stripe] Portal error:', error);
    res.status(500).json({
      error: 'PORTAL_CREATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to create portal session',
    });
  }
});

// ─── Subscription Status ──────────────────────────────────────────────────────

/**
 * GET /api/stripe/subscription?externalReference=BB-STRIPE-xxx
 * Fetch current Stripe subscription status from DB.
 */
router.get('/subscription', requireAuth, async (req: Request, res: Response) => {
  try {
    const { externalReference } = req.query;
    if (!externalReference) {
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'externalReference query param required' });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('subscriptions')
      .select(
        'id, status, plan_type, payment_provider, currency, amount, activated_at, current_period_ends_at, max_devices, stripe_customer_id, stripe_subscription_id'
      )
      .eq('external_reference', externalReference)
      .eq('payment_provider', 'stripe')
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      res.status(404).json({ exists: false });
      return;
    }

    res.json({
      exists: true,
      subscription: {
        id: data.id,
        status: data.status,
        planType: data.plan_type,
        paymentProvider: data.payment_provider,
        currency: data.currency,
        amount: data.amount,
        activatedAt: data.activated_at,
        currentPeriodEndsAt: data.current_period_ends_at,
        maxDevices: data.max_devices,
        stripeCustomerId: data.stripe_customer_id,
        stripeSubscriptionId: data.stripe_subscription_id,
      },
    });
  } catch (error) {
    console.error('[Stripe] Subscription status error:', error);
    res.status(500).json({
      error: 'STATUS_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch subscription status',
    });
  }
});

// ─── Webhook ──────────────────────────────────────────────────────────────────

/**
 * POST /api/stripe/webhook
 * Stripe webhook endpoint — no auth, Stripe signs the request.
 * Requires raw body (express.raw middleware).
 */
router.post(
  '/webhook',
  webhookRateLimiter,
  express.raw({ type: 'application/json' }),
  async (req: Request, res: Response) => {
    const startTime = Date.now();

    if (!isStripeWebhookConfigured()) {
      console.warn(
        '[Stripe] Webhook unavailable because Stripe webhook configuration is incomplete'
      );
      res.status(503).json({ error: 'STRIPE_WEBHOOK_NOT_CONFIGURED', retryable: true });
      return;
    }

    const signatureHeader = req.headers['stripe-signature'] as string | undefined;

    if (!signatureHeader) {
      console.warn('[Stripe] Webhook missing stripe-signature header');
      res.status(400).json({ error: 'MISSING_SIGNATURE' });
      return;
    }

    // The app-level JSON parser preserves bytes before parsing this route body.
    const rawBody =
      (req as StripeWebhookRequest).rawBody ?? (Buffer.isBuffer(req.body) ? req.body : null);
    if (!rawBody) {
      res.status(400).json({ error: 'INVALID_BODY' });
      return;
    }

    const event = verifyStripeWebhookSignature(rawBody, signatureHeader);
    if (!event) {
      res.status(401).json({ error: 'INVALID_SIGNATURE' });
      return;
    }

    console.log('[Stripe] Webhook received:', { type: event.type, id: event.id, ip: req.ip });

    const result = await processStripeWebhook(event);
    const processingTimeMs = Date.now() - startTime;

    console.log('[Stripe] Webhook processed:', { ...result, processingTimeMs });

    const statusCode = result.error ? 500 : 200;
    res.status(statusCode).json({ received: true, ...result, processingTimeMs });
  }
);

export default router;

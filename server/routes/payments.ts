/**
 * ByeBut Backend - Mercado Pago Payment Routes
 *
 * REST API endpoints for:
 *  - POST /api/payments/subscription-plan   (suscripción corporativa recurrente)
 *  - POST /api/payments/family-subscription  (suscripción familiar Premium — NUEVO)
 *  - POST /api/payments/checkout             (pago único)
 *  - POST /api/payments/webhook              (receptor de webhooks MP)
 *  - GET  /api/payments/config               (claves públicas + tiers)
 */

import express, { Request, Response } from 'express';
import type { AppSegmentType } from '../../src/types';
import {
  createSubscriptionPlan,
  createFamilySubscription,
  createCheckoutPreference,
  processWebhook,
  verifyWebhookSignature,
  getTierPricing,
  getPublicKey,
  isConfigured,
  isProductionMode,
  isSimulationMode,
  type WebhookEvent,
} from '../services/mercadoPago.js';
import { FAMILY_PRICING, CORPORATE_TIERS, getCorporateTier } from '../config/pricing.js';
import { optionalAuth } from '../middleware/auth.js';
import { webhookRateLimiter } from '../middleware/rateLimiter.js';
import { validateWebhookSecurity } from '../middleware/webhookSecurity.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

// ─── Health / Config ────────────────────────────────────────────────────────

/**
 * GET /api/payments/config
 * Returns Mercado Pago configuration (public key, tiers, status)
 */
router.get('/config', (_req: Request, res: Response) => {
  res.json({
    configured: isConfigured(),
    productionMode: isProductionMode(),
    simulationMode: isSimulationMode(),
    publicKey: getPublicKey(),
    // Tiers corporativos desde fuente única de verdad
    tiers: CORPORATE_TIERS.filter((t) => t.label !== 'Custom').map((t) => ({
      minSeats: t.minSeats,
      maxSeats: t.maxSeats === Infinity ? null : t.maxSeats,
      usdMonthlyPerSeat: t.monthlyPerSeatUSD,
      usdAnnualPerSeat: t.annualPerSeatUSD,
      discountPct: t.discountPct,
      name: t.label,
    })),
    // Precios familia desde fuente única de verdad
    familyPlans: {
      free:    { monthlyUSD: FAMILY_PRICING.free.monthlyUSD, trialDays: FAMILY_PRICING.free.trialDays },
      premium: { monthlyUSD: FAMILY_PRICING.premium.monthlyUSD, annualUSD: FAMILY_PRICING.premium.annualUSD, trialDays: FAMILY_PRICING.premium.trialDays },
    },
    supportedCurrencies: ['ARS', 'BRL', 'USD', 'MXN', 'COP', 'CLP', 'PEN', 'UYU'],
    supportedSegments: ['enterprise', 'hospital', 'government', 'office', 'family'],
  });
});

// ─── Subscription Plan (Recurring Auto-Debit) ──────────────────────────────

/**
 * POST /api/payments/subscription-plan
 * Creates a recurring subscription plan in Mercado Pago
 * Body: { reason, payerEmail, seats, amountPerSeat, totalAmount, currency, billingCycle, clientName, segment, taxId }
 */
router.post('/subscription-plan', optionalAuth, async (req: Request, res: Response) => {
  try {
    const {
      reason,
      payerEmail,
      seats,
      amountPerSeat,
      totalAmount,
      currency,
      billingCycle,
      clientName,
      segment,
      taxId,
    } = req.body;

    // Validation
    if (!payerEmail || !seats || !totalAmount || !currency) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Missing required fields: payerEmail, seats, totalAmount, currency',
      });
      return;
    }

    const externalReference = `BB-${clientName?.substring(0, 4).toUpperCase() || 'CLNT'}-${Date.now().toString().slice(-8)}`;

    const plan = await createSubscriptionPlan({
      reason: reason || `Suscripción ByeBut Enterprise — ${clientName || 'Cliente'}`,
      externalReference,
      payerEmail,
      seats,
      amountPerSeat,
      totalAmount,
      currency,
      billingCycle: billingCycle || 'monthly',
      backUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/success`,
      clientName: clientName || 'Cliente',
      segment: (segment as AppSegmentType) || 'enterprise',
      taxId: taxId || '',
    });

    res.status(201).json({
      success: true,
      plan,
      pricing: getTierPricing(seats),
    });
  } catch (error) {
    console.error('[Payments] Error creating subscription plan:', error);
    res.status(500).json({
      error: 'SUBSCRIPTION_CREATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to create subscription plan',
    });
  }
});

// ─── Family Premium Subscription ────────────────────────────────────────────

/**
 * POST /api/payments/family-subscription
 * Crea una suscripción recurrente para el plan Premium Familiar.
 * Precio y trial vienen de server/config/pricing.ts (fuente única de verdad).
 * Body: { payerEmail, billingCycle, currency, externalReference? }
 */
router.post('/family-subscription', optionalAuth, async (req: Request, res: Response) => {
  try {
    const { payerEmail, billingCycle, currency, externalReference } = req.body;

    if (!payerEmail) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'payerEmail es requerido' });
      return;
    }

    const ref = externalReference || `BB-FAM-${Date.now().toString().slice(-10)}`;
    const plan = await createFamilySubscription({ payerEmail, billingCycle: billingCycle || 'annual', currency: currency || 'USD', externalReference: ref });

    res.status(201).json({ success: true, plan, pricing: { monthlyUSD: FAMILY_PRICING.premium.monthlyUSD, annualUSD: FAMILY_PRICING.premium.annualUSD, trialDays: FAMILY_PRICING.premium.trialDays } });
  } catch (error) {
    console.error('[Payments] Error creating family subscription:', error);
    res.status(500).json({
      error: 'FAMILY_SUBSCRIPTION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to create family subscription',
    });
  }
});

// ─── Subscription Status ──────────────────────────────────────────────────────

/**
 * GET /api/payments/subscription/status
 * Get current subscription status for the authenticated user
 */
router.get('/subscription/status', optionalAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const externalReference = req.query.external_reference as string;

    if (!userId && !externalReference) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Either authentication or external_reference query parameter is required',
      });
      return;
    }

    let query = supabaseAdmin.from('subscriptions').select('*');

    if (userId) {
      query = query.eq('user_id', userId);
    } else if (externalReference) {
      query = query.eq('external_reference', externalReference);
    }

    const { data, error } = await query.order('created_at', { ascending: false }).limit(1).single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No subscription found
        res.status(200).json({
          exists: false,
          subscription: null,
        });
        return;
      }
      throw error;
    }

    res.status(200).json({
      exists: true,
      subscription: {
        id: data.id,
        status: data.status,
        planType: data.plan_type,
        externalReference: data.external_reference,
        activatedAt: data.activated_at,
        currentPeriodEndsAt: data.current_period_ends_at,
        maxDevices: data.max_devices,
        amount: data.amount,
        currency: data.currency,
      },
    });
  } catch (error) {
    console.error('[Payments] Error fetching subscription status:', error);
    res.status(500).json({
      error: 'STATUS_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch subscription status',
    });
  }
});

// ─── One-Time Checkout ──────────────────────────────────────────────────────

/**
 * POST /api/payments/checkout
 * Creates a one-time checkout preference
 */
router.post('/checkout', optionalAuth, async (req: Request, res: Response) => {
  try {
    const { items, payerEmail, externalReference } = req.body;

    if (!items?.length || !payerEmail) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'items and payerEmail are required',
      });
      return;
    }

    const preference = await createCheckoutPreference({
      items: items.map((item: any) => ({
        title: item.title,
        quantity: item.quantity || 1,
        unitPrice: item.unitPrice,
        currencyId: item.currencyId || 'ARS',
      })),
      payerEmail,
      externalReference: externalReference || `BB-ONCE-${Date.now()}`,
      backUrls: {
        success: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/success`,
        failure: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/failure`,
        pending: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/pending`,
      },
      autoReturn: 'approved',
    });

    res.status(201).json({
      success: true,
      preference,
    });
  } catch (error) {
    console.error('[Payments] Error creating checkout:', error);
    res.status(500).json({
      error: 'CHECKOUT_CREATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to create checkout',
    });
  }
});

// ─── Webhook Receiver ───────────────────────────────────────────────────────

/**
 * POST /api/payments/webhook
 * Mercado Pago webhook endpoint (no auth required - MP signs requests)
 * 
 * Enhanced with:
 * - Rate limiting (prevent DoS)
 * - Timestamp validation (prevent replay attacks)
 * - Signature validation (HMAC-SHA256)
 * - Idempotency checking (prevent double-spending)
 * 
 * Security: P1.4 - Replay attack prevention
 */
router.post(
  '/webhook',
  webhookRateLimiter,
  validateWebhookSecurity({
    maxTimestampAgeSeconds: 300, // 5 minutos
    secret: process.env.MERCADOPAGO_WEBHOOK_SECRET || '',
    clockSkewToleranceSeconds: 60, // 1 minuto de tolerancia
    redis: process.env.REDIS_URL ? { url: process.env.REDIS_URL } : undefined,
  }),
  async (req: Request, res: Response) => {
    const startTime = Date.now();
    const requestId = req.webhookMetadata?.request_id || `wh-${Date.now()}`;
    
    try {
      // Build event object
      const event: WebhookEvent = {
        id: req.body.id || requestId,
        topic: req.body.topic || req.body.type || 'payment',
        resource: req.body.resource || req.body.data?.id || '',
        action: req.body.action || req.body.live_mode?.toString() || 'unknown',
        receivedAt: new Date().toISOString(),
      };

      console.log('[Payments] ✅ Webhook validated and received:', {
        topic: event.topic,
        action: event.action,
        resource: event.resource,
        timestamp_age: req.webhookMetadata?.timestamp_age,
        request_id: requestId,
        ip: req.ip,
      });

      // Process webhook (includes idempotency handling)
      const result = await processWebhook(event);

      const processingTime = Date.now() - startTime;
      console.log('[Payments] Webhook processed:', {
        handled: result.handled,
        action: result.action,
        idempotent: result.idempotent,
        processingTimeMs: processingTime,
        request_id: requestId,
      });

      // Log audit trail if needed
      if (req.auditLog) {
        console.warn('[Security Audit]', {
          ...req.auditLog,
          processed: true,
          request_id: requestId,
        });
      }

      // Always return 200 quickly to acknowledge receipt
      res.status(200).json({
        received: true,
        ...result,
        processingTimeMs: processingTime,
        request_id: requestId,
      });
    } catch (error) {
      const processingTime = Date.now() - startTime;
      console.error('[Payments] Webhook processing error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        processingTimeMs: processingTime,
        ip: req.ip,
        request_id: requestId,
      });
      
      // Always return 200 to acknowledge receipt - MP will retry on 5xx
      res.status(200).json({ 
        received: true, 
        handled: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        processingTimeMs: processingTime,
        request_id: requestId,
      });
    }
  }
);

export default router;


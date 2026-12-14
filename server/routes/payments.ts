/**
 * ByeBut Backend - Mercado Pago Payment Routes
 *
 * REST API endpoints for:
 *  - POST /api/payments/subscription-plan   (suscripción corporativa recurrente)
 *  - POST /api/payments/family-subscription  (suscripción familiar Premium — NUEVO)
 *  - POST /api/payments/checkout             (pago único)
 *  - POST /api/payments/webhook              (receptor de webhooks MP)
 *  - GET  /api/payments/config               (claves públicas + tiers)
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import express, { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import {
  createSubscriptionPlan,
  createFamilySubscription,
  createFamilySubscriptionWithCardToken,
  createSubscriptionWithCardToken,
  createCheckoutPreference,
  createOrder,
  getOrder,
  processWebhook,
  verifyWebhookSignature,
  getTierPricing,
  getPublicKey,
  isConfigured,
  isProductionMode,
  isSandboxMode,
  isSimulationMode,
  getPaymentById,
  searchPayments,
  searchPaymentsPaginated,
  getRevenueMetrics,
  getApprovalRateByMethod,
  getRecentPayments,
  getPaymentsBySubscription,
  getRecurringPayments,
  searchPaymentsByEmail,
  cancelPayment,
  refundPayment,
  partialRefundPayment,
  getRefundDetails,
  checkAvailableBalance,
  cancelExpiredPayments,
  validateCardToken,
  calculateProrating,
  changeFamilyPlanWithProrating,
  changeEnterprisePlanWithProrating,
  type WebhookEvent,
} from '../services/mercadoPago.js';
import { stateEngine } from '../services/paymentStateEngine.js';
import {
  logWebhookEvent,
  isWebhookProcessed,
  markWebhookEventAsProcessed,
  recordWebhookError,
} from '../services/webhookEventLogger.js';
import {
  mapMpStatusToState,
  updateBillingLedgerFromWebhook,
  activateSubscriptionIfEligible,
  syncSubscriptionToUserMetadata,
} from '../services/webhookPaymentProcessor.js';
import {
  FAMILY_PRICING,
  CORPORATE_TIERS,
  getCorporateTier,
  getFamilyPlanPrice,
} from '../config/pricing.js';
import { optionalAuth, requireAuth, requireAdmin } from '../middleware/auth.js';

// Constants
const PAYMENTS_API_PREFIX = '/api/payments';
const WEBHOOK_ENDPOINT = '/webhook';
const CONFIG_ENDPOINT = '/config';
const NOT_FOUND_STATUS = 404;
const NOT_FOUND_ERROR = 'NOT_FOUND';
const FAMILY_PREMIUM_PLAN_ID = FAMILY_PRICING.premium.id;
const FAMILY_BASIC_PLAN_ID = FAMILY_PRICING.basic.id;
const FAMILY_PAYABLE_PLAN_IDS: ReadonlySet<string> = new Set([
  FAMILY_PREMIUM_PLAN_ID,
  FAMILY_BASIC_PLAN_ID,
]);
const SUPPORTED_BILLING_CYCLES = new Set(['monthly', 'annual']);
import { webhookRateLimiter } from '../middleware/rateLimiter.js';
import { validateWebhookSecurity } from '../middleware/webhookSecurity.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

const SIMULATION_MODE = process.env.FORCE_SIMULATION_MODE === 'true';

function canManagePayment(req: Request, payment: unknown): boolean {
  if (SIMULATION_MODE) return true;
  if (req.user?.role === 'admin') return true;
  const payerEmail = (
    payment as { payer?: { email?: string } } | null
  )?.payer?.email?.toLowerCase();
  const userEmail = req.user?.email?.toLowerCase();
  return !!payerEmail && !!userEmail && payerEmail === userEmail;
}

const paymentOpLocks = new Map<string, Promise<void>>();

async function withPaymentLock<T>(paymentId: string, fn: () => Promise<T>): Promise<T> {
  const prev = paymentOpLocks.get(paymentId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => current);
  paymentOpLocks.set(paymentId, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (paymentOpLocks.get(paymentId) === tail) {
      paymentOpLocks.delete(paymentId);
    }
  }
}

// ─── Zod Schemas for Validation ────────────────────────────────────────────

/**
 * Schema para validar body de POST /api/payments/family-subscription
 */
const FamilySubscriptionRequestSchema = z.object({
  planId: z.string().min(1, 'planId is required'),
  payerEmail: z.string().email('payerEmail must be a valid email'),
  billingCycle: z.enum(['monthly', 'annual']),
  currency: z.string().length(3).toUpperCase().default('UYU'),
  externalReference: z.string().optional(),
});

/**
 * Schema para validar body de POST /api/payments/checkout
 */
const CheckoutRequestSchema = z.object({
  items: z
    .array(
      z.object({
        title: z.string().min(1),
        quantity: z.number().positive().optional().default(1),
        unitPrice: z.number().positive(),
        currencyId: z.string().optional().default('UYU'),
      })
    )
    .min(1, 'At least one item is required'),
  payerEmail: z.string().email('payerEmail must be a valid email'),
  externalReference: z.string().optional(),
});

// ─── Health / Config ────────────────────────────────────────────────────────

/**
 * GET /api/payments/config
 * Returns Mercado Pago configuration (public key, tiers, status)
 * Mercado Pago is the PRIMARY payment provider
 */
router.get('/config', (_req: Request, res: Response) => {
  res.json({
    primaryProvider: 'mercadopago',
    configured: isConfigured(),
    productionMode: isProductionMode(),
    sandboxMode: isSandboxMode(),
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
    // Precios familia desde fuente única de verdad (UYU nativo y USD)
    familyPlans: {
      free: {
        monthlyUSD: FAMILY_PRICING.free.monthlyUSD,
        monthlyUYU: FAMILY_PRICING.free.monthlyUYU,
        trialDays: FAMILY_PRICING.free.trialDays,
      },
      premium: {
        monthlyUSD: FAMILY_PRICING.premium.monthlyUSD,
        annualUSD: FAMILY_PRICING.premium.annualUSD,
        monthlyUYU: FAMILY_PRICING.premium.monthlyUYU,
        annualUYU: FAMILY_PRICING.premium.annualUYU,
        trialDays: FAMILY_PRICING.premium.trialDays,
      },
    },
    defaultCurrency: 'UYU',
    supportedCurrencies: ['UYU', 'USD', 'ARS', 'BRL', 'MXN', 'COP', 'CLP', 'PEN'],
    supportedSegments: ['enterprise', 'hospital', 'government', 'office', 'family'],
  });
});

// ─── Subscription Plan (Recurring Auto-Debit) ──────────────────────────────

/**
 * POST /api/payments/subscription-plan
 * Creates a recurring subscription plan in Mercado Pago
 * Body: { reason, payerEmail, seats, amountPerSeat, totalAmount, currency, billingCycle, clientName, segment, taxId }
 */
// Creación de planes de suscripción con monto arbitrario = herramienta interna
// de ventas. Nunca pública: requireAdmin (en dev bypasea como el resto del admin).
router.post('/subscription-plan', requireAdmin, async (req: Request, res: Response) => {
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

    // Server-side coherence checks: el monto lo define ventas pero debe ser
    // internamente consistente (seats × amountPerSeat ≈ totalAmount).
    const seatsNum = Number(seats);
    const totalNum = Number(totalAmount);
    const perSeatNum = Number(amountPerSeat);
    const SUPPORTED_CURRENCIES = new Set(['UYU', 'USD', 'ARS', 'BRL', 'MXN', 'COP', 'CLP', 'PEN']);
    if (
      !Number.isInteger(seatsNum) ||
      seatsNum <= 0 ||
      seatsNum > 10000 ||
      !Number.isFinite(totalNum) ||
      totalNum <= 0 ||
      !SUPPORTED_CURRENCIES.has(String(currency).toUpperCase()) ||
      !['monthly', 'annual'].includes(String(billingCycle || 'monthly')) ||
      (Number.isFinite(perSeatNum) &&
        perSeatNum > 0 &&
        Math.abs(totalNum - seatsNum * perSeatNum) > Math.max(1, totalNum * 0.01))
    ) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message:
          'Invalid plan parameters: seats must be a positive integer, totalAmount positive, currency supported, billingCycle monthly|annual, and totalAmount must match seats × amountPerSeat.',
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
      backUrl: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/success`,
      clientName: clientName || 'Cliente',
      segment: (segment as 'enterprise' | 'family' | 'individual') || 'enterprise',
      taxId: taxId || '',
    });

    res.status(201).json({
      success: true,
      plan,
      pricing: getTierPricing(seats),
    });
  } catch (error) {
    console.error('[Payments] Error creating subscription plan:', error);
    const errorMessage =
      error instanceof Error ? error.message : 'Failed to create subscription plan';

    // Provide recovery path for user
    res.status(500).json({
      error: 'SUBSCRIPTION_CREATION_FAILED',
      message: errorMessage,
      recovery: {
        action: 'retry',
        suggestion: 'Por favor intenta nuevamente. Si el problema persiste, contacta a soporte.',
        supportContact: 'soporte@byebut.com',
      },
    });
  }
});

// ─── Family Premium Subscription ────────────────────────────────────────────

/**
 * POST /api/payments/family-subscription
 * Crea una suscripción recurrente para el plan Premium Familiar.
 * Precio y trial vienen de server/config/pricing.ts (fuente única de verdad).
 * Body: { planId, payerEmail, billingCycle, currency, externalReference? }
 * Auth: requireAuth (usuario DEBE estar autenticado)
 */
router.post('/family-subscription', requireAuth, async (req: Request, res: Response) => {
  try {
    // Validar body con Zod
    const parsed = FamilySubscriptionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Request body validation failed',
        details: parsed.error.issues,
      });
      return;
    }

    const { planId, payerEmail, billingCycle, currency, externalReference } = parsed.data;

    // Validar que el plan sea uno de los planes familiares pagables
    if (!FAMILY_PAYABLE_PLAN_IDS.has(planId)) {
      res.status(400).json({
        error: 'CHECKOUT_NOT_AVAILABLE',
        message: 'Solo los planes Familiar Básico y Premium pueden iniciar checkout.',
      });
      return;
    }

    const familyPlan =
      planId === FAMILY_BASIC_PLAN_ID ? FAMILY_PRICING.basic : FAMILY_PRICING.premium;
    const familyPlanId = familyPlan.id as 'family-basic' | 'family-premium';

    const ref = externalReference || `BB-FAM-${Date.now().toString().slice(-10)}`;

    // Doble trial: si el usuario ya consumió el trial local, MP no debe
    // regalar otro free_trial (mismo criterio que signup.ts /checkout).
    const { data: existingSub } = await supabaseAdmin
      .from('subscriptions')
      .select('trial_start_date, trial_end_date, trial_ends_at')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const alreadyHadTrial = Boolean(
      existingSub?.trial_start_date || existingSub?.trial_end_date || existingSub?.trial_ends_at
    );

    const plan = await createFamilySubscription({
      userId: req.user!.id,
      payerEmail,
      billingCycle,
      currency,
      externalReference: ref,
      trialDays: alreadyHadTrial ? 0 : undefined,
      planId: familyPlanId,
    });

    const planPricing = getFamilyPlanPrice(familyPlan, billingCycle, currency);

    // Retornar con estructura de checkout_url al top level
    res.status(201).json({
      success: true,
      checkout_url: plan.initPoint,
      preference_id: plan.id,
      plan,
      pricing: {
        planId: familyPlanId,
        billingCycle,
        currency: planPricing.currency,
        amount: planPricing.amount,
        amountUSD: billingCycle === 'annual' ? familyPlan.annualUSD : familyPlan.monthlyUSD,
        monthlyUSD: familyPlan.monthlyUSD,
        annualUSD: familyPlan.annualUSD,
        monthlyUYU: familyPlan.monthlyUYU,
        annualUYU: familyPlan.annualUYU,
        trialDays: familyPlan.trialDays,
      },
    });
  } catch (error) {
    console.error('[Payments] Error creating family subscription:', error);
    const errorMessage =
      error instanceof Error ? error.message : 'Failed to create family subscription';

    res.status(500).json({
      error: 'FAMILY_SUBSCRIPTION_FAILED',
      message: errorMessage,
      recovery: {
        action: 'retry',
        suggestion: 'Por favor intenta nuevamente. Si el problema persiste, contacta a soporte.',
        supportContact: 'soporte@byebut.com',
      },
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
        billingCycle: data.billing_cycle,
        trialEndsAt: data.trial_ends_at ?? null,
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

// ─── One-Time Checkout (Orders API - Enterprise Robust) ──────────────────

/**
 * POST /api/payments/checkout
 * Creates an order using Mercado Pago Orders API for enterprise robustness
 * Auth: requireAuth (usuario DEBE estar autenticado)
 */
router.post('/checkout', requireAuth, async (req: Request, res: Response) => {
  try {
    // Validar body con Zod
    const parsed = CheckoutRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Request body validation failed',
        details: parsed.error.issues,
      });
      return;
    }

    const { items, payerEmail, externalReference } = parsed.data;

    const order = await createOrder({
      items: items.map((item: any) => ({
        title: item.title,
        quantity: item.quantity || 1,
        unitPrice: item.unitPrice,
        currencyId: item.currencyId || 'ARS',
      })),
      payerEmail,
      externalReference: externalReference || `BB-ONCE-${Date.now()}`,
      backUrls: {
        success: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/success`,
        failure: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/failure`,
        pending: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/pending`,
      },
      autoReturn: 'approved',
    });

    res.status(201).json({
      success: true,
      checkout_url: order.initPoint,
      preference_id: order.id,
      order,
      apiType: 'orders-api', // Indicate we're using Orders API
    });
  } catch (error) {
    console.error('[Payments] Error creating order:', error);
    res.status(500).json({
      error: 'ORDER_CREATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to create order',
    });
  }
});

/**
 * GET /api/payments/order/:orderId
 * Get order details by ID
 */
router.get('/order/:orderId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'orderId is required',
      });
      return;
    }

    const normalizedOrderId = Array.isArray(orderId) ? orderId[0] : orderId;
    if (!normalizedOrderId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'orderId is required' });
      return;
    }
    const order = await getOrder(normalizedOrderId);

    res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    console.error('[Payments] Error fetching order:', error);
    res.status(500).json({
      error: 'ORDER_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch order',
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
 * - State machine transitions (legal state tracking)
 * - Audit trail (payment_state_transitions table)
 *
 * Security: P1.4 - Replay attack prevention + P1.5 - State machine validation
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
    const requestId = (req.headers['x-request-id'] as string) || `wh-${Date.now()}`;

    try {
      // Process webhook through unified service
      const result = await processWebhook(req.body);

      // If processing failed (e.g., billing_ledger unavailable), return 500 so provider retries
      if (!result.handled) {
        const processingTime = Date.now() - startTime;
        res.status(500).json({
          handled: false,
          error: result.error || 'webhook_processing_failed',
          processingTimeMs: processingTime,
          request_id: requestId,
        });
        return;
      }

      const processingTime = Date.now() - startTime;
      console.log('[Payments] ✅ Webhook processed successfully', {
        requestId,
        processingTimeMs: processingTime,
      });

      res.status(200).json({
        handled: true,
        processingTimeMs: processingTime,
        request_id: requestId,
      });
    } catch (error) {
      const processingTime = Date.now() - startTime;
      console.error('[Payments] ❌ Webhook processing error', {
        requestId,
        error: error instanceof Error ? error.message : 'Unknown error',
        processingTimeMs: processingTime,
        ip: req.ip,
      });

      // Return 500 so Mercado Pago will retry with exponential backoff
      res.status(500).json({
        handled: false,
        error: error instanceof Error ? error.message : 'webhook_processing_error',
        processingTimeMs: processingTime,
        request_id: requestId,
      });
    }
  }
);

// ─── Payment Management Endpoints ─────────────────────────────────────────────

/**
 * GET /api/payments/payment/:paymentId
 * Get payment details by ID
 */
router.get('/payment/:paymentId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId } = req.params;

    if (!paymentId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'paymentId is required',
      });
    }

    const normalizedPaymentId = Array.isArray(paymentId) ? paymentId[0] : paymentId;
    if (!normalizedPaymentId) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'paymentId is required' });
    }
    const payment = await getPaymentById(normalizedPaymentId);

    res.status(200).json({
      success: true,
      payment,
    });
  } catch (error) {
    console.error('[Payments] Error fetching payment:', error);
    res.status(500).json({
      error: 'PAYMENT_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch payment',
    });
  }

  return;
});

/**
 * GET /api/payments/search
 * Search payments with filters
 */
router.get('/search', requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      externalReference,
      status,
      payerId,
      paymentMethodId,
      beginDate,
      endDate,
      page = '0',
      pageSize = '50',
    } = req.query;

    const result = await searchPaymentsPaginated({
      externalReference: externalReference as string,
      status: status as string,
      payerId: payerId as string,
      paymentMethodId: paymentMethodId as string,
      beginDate: beginDate as string,
      endDate: endDate as string,
      page: parseInt(page as string),
      pageSize: parseInt(pageSize as string),
    });

    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error('[Payments] Error searching payments:', error);
    res.status(500).json({
      error: 'SEARCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to search payments',
    });
  }
});

/**
 * GET /api/payments/recent
 * Get recent payments (last 24 hours)
 */
router.get('/recent', requireAuth, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;

    const payments = await getRecentPayments(limit);

    res.status(200).json({
      success: true,
      payments: payments.results,
      total: payments.paging?.total || 0,
    });
  } catch (error) {
    console.error('[Payments] Error fetching recent payments:', error);
    res.status(500).json({
      error: 'RECENT_PAYMENTS_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch recent payments',
    });
  }
});

/**
 * GET /api/payments/subscription/:externalReference
 * Get payments for a specific subscription
 */
router.get(
  '/subscription/:externalReference',
  optionalAuth,
  async (req: Request, res: Response) => {
    try {
      const { externalReference } = req.params;

      if (!externalReference) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'externalReference is required',
        });
      }

      const normalizedExternalReference = Array.isArray(externalReference)
        ? externalReference[0]
        : externalReference;
      if (!normalizedExternalReference) {
        return res
          .status(400)
          .json({ error: 'VALIDATION_ERROR', message: 'externalReference is required' });
      }
      const payments = await getPaymentsBySubscription(normalizedExternalReference);

      res.status(200).json({
        success: true,
        payments,
        total: payments.length,
      });
    } catch (error) {
      console.error('[Payments] Error fetching subscription payments:', error);
      res.status(500).json({
        error: 'SUBSCRIPTION_PAYMENTS_FAILED',
        message: error instanceof Error ? error.message : 'Failed to fetch subscription payments',
      });
    }

    return;
  }
);

/**
 * GET /api/payments/recurring
 * Get recurring payments
 */
router.get('/recurring', requireAuth, async (req: Request, res: Response) => {
  try {
    const days = parseInt(req.query.days as string) || 30;

    const payments = await getRecurringPayments(days);

    res.status(200).json({
      success: true,
      payments: payments.results,
      total: payments.paging?.total || 0,
    });
  } catch (error) {
    console.error('[Payments] Error fetching recurring payments:', error);
    res.status(500).json({
      error: 'RECURRING_PAYMENTS_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch recurring payments',
    });
  }
});

/**
 * GET /api/payments/email/:payerEmail
 * Search payments by payer email
 */
router.get('/email/:payerEmail', requireAuth, async (req: Request, res: Response) => {
  try {
    const { payerEmail } = req.params;

    if (!payerEmail) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'payerEmail is required',
      });
    }

    const normalizedPayerEmail = Array.isArray(payerEmail) ? payerEmail[0] : payerEmail;
    if (!normalizedPayerEmail) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'payerEmail is required' });
    }
    const payments = await searchPaymentsByEmail(normalizedPayerEmail);

    res.status(200).json({
      success: true,
      payments,
      total: payments.length,
    });
  } catch (error) {
    console.error('[Payments] Error searching payments by email:', error);
    res.status(500).json({
      error: 'EMAIL_SEARCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to search payments by email',
    });
  }

  return;
});

/**
 * GET /api/payments/metrics/revenue
 * Get revenue metrics for a date range
 */
router.get('/metrics/revenue', requireAuth, async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'startDate and endDate are required (ISO 8601 format)',
      });
    }

    const start = new Date(startDate as string);
    const end = new Date(endDate as string);

    const metrics = await getRevenueMetrics(start, end);

    res.status(200).json({
      success: true,
      metrics,
    });
  } catch (error) {
    console.error('[Payments] Error fetching revenue metrics:', error);
    res.status(500).json({
      error: 'REVENUE_METRICS_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch revenue metrics',
    });
  }

  return;
});

/**
 * GET /api/payments/metrics/approval-rate
 * Get approval rate by payment method
 */
router.get('/metrics/approval-rate', requireAuth, async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'startDate and endDate are required (ISO 8601 format)',
      });
    }

    const start = new Date(startDate as string);
    const end = new Date(endDate as string);

    const approvalRates = await getApprovalRateByMethod(start, end);

    res.status(200).json({
      success: true,
      approvalRates,
    });
  } catch (error) {
    console.error('[Payments] Error fetching approval rates:', error);
    res.status(500).json({
      error: 'APPROVAL_RATE_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch approval rates',
    });
  }

  return;
});

// ─── Refund and Cancellation Endpoints ───────────────────────────────────────

/**
 * POST /api/payments/cancel-payment
 * Cancel a payment (only for pending or in_process payments)
 */
router.post('/cancel-payment', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId, reason } = req.body;
    const userId = req.user?.id;

    if (!paymentId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'paymentId is required',
      });
    }

    // Verificar estado del pago antes de cancelar
    const payment = await getPaymentById(paymentId);

    if (!canManagePayment(req, payment)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to manage this payment',
      });
    }

    if (payment.status !== 'pending' && payment.status !== 'in_process') {
      return res.status(400).json({
        error: 'INVALID_STATUS',
        message: `Cannot cancel payment with status ${payment.status}. Only pending or in_process payments can be cancelled.`,
      });
    }

    const cancelledPayment = await withPaymentLock(paymentId, () => cancelPayment(paymentId));

    // Actualizar suscripción si aplica
    if (payment.external_reference) {
      await supabaseAdmin
        .from('subscriptions')
        .update({
          status: 'cancelled',
          updated_at: new Date().toISOString(),
        })
        .eq('external_reference', payment.external_reference);
    }

    // Log de cancelación
    if (userId) {
      await supabaseAdmin.from('cancellation_log').insert({
        user_id: userId,
        payment_id: paymentId,
        reason: reason || 'Cliente solicitó cancelación',
        original_status: payment.status,
        cancelled_at: new Date().toISOString(),
      });
    }

    res.status(200).json({
      success: true,
      payment: cancelledPayment,
    });
  } catch (error) {
    console.error('[Payments] Error cancelling payment:', error);
    res.status(500).json({
      error: 'CANCELLATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to cancel payment',
    });
  }

  return;
});

/**
 * POST /api/payments/refund-payment
 * Full refund of a payment
 */
router.post('/refund-payment', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId, reason } = req.body;
    const userId = req.user?.id;

    if (!paymentId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'paymentId is required',
      });
    }

    // Verificar estado del pago
    const payment = await getPaymentById(paymentId);

    if (!canManagePayment(req, payment)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to manage this payment',
      });
    }

    if (payment.status !== 'approved') {
      return res.status(400).json({
        error: 'INVALID_STATUS',
        message: `Cannot refund payment with status ${payment.status}. Only approved payments can be refunded.`,
      });
    }

    // Verificar límite de 180 días
    const daysSinceApproval = Math.floor(
      (Date.now() - new Date(payment.date_created ?? 0).getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysSinceApproval > 180) {
      return res.status(400).json({
        error: 'REFUND_TOO_OLD',
        message: 'El pago tiene más de 180 días y no puede ser reembolsado',
      });
    }

    const refundResult = await withPaymentLock(paymentId, async () => {
      const { data: existingRefunds } = await supabaseAdmin
        .from('refund_log')
        .select('id')
        .eq('payment_id', paymentId)
        .eq('refund_type', 'total')
        .limit(1);

      if (existingRefunds && existingRefunds.length > 0) {
        return { idempotent: true as const };
      }

      const refund = await refundPayment(paymentId);

      if (userId) {
        await supabaseAdmin.from('refund_log').insert({
          user_id: userId,
          payment_id: paymentId,
          refund_amount: payment.transaction_amount ?? 0,
          original_amount: payment.transaction_amount ?? 0,
          reason: reason || 'Reembolso total',
          refund_type: 'total',
          refunded_at: new Date().toISOString(),
        });
      }

      return { refund };
    });

    res.status(200).json({
      success: true,
      ...('idempotent' in refundResult
        ? { idempotent: true }
        : { refund: (refundResult as { refund: unknown }).refund }),
    });
  } catch (error) {
    console.error('[Payments] Error refunding payment:', error);
    res.status(500).json({
      error: 'REFUND_FAILED',
      message: error instanceof Error ? error.message : 'Failed to refund payment',
    });
  }

  return;
});

/**
 * POST /api/payments/partial-refund
 * Partial refund of a payment
 */
router.post('/partial-refund', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId, amount, reason } = req.body;
    const userId = req.user?.id;

    if (!paymentId || !amount) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'paymentId and amount are required',
      });
    }

    // Verificar estado del pago
    const payment = await getPaymentById(paymentId);

    if (!canManagePayment(req, payment)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to manage this payment',
      });
    }

    if (payment.status !== 'approved') {
      return res.status(400).json({
        error: 'INVALID_STATUS',
        message: `Cannot refund payment with status ${payment.status}. Only approved payments can be refunded.`,
      });
    }

    // Verificar límite de 180 días
    const daysSinceApproval = Math.floor(
      (Date.now() - new Date(payment.date_created ?? 0).getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysSinceApproval > 180) {
      return res.status(400).json({
        error: 'REFUND_TOO_OLD',
        message: 'El pago tiene más de 180 días y no puede ser reembolsado',
      });
    }

    // Verificar que el monto no exceda el original
    if (amount > (payment.transaction_amount ?? 0)) {
      return res.status(400).json({
        error: 'REFUND_EXCEEDS_AMOUNT',
        message: 'El monto a reembolsar excede el monto original',
      });
    }

    const refund = await withPaymentLock(paymentId, () =>
      partialRefundPayment(paymentId, amount, reason)
    );

    // Log de reembolso parcial
    if (userId) {
      await supabaseAdmin.from('refund_log').insert({
        user_id: userId,
        payment_id: paymentId,
        refund_amount: amount,
        original_amount: payment.transaction_amount,
        reason: reason || 'Reembolso parcial',
        refund_type: 'partial',
        refunded_at: new Date().toISOString(),
      });
    }

    res.status(200).json({
      success: true,
      refund,
    });
  } catch (error) {
    console.error('[Payments] Error processing partial refund:', error);
    res.status(500).json({
      error: 'PARTIAL_REFUND_FAILED',
      message: error instanceof Error ? error.message : 'Failed to process partial refund',
    });
  }

  return;
});

/**
 * POST /api/payments/refund-with-balance-check
 * Refund with balance verification
 */
router.post('/refund-with-balance-check', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId, amount } = req.body;

    if (!paymentId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'paymentId is required',
      });
    }

    // Obtener monto del pago si no se especifica
    const payment = await getPaymentById(paymentId);

    if (!canManagePayment(req, payment)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to manage this payment',
      });
    }
    const refundAmount = amount || payment.transaction_amount;

    // Verificar saldo disponible
    const hasBalance = await checkAvailableBalance(refundAmount);

    if (!hasBalance) {
      return res.status(400).json({
        error: 'INSUFFICIENT_BALANCE',
        message: 'Saldo insuficiente para procesar el reembolso',
      });
    }

    // Procesar reembolso
    const refund = await withPaymentLock(paymentId, () => refundPayment(paymentId));

    res.status(200).json({
      success: true,
      refund,
    });
  } catch (error) {
    console.error('[Payments] Error refunding with balance check:', error);
    res.status(500).json({
      error: 'REFUND_WITH_BALANCE_CHECK_FAILED',
      message: error instanceof Error ? error.message : 'Failed to refund',
    });
  }

  return;
});

/**
 * GET /api/payments/refund-details/:paymentId
 * Get refund details for a payment
 */
router.get('/refund-details/:paymentId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId } = req.params;

    if (!paymentId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'paymentId is required',
      });
    }

    const normalizedPaymentId = Array.isArray(paymentId) ? paymentId[0] : paymentId;
    if (!normalizedPaymentId) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'paymentId is required' });
    }
    const details = await getRefundDetails(normalizedPaymentId);

    res.status(200).json({
      success: true,
      details,
    });
  } catch (error) {
    console.error('[Payments] Error fetching refund details:', error);
    res.status(500).json({
      error: 'REFUND_DETAILS_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch refund details',
    });
  }

  return;
});

/**
 * POST /api/payments/cancel-expired
 * Cancel expired payments (admin only)
 */
router.post('/cancel-expired', requireAuth, async (req: Request, res: Response) => {
  try {
    // Verificar que sea admin
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Only admins can cancel expired payments',
      });
    }

    const result = await cancelExpiredPayments();

    res.status(200).json({
      ...result,
      success: true,
    });
  } catch (error) {
    console.error('[Payments] Error cancelling expired payments:', error);
    res.status(500).json({
      error: 'CANCEL_EXPIRED_FAILED',
      message: error instanceof Error ? error.message : 'Failed to cancel expired payments',
    });
  }

  return;
});

// ─── Card Token Endpoints ───────────────────────────────────────────────────────

/**
 * POST /api/payments/family-subscription-with-card
 * Create family subscription with card token (CRITICAL for associated plans)
 */
router.post('/family-subscription-with-card', requireAuth, async (req: Request, res: Response) => {
  try {
    const { payerEmail, billingCycle, currency, externalReference, cardTokenId, planId } = req.body;

    if (!payerEmail || !cardTokenId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'payerEmail and cardTokenId are required',
      });
    }

    const familyPlan =
      planId === FAMILY_BASIC_PLAN_ID ? FAMILY_PRICING.basic : FAMILY_PRICING.premium;

    if (req.user?.email && payerEmail.toLowerCase() !== req.user.email.toLowerCase()) {
      return res.status(403).json({
        error: 'PAYER_MISMATCH',
        message: 'payerEmail must match the authenticated account',
      });
    }

    // Validate card token format
    const tokenValidation = await validateCardToken(cardTokenId);
    if (!tokenValidation.valid) {
      return res.status(400).json({
        error: 'INVALID_CARD_TOKEN',
        message: tokenValidation.error || 'Invalid card token format',
      });
    }

    const ref = externalReference || `BB-FAM-${Date.now().toString().slice(-10)}`;

    // Doble trial (mismo criterio que /family-subscription y signup.ts).
    const { data: existingSub } = await supabaseAdmin
      .from('subscriptions')
      .select('trial_start_date, trial_end_date, trial_ends_at')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const alreadyHadTrial = Boolean(
      existingSub?.trial_start_date || existingSub?.trial_end_date || existingSub?.trial_ends_at
    );

    const plan = await createFamilySubscriptionWithCardToken({
      payerEmail,
      billingCycle: billingCycle || 'annual',
      currency: currency || 'USD',
      externalReference: ref,
      cardTokenId,
      trialDays: alreadyHadTrial ? 0 : undefined,
      planId: familyPlan.id as 'family-basic' | 'family-premium',
    });

    res.status(201).json({
      success: true,
      plan,
      pricing: {
        planId: familyPlan.id,
        monthlyUSD: familyPlan.monthlyUSD,
        annualUSD: familyPlan.annualUSD,
        trialDays: familyPlan.trialDays,
      },
    });
  } catch (error) {
    console.error('[Payments] Error creating family subscription with card:', error);
    res.status(500).json({
      error: 'FAMILY_SUBSCRIPTION_CARD_FAILED',
      message:
        error instanceof Error ? error.message : 'Failed to create family subscription with card',
    });
  }

  return;
});

/**
 * POST /api/payments/subscription-with-card
 * Create enterprise subscription with card token
 */
router.post('/subscription-with-card', requireAuth, async (req: Request, res: Response) => {
  try {
    const { preapprovalPlanId, cardTokenId, payerEmail, externalReference, reason } = req.body;

    if (!preapprovalPlanId || !cardTokenId || !payerEmail) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'preapprovalPlanId, cardTokenId, and payerEmail are required',
      });
    }

    // Validate card token format
    const tokenValidation = await validateCardToken(cardTokenId);
    if (!tokenValidation.valid) {
      return res.status(400).json({
        error: 'INVALID_CARD_TOKEN',
        message: tokenValidation.error || 'Invalid card token format',
      });
    }

    const ref = externalReference || `BB-ENT-${Date.now().toString().slice(-10)}`;
    const plan = await createSubscriptionWithCardToken({
      preapprovalPlanId,
      cardTokenId,
      payerEmail,
      externalReference: ref,
      reason: reason || 'ByeBut Enterprise Subscription',
    });

    res.status(201).json({
      success: true,
      plan,
    });
  } catch (error) {
    console.error('[Payments] Error creating subscription with card:', error);
    res.status(500).json({
      error: 'SUBSCRIPTION_CARD_FAILED',
      message: error instanceof Error ? error.message : 'Failed to create subscription with card',
    });
  }

  return;
});

/**
 * POST /api/payments/validate-card-token
 * Validate a card token before using it
 */
router.post('/validate-card-token', requireAuth, async (req: Request, res: Response) => {
  try {
    const { cardTokenId } = req.body;

    if (!cardTokenId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'cardTokenId is required',
      });
    }

    const validation = await validateCardToken(cardTokenId);

    res.status(200).json({
      success: true,
      validation,
    });
  } catch (error) {
    console.error('[Payments] Error validating card token:', error);
    res.status(500).json({
      error: 'CARD_TOKEN_VALIDATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to validate card token',
    });
  }

  return;
});

// ─── Prorating Endpoints ───────────────────────────────────────────────────────

/**
 * POST /api/payments/calculate-prorating
 * Calculate prorating for plan change
 */
router.post('/calculate-prorating', requireAuth, async (req: Request, res: Response) => {
  try {
    const { subscriptionId, newPlanAmount } = req.body;

    if (!subscriptionId || !newPlanAmount) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'subscriptionId and newPlanAmount are required',
      });
    }

    const proratingCalc = await calculateProrating(subscriptionId, newPlanAmount);

    res.status(200).json({
      success: true,
      prorating: proratingCalc,
    });
  } catch (error) {
    console.error('[Payments] Error calculating prorating:', error);
    res.status(500).json({
      error: 'PRORATING_CALCULATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to calculate prorating',
    });
  }

  return;
});

/**
 * POST /api/payments/change-family-plan
 * Change family plan with prorating
 */
router.post('/change-family-plan', requireAuth, async (req: Request, res: Response) => {
  try {
    const { subscriptionId, newBillingCycle, enableProrating = true } = req.body;
    const userId = req.user?.id;

    if (!subscriptionId || !newBillingCycle) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'subscriptionId and newBillingCycle are required',
      });
    }

    const result = await changeFamilyPlanWithProrating({
      subscriptionId,
      newBillingCycle,
      enableProrating,
      userId,
    });

    res.status(200).json({
      ...result,
      success: true,
    });
  } catch (error) {
    console.error('[Payments] Error changing family plan:', error);
    res.status(500).json({
      error: 'FAMILY_PLAN_CHANGE_FAILED',
      message: error instanceof Error ? error.message : 'Failed to change family plan',
    });
  }

  return;
});

/**
 * POST /api/payments/change-enterprise-plan
 * Change enterprise plan with prorating
 */
router.post('/change-enterprise-plan', requireAuth, async (req: Request, res: Response) => {
  try {
    const { subscriptionId, newSeats, newBillingCycle, enableProrating = true } = req.body;
    const userId = req.user?.id;

    if (!subscriptionId || !newSeats || !newBillingCycle) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'subscriptionId, newSeats, and newBillingCycle are required',
      });
    }

    const result = await changeEnterprisePlanWithProrating({
      subscriptionId,
      newSeats,
      newBillingCycle,
      enableProrating,
      userId,
    });

    res.status(200).json({
      ...result,
      success: true,
    });
  } catch (error) {
    console.error('[Payments] Error changing enterprise plan:', error);
    res.status(500).json({
      error: 'ENTERPRISE_PLAN_CHANGE_FAILED',
      message: error instanceof Error ? error.message : 'Failed to change enterprise plan',
    });
  }

  return;
});

// ─── Invoice Endpoints ───────────────────────────────────────────────────────

import {
  generateInvoice,
  getUserInvoices,
  getInvoiceById,
  regenerateInvoice,
} from '../services/invoiceService.js';

/**
 * GET /api/payments/invoices
 * Get all invoices for the authenticated user
 */
router.get('/invoices', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
    }

    const invoices = await getUserInvoices(userId);

    res.status(200).json({
      success: true,
      invoices,
      total: invoices.length,
    });
  } catch (error) {
    console.error('[Payments] Error fetching invoices:', error);
    res.status(500).json({
      error: 'INVOICES_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch invoices',
    });
  }

  return;
});

/**
 * POST /api/payments/invoices/generate
 * Generate an invoice for a payment
 */
router.post('/invoices/generate', requireAuth, async (req: Request, res: Response) => {
  try {
    const { payment_id, user_id } = req.body;
    const userId = req.user?.id;

    if (!payment_id) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'payment_id is required',
      });
    }

    const targetUserId = userId || user_id;
    if (!targetUserId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'user_id is required',
      });
    }

    const invoice = await generateInvoice(payment_id, targetUserId);

    res.status(201).json({
      success: true,
      invoice,
    });
  } catch (error) {
    console.error('[Payments] Error generating invoice:', error);
    res.status(500).json({
      error: 'INVOICE_GENERATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to generate invoice',
    });
  }

  return;
});

/**
 * GET /api/payments/invoices/:id
 * Get invoice by ID
 */
router.get('/invoices/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    const invoiceId = Array.isArray(id) ? id[0] : id;

    if (!invoiceId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'invoice id is required',
      });
    }

    const invoice = await getInvoiceById(invoiceId);

    // Verify user owns the invoice
    if (userId && invoice.user_id !== userId) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to access this invoice',
      });
    }

    res.status(200).json({
      success: true,
      invoice,
    });
  } catch (error) {
    console.error('[Payments] Error fetching invoice:', error);
    res.status(500).json({
      error: 'INVOICE_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch invoice',
    });
  }

  return;
});

/**
 * POST /api/payments/invoices/:id/regenerate
 * Regenerate an existing invoice
 */
router.post('/invoices/:id/regenerate', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    const invoiceId = Array.isArray(id) ? id[0] : id;

    if (!invoiceId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'invoice id is required',
      });
    }

    const invoice = await getInvoiceById(invoiceId);

    // Verify user owns the invoice
    if (userId && invoice.user_id !== userId) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to regenerate this invoice',
      });
    }

    const regeneratedInvoice = await regenerateInvoice(invoiceId);

    res.status(200).json({
      success: true,
      invoice: regeneratedInvoice,
    });
  } catch (error) {
    console.error('[Payments] Error regenerating invoice:', error);
    res.status(500).json({
      error: 'INVOICE_REGENERATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to regenerate invoice',
    });
  }

  return;
});

/**
 * POST /api/payments/cancel-subscription
 * Cancel a subscription (cancels at end of current period)
 */
router.post('/cancel-subscription', requireAuth, async (req: Request, res: Response) => {
  try {
    const { subscriptionId, reason } = req.body;
    const userId = req.user?.id;

    if (!subscriptionId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'subscriptionId is required',
      });
    }

    // Verify user owns the subscription
    const { data: subscription } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('id', subscriptionId)
      .single();

    if (!subscription) {
      return res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Subscription not found',
      });
    }

    if (userId && subscription.user_id !== userId) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to cancel this subscription',
      });
    }

    // Update subscription status to cancelled
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId);

    if (updateError) {
      console.error('[Payments] Error cancelling subscription:', updateError);
      throw updateError;
    }

    // Espejo a user_metadata.subscription — useSubscription lee metadata
    // primero; sin sync el usuario cancelado conservaría acceso hasta
    // expires_at aunque la tabla diga cancelled.
    await syncSubscriptionToUserMetadata({
      userId: subscription.user_id,
      status: 'canceled',
      plan: subscription.plan_type || null,
      billingCycle: subscription.billing_cycle || null,
      expiresAt: subscription.current_period_ends_at || null,
      source: 'cancel_subscription',
    });

    // Log cancellation
    await supabaseAdmin.from('cancellation_log').insert({
      user_id: userId || subscription.user_id,
      subscription_id: subscriptionId,
      reason: reason || 'Cliente solicitó cancelación',
      cancelled_at: new Date().toISOString(),
    });

    console.log('[Payments] Subscription cancelled:', { subscriptionId, userId });

    res.status(200).json({
      success: true,
      message: 'Subscription cancelled successfully',
    });
  } catch (error) {
    console.error('[Payments] Error cancelling subscription:', error);
    res.status(500).json({
      error: 'CANCELLATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to cancel subscription',
    });
  }

  return;
});

export default router;

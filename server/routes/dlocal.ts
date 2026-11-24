/**
 * ByeBut Backend - dLocal Payment Routes
 *
 * REST API endpoints for:
 *  - GET  /api/dlocal/config          — public config & pricing
 *  - POST /api/dlocal/checkout        — create Checkout Session
 *  - GET  /api/dlocal/payment/:id    — get payment details
 *  - POST /api/dlocal/webhook         — dLocal webhook receiver
 *
 * Soporta Uruguay: Visa, Mastercard, OCA, Lider, American Express, Abitab, Redpagos
 *
 * Performance optimization applied: Optimize maintainability
 */

import express, { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import {
  createPayment,
  getPayment,
  processWebhook,
  validateWebhookSignature,
  isDLocalConfigured,
  isProductionMode,
  getDLocalConfig,
} from '../services/dlocal.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { webhookRateLimiter } from '../middleware/rateLimiter.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// ─── Zod Schemas for Validation ───────────────────────────────────────────

/**
 * Schema para validar body de POST /api/dlocal/checkout
 */
const CheckoutRequestSchema = z.object({
  amount: z.number().positive('amount must be positive'),
  currency: z.string().length(3).default('USD'),
  country: z.string().length(2).default('UY'),
  payer: z.object({
    name: z.string().min(1, 'payer name is required'),
    email: z.string().email('payer email must be valid'),
    document: z.string().optional(),
    address: z
      .object({
        state: z.string().optional(),
        city: z.string().optional(),
        zip_code: z.string().optional(),
        street: z.string().optional(),
        number: z.string().optional(),
      })
      .optional(),
  }),
  orderId: z.string().min(1, 'orderId is required'),
  paymentMethodId: z.enum(['CARD', 'TICKET']).optional(),
  description: z.string().optional(),
});

// ─── Health / Config ────────────────────────────────────────────────────────

/**
 * GET /api/dlocal/config
 * Returns dLocal configuration (status, country, currency, payment methods)
 */
router.get('/config', (_req: Request, res: Response) => {
  res.json({
    ...getDLocalConfig(),
    supportedCurrencies: ['USD', 'UYU'],
    supportedPaymentMethods: [
      {
        id: 'CARD',
        name: 'Credit/Debit Cards',
        methods: ['Visa', 'Mastercard', 'OCA', 'Lider', 'American Express'],
      },
      { id: 'TICKET', name: 'Cash Payments', methods: ['Abitab', 'Redpagos'] },
    ],
  });
});

// ─── Checkout (Payment Creation) ────────────────────────────────────────────

/**
 * POST /api/dlocal/checkout
 * Creates a payment using dLocal Checkout Redirect
 * Customer is redirected to dLocal's hosted checkout page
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

    const { amount, currency, country, payer, orderId, paymentMethodId, description } = parsed.data;

    // Generate notification URL
    const notificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/api/dlocal/webhook`;
    const callbackUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/checkout/success`;

    const payment = await createPayment({
      amount,
      currency,
      country,
      payer,
      orderId,
      notificationUrl,
      callbackUrl,
      paymentMethodId,
      description: description || `ByeBut Payment - ${orderId}`,
    });

    res.status(201).json({
      success: true,
      paymentId: payment.id,
      redirectUrl: payment.redirectUrl,
      status: payment.status,
      amount: payment.amount,
      currency: payment.currency,
      paymentMethodType: payment.paymentMethodType,
      countryCode: payment.countryCode,
      createdDate: payment.createdDate,
    });
  } catch (error) {
    console.error('[dLocal] Error creating payment:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to create payment';

    res.status(500).json({
      error: 'PAYMENT_CREATION_FAILED',
      message: errorMessage,
      recovery: {
        action: 'retry',
        suggestion: 'Por favor intenta nuevamente. Si el problema persiste, contacta a soporte.',
        supportContact: 'soporte@byebut.com',
      },
    });
  }
});

// ─── Payment Details ───────────────────────────────────────────────────────

/**
 * GET /api/dlocal/payment/:id
 * Get payment details by ID
 */
router.get('/payment/:id', optionalAuth, async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    if (typeof id !== 'string' || !id) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'paymentId is required',
      });
    }

    const payment = await getPayment(id);

    res.status(200).json({
      success: true,
      payment,
    });
  } catch (error) {
    console.error('[dLocal] Error fetching payment:', error);
    res.status(500).json({
      error: 'PAYMENT_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch payment',
    });
  }

  return;
});

// ─── Webhook Receiver ───────────────────────────────────────────────────────

/**
 * POST /api/dlocal/webhook
 * dLocal webhook endpoint (no auth required - dLocal signs requests)
 *
 * Enhanced with:
 * - Rate limiting (prevent DoS)
 * - Signature validation (HMAC-SHA256)
 * - Idempotency checking (prevent double-spending)
 * - State machine transitions (legal state tracking)
 * - Audit trail (payment_state_transitions table)
 */
router.post('/webhook', webhookRateLimiter, async (req: Request, res: Response) => {
  const startTime = Date.now();
  const requestId = (req.headers['x-request-id'] as string) || `dl-${Date.now()}`;

  try {
    const webhookData = req.body;

    // Validate required fields
    if (!webhookData.id || !webhookData.status) {
      logger.warn('[dLocal] Invalid webhook payload', { webhookData });
      return res.status(400).json({
        error: 'INVALID_PAYLOAD',
        message: 'Missing required fields: id, status',
      });
    }

    // Validate signature. Reglas:
    // - dLocal configurado (keys presentes) → firma OBLIGATORIA (fail-closed).
    // - dLocal NO configurado → solo aceptable en desarrollo/local; en
    //   producción se rechaza porque no hay forma de verificar al provider.
    const signatureHeader = req.headers['authorization'] as string;
    const dlocalConfigured = isDLocalConfigured();

    if (!dlocalConfigured) {
      if (process.env.NODE_ENV === 'production') {
        logger.error('[dLocal] Webhook received but dLocal is not configured');
        return res.status(503).json({
          error: 'PROVIDER_NOT_CONFIGURED',
          message: 'dLocal is not configured on this environment',
        });
      }
      logger.warn(
        '[dLocal] Webhook accepted WITHOUT signature (dev mode, provider not configured)'
      );
    } else if (!signatureHeader) {
      logger.warn('[dLocal] Webhook missing Authorization signature header', {
        paymentId: webhookData.id,
      });
      return res.status(401).json({
        error: 'MISSING_SIGNATURE',
        message: 'Webhook signature is required',
      });
    }

    if (signatureHeader) {
      // dLocal firma con la fecha que envía en X-Date; si falta, se usa la actual.
      const signedDate = (req.headers['x-date'] as string) || new Date().toISOString();
      const isValid = validateWebhookSignature(
        signatureHeader,
        webhookData.id,
        webhookData.status,
        signedDate
      );

      if (!isValid) {
        logger.warn('[dLocal] Invalid webhook signature', {
          paymentId: webhookData.id,
          signature: signatureHeader,
        });
        return res.status(401).json({
          error: 'INVALID_SIGNATURE',
          message: 'Webhook signature validation failed',
        });
      }
    }

    // Process webhook through unified service
    const result = await processWebhook(webhookData);

    // If processing failed, return 500 so provider retries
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
    console.log('[dLocal] ✅ Webhook processed successfully', {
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
    console.error('[dLocal] ❌ Webhook processing error', {
      requestId,
      error: error instanceof Error ? error.message : 'Unknown error',
      processingTimeMs: processingTime,
      ip: req.ip,
    });

    // Return 500 so dLocal will retry with exponential backoff
    res.status(500).json({
      handled: false,
      error: error instanceof Error ? error.message : 'webhook_processing_error',
      processingTimeMs: processingTime,
      request_id: requestId,
    });
  }

  return;
});

export default router;

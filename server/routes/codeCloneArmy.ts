/**
 * Code Clone Army - License and Payment Backend
 *
 * Endpoints (mounted at /api/v1/code-clone-army):
 * - POST /checkout   - Create Mercado Pago preference for $49 lifetime license
 * - POST /validate   - Validate a license key (hash lookup in Supabase)
 * - POST /generate   - Issue license after payment (verifies payment with MP API)
 * - POST /status     - Check purchase status by external_reference
 *
 * Fulfillment is primarily automatic via the Mercado Pago webhook pipeline
 * (payment.approved with external_reference "cca-*"). /generate exists for
 * manual recovery and verifies the payment server-side before issuing.
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../services/logger.js';
import { createCheckoutPreference } from '../services/mercadoPago/checkout.js';
import { getPaymentById } from '../services/mercadoPago.js';
import {
  CCA_PRODUCT_NAME,
  CCA_PRICE_USD,
  CCA_EXTERNAL_REF_PREFIX,
  createPurchase,
  getPurchaseByExternalReference,
  fulfillPurchase,
  validateLicense,
} from '../services/codeCloneArmyLicenseService.js';

const router = Router();

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

const CheckoutSchema = z.object({
  email: z.string().email(),
});

const ValidateLicenseSchema = z.object({
  key: z.string().min(1).max(64),
});

const GenerateLicenseSchema = z.object({
  paymentId: z.string().min(1),
});

const PurchaseStatusSchema = z.object({
  externalReference: z.string().startsWith(CCA_EXTERNAL_REF_PREFIX),
});

// ============================================================================
// ROUTES
// ============================================================================

/**
 * POST /api/code-clone-army/checkout
 * Create a pending purchase + Mercado Pago checkout preference.
 */
router.post('/checkout', async (req: Request, res: Response) => {
  try {
    const { email } = CheckoutSchema.parse(req.body);

    logger.info(`[CodeCloneArmy] Creating checkout for email: ${email}`);

    const purchase = await createPurchase(email);

    const preference = await createCheckoutPreference({
      items: [
        {
          title: CCA_PRODUCT_NAME,
          quantity: 1,
          unitPrice: CCA_PRICE_USD,
          currencyId: 'USD',
        },
      ],
      payerEmail: email,
      externalReference: purchase.external_reference,
      backUrls: {
        success: 'https://byebut.com/code-clone-army/success',
        failure: 'https://byebut.com/code-clone-army/failure',
        pending: 'https://byebut.com/code-clone-army/pending',
      },
      autoReturn: 'approved',
    });

    logger.info(`[CodeCloneArmy] Checkout created: ${preference.id}`);

    return res.json({
      success: true,
      preferenceId: preference.id,
      initPoint: preference.initPoint,
      sandboxInitPoint: preference.sandboxInitPoint,
      externalReference: purchase.external_reference,
    });
  } catch (error) {
    logger.error('[CodeCloneArmy] Checkout error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create checkout',
    });
  }
});

/**
 * POST /api/code-clone-army/validate
 * Validate a license key against the persistent store.
 */
router.post('/validate', async (req: Request, res: Response) => {
  try {
    const { key } = ValidateLicenseSchema.parse(req.body);
    const result = await validateLicense(key);

    if (!result.valid) {
      return res.json({
        valid: false,
        revoked: result.revoked ?? false,
        error: result.error,
      });
    }

    return res.json({
      valid: true,
      email: result.email,
      activatedAt: result.activatedAt,
    });
  } catch (error) {
    logger.error('[CodeCloneArmy] Validate error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to validate license',
    });
  }
});

/**
 * POST /api/code-clone-army/generate
 * Issue a license for a completed payment.
 *
 * Security: the payment is fetched from the Mercado Pago API and must be
 * approved with a "cca-" external_reference linked to a pending purchase.
 * The client-supplied email is never trusted.
 */
router.post('/generate', async (req: Request, res: Response) => {
  try {
    const { paymentId } = GenerateLicenseSchema.parse(req.body);

    const payment = await getPaymentById(paymentId);
    const paymentStatus = String(payment?.status || '').toLowerCase();
    const externalReference = String(payment?.external_reference || '');

    if (paymentStatus !== 'approved') {
      return res.status(402).json({
        success: false,
        error: `Payment not approved (status: ${paymentStatus || 'unknown'})`,
      });
    }

    if (!externalReference.startsWith(CCA_EXTERNAL_REF_PREFIX)) {
      return res.status(400).json({
        success: false,
        error: 'Payment is not a Code Clone Army purchase',
      });
    }

    const result = await fulfillPurchase({
      externalReference,
      paymentId,
      payerEmail: (payment as { payer?: { email?: string } } | undefined)?.payer?.email,
      amount: payment?.transaction_amount,
      currency: payment?.currency_id,
    });

    logger.info(`[CodeCloneArmy] License ${result.alreadyIssued ? 'already issued' : 'generated'} for ${result.purchase.email}`);

    return res.json({
      success: true,
      alreadyIssued: result.alreadyIssued,
      // Key is returned only on first issuance; on replay the customer
      // retrieves it from the fulfillment email or support.
      key: result.licenseKey,
      email: result.purchase.email,
    });
  } catch (error) {
    logger.error('[CodeCloneArmy] Generate error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate license',
    });
  }
});

/**
 * POST /api/code-clone-army/status
 * Check purchase status by external_reference (returned at checkout).
 */
router.post('/status', async (req: Request, res: Response) => {
  try {
    const { externalReference } = PurchaseStatusSchema.parse(req.body);
    const purchase = await getPurchaseByExternalReference(externalReference);

    if (!purchase) {
      return res.status(404).json({ success: false, error: 'Purchase not found' });
    }

    return res.json({
      success: true,
      status: purchase.status,
      email: purchase.email,
      createdAt: purchase.created_at,
    });
  } catch (error) {
    logger.error('[CodeCloneArmy] Status error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch purchase status',
    });
  }
});

export default router;

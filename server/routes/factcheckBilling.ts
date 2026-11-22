/**
 * FactCheck Billing — checkout de planes pagos (pro/business).
 *
 * POST /api/v1/factcheck/billing/checkout { plan, payerEmail? }
 * → crea preapproval plan en Mercado Pago → { checkout_url }.
 *
 * Montado en apiV1Router bajo '/factcheck' (Express). La landing
 * (/factcheck) llama este endpoint vía NEXT_PUBLIC_API_URL; la verificación
 * en sí sigue yendo al sidecar :8087.
 *
 * Post-pago: los handlers de webhook de Mercado Pago provisionan o revocan
 * la key de FactCheck según el estado de la suscripción. El checkout inicia
 * el alta de preapproval; no confirma por sí mismo un pago aprobado.
 */

import { Router, Response } from 'express';
import crypto from 'crypto';
import { requireAuth } from '../middleware/auth.js';
import { createFactCheckSubscription } from '../services/mercadoPago.js';
import { createCheckoutPreference } from '../services/mercadoPago.js';
import {
  creditPacks,
  getCreditPack,
  reportBillingEvent,
} from '../services/factcheckKeyService.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const VALID_PLANS = new Set(['pro', 'business']);

router.post('/billing/checkout', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const plan = typeof req.body?.plan === 'string' ? req.body.plan : '';
    if (!VALID_PLANS.has(plan)) {
      return res.status(400).json({
        error: 'invalid_plan',
        message: 'plan debe ser "pro" o "business"',
      });
    }

    const userId = req.user?.id ?? 'anonymous';
    const userEmail =
      (req.user?.email as string | undefined) ??
      (typeof req.body?.payerEmail === 'string' ? req.body.payerEmail : '');
    if (!userEmail) {
      return res.status(400).json({ error: 'payer_email_required' });
    }

    const externalReference = `fcsub_${plan}_${userId}_${crypto.randomUUID().slice(0, 8)}`;

    const result = await createFactCheckSubscription({
      plan: plan as 'pro' | 'business',
      payerEmail: userEmail,
      externalReference,
      backUrl: `${process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com'}/factcheck?payment_status=`,
    });

    if (!result.initPoint) {
      return res.status(502).json({ error: 'checkout_url_missing' });
    }

    // Embudo de conversión: checkout iniciado (pendiente de pago MP).
    reportBillingEvent({
      externalReference,
      event: 'checkout',
      plan,
      amount: plan === 'pro' ? 49 : 299,
      currency: 'USD',
      payerEmail: userEmail,
    });

    return res.status(200).json({
      success: true,
      checkout_url: result.initPoint,
      plan,
      external_reference: externalReference,
      status: result.status,
    });
  } catch (error) {
    logger.error('[FactCheckBilling] checkout error', { error });
    return res.status(500).json({
      error: 'checkout_failed',
      message: error instanceof Error ? error.message : 'Failed to create checkout',
    });
  }
});

/**
 * POST /billing/credits/checkout { pack } — compra única de créditos.
 *
 * A diferencia de /billing/checkout (preapproval mensual fcsub_*), esto es
 * pago único vía preference MP → webhook `payment` → external_reference
 * `fccred_<pack>_<userId>_<rand>`. Los créditos se acreditan en el wallet
 * ledger del sidecar (:8087) recién cuando el pago se confirma approved —
 * nunca al crear el checkout.
 */
router.post('/billing/credits/checkout', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const packId = typeof req.body?.pack === 'string' ? req.body.pack : '';
    const pack = getCreditPack(packId);
    if (!pack) {
      return res.status(400).json({
        error: 'invalid_pack',
        message: 'pack debe ser uno del catálogo server-side',
        packs: creditPacks(),
      });
    }

    const userId = req.user?.id ?? 'anonymous';
    const userEmail =
      (req.user?.email as string | undefined) ??
      (typeof req.body?.payerEmail === 'string' ? req.body.payerEmail : '');
    if (!userEmail) {
      return res.status(400).json({ error: 'payer_email_required' });
    }

    const externalReference = `fccred_${pack.id}_${userId}_${crypto.randomUUID().slice(0, 8)}`;
    const baseUrl = process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com';

    const preference = await createCheckoutPreference({
      items: [
        {
          title: pack.title,
          quantity: 1,
          unitPrice: pack.priceUsd,
          currencyId: 'USD',
        },
      ],
      payerEmail: userEmail,
      externalReference,
      backUrls: {
        success: `${baseUrl}/factcheck?payment_status=success`,
        failure: `${baseUrl}/factcheck?payment_status=failure`,
        pending: `${baseUrl}/factcheck?payment_status=pending`,
      },
      autoReturn: 'approved',
    });

    // Funnel: checkout de créditos iniciado (sin api_key todavía — se
    // resuelve en el webhook cuando el pago se confirma).
    reportBillingEvent({
      externalReference,
      event: 'credits_checkout',
      plan: 'credits',
      amount: pack.priceUsd,
      currency: 'USD',
      payerEmail: userEmail,
      credits: pack.credits,
    });

    return res.status(200).json({
      success: true,
      checkout_url: preference.initPoint,
      pack: pack.id,
      credits: pack.credits,
      price_usd: pack.priceUsd,
      external_reference: externalReference,
    });
  } catch (error) {
    logger.error('[FactCheckBilling] credits checkout error', { error });
    return res.status(500).json({
      error: 'credits_checkout_failed',
      message: error instanceof Error ? error.message : 'Failed to create credits checkout',
    });
  }
});

/** GET /billing/credits/packs — catálogo público de packs de créditos. */
router.get('/billing/credits/packs', (_req: AuthenticatedRequest, res: Response) => {
  res.status(200).json({ success: true, packs: creditPacks(), currency: 'USD' });
});

export default router;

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
 * Post-pago: el webhook de Mercado Pago debe activar la key del plan
 * (external_reference `fcsub_<plan>_<userId>`). Pendiente: auto-provisión
 * en el webhook — hoy la activación es manual vía admin keys del sidecar.
 */

import { Router, Response } from 'express';
import crypto from 'crypto';
import { requireAuth } from '../middleware/auth.js';
import { createFactCheckSubscription } from '../services/mercadoPago.js';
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

export default router;

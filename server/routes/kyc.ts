/**
 * ByeBut Backend - KYC/KYB Routes (Placeholder)
 *
 * Endpoints para verificación KYC/KYB sin integración de proveedor real.
 * Persiste submissions en `kyc_verifications` (Supabase) — el estado NO se
 * auto-aprueba: queda 'in_review' hasta que un admin lo revise
 * (POST /api/v1/kyc/admin/:userId/decision).
 *
 * Endpoints:
 *   POST /api/v1/kyc/tier{1..4}-submit - Submit tier verification
 *   GET  /api/v1/kyc/status            - Get current KYC status
 *   POST /api/v1/kyc/admin/:userId/decision - Admin approve/reject (requireAdmin)
 *
 * NOTA: Sin integración real de proveedores KYC (Onfido, Jumio, Sumsub)
 * debido a que requieren pago.
 */

import express, { Request, Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { asyncHandler, BadRequestError } from '../middleware/errorHandler.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';

const router = express.Router();

interface KYCSubmission {
  tier: number;
  emailVerified: boolean;
  phoneVerified: boolean;
  governmentId?: {
    type: string;
    frontUrl?: string;
    backUrl?: string;
  };
  selfie?: {
    url?: string;
    livenessVerified: boolean;
  };
  proofOfAddress?: {
    url?: string;
  };
  sourceOfFunds?: {
    documentType: string;
    url?: string;
  };
  sourceOfWealth?: {
    documentType: string;
    url?: string;
  };
  pepDeclaration?: boolean;
  businessDocuments?: {
    registrationUrl?: string;
    uboDocuments?: string[];
    legalOpinionUrl?: string;
  };
}

const REVIEW_TIMES: Record<number, string> = {
  1: '1-2 horas',
  2: '1-2 días hábiles',
  3: '2-3 días hábiles',
  4: '3-5 días hábiles',
};

/** Validaciones compartidas por tier (las específicas se chequean por endpoint). */
function validateBase(body: KYCSubmission, res: Response): boolean {
  if (!body.emailVerified || !body.phoneVerified) {
    res.status(400).json({ error: 'Email y teléfono deben estar verificados' });
    return false;
  }
  return true;
}

function validateIdentityDocs(body: KYCSubmission, res: Response): boolean {
  if (!body.governmentId?.frontUrl) {
    res.status(400).json({ error: 'Documento de identificación requerido' });
    return false;
  }
  if (!body.selfie?.url || !body.selfie.livenessVerified) {
    res.status(400).json({ error: 'Selfie con verificación de liveness requerida' });
    return false;
  }
  if (!body.proofOfAddress?.url) {
    res.status(400).json({ error: 'Comprobante de domicilio requerido' });
    return false;
  }
  return true;
}

/** Upsert del submission: un usuario = una verificación vigente (re-submit pisa la anterior). */
async function saveSubmission(userId: string, tier: number, body: KYCSubmission) {
  const { error } = await supabaseAdmin.from('kyc_verifications').upsert(
    {
      user_id: userId,
      tier,
      status: 'in_review',
      payload: body,
      submitted_at: new Date().toISOString(),
      reviewed_at: null,
      review_note: null,
    },
    { onConflict: 'user_id' }
  );
  if (error) {
    logger.error(`KYC save failed for user ${userId}:`, error);
    throw new BadRequestError('Failed to save KYC submission');
  }
}

function tierHandler(
  tier: number,
  extraValidation?: (body: KYCSubmission, res: Response) => boolean
) {
  return asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    const body: KYCSubmission = req.body;

    logger.info(`KYC Tier ${tier} submission received for user ${userId}`);

    if (!validateBase(body, res)) return;
    if (tier >= 2 && !validateIdentityDocs(body, res)) return;
    if (tier >= 3) {
      if (!body.sourceOfFunds?.url) {
        return res.status(400).json({ error: 'Documentación de Source of Funds requerida' });
      }
      if (body.pepDeclaration === undefined) {
        return res.status(400).json({ error: 'Declaración PEP requerida' });
      }
    }
    if (tier >= 4) {
      if (!body.businessDocuments?.registrationUrl) {
        return res.status(400).json({ error: 'Documentos de registro corporativo requeridos' });
      }
      if (
        !body.businessDocuments?.uboDocuments ||
        body.businessDocuments.uboDocuments.length === 0
      ) {
        return res.status(400).json({ error: 'Documentos UBO requeridos' });
      }
      if (!body.businessDocuments?.legalOpinionUrl) {
        return res.status(400).json({ error: 'Opinión legal requerida' });
      }
    }
    if (extraValidation && !extraValidation(body, res)) return;

    await saveSubmission(userId!, tier, body);

    res.json({
      success: true,
      message: `Verificación Tier ${tier} enviada exitosamente`,
      status: 'in_review',
      tier,
      estimatedReviewTime: REVIEW_TIMES[tier] ?? '2-3 días hábiles',
    });

    return;
  });
}

router.post('/tier1-submit', requireAuth, tierHandler(1));
router.post('/tier2-submit', requireAuth, tierHandler(2));
router.post('/tier3-submit', requireAuth, tierHandler(3));
router.post('/tier4-submit', requireAuth, tierHandler(4));

/**
 * GET /api/v1/kyc/status
 * Get current KYC status for authenticated user
 */
router.get(
  '/status',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    const { data, error } = await supabaseAdmin
      .from('kyc_verifications')
      .select('tier, status, submitted_at')
      .eq('user_id', userId!)
      .maybeSingle();

    if (error) {
      logger.error(`KYC status query failed for user ${userId}:`, error);
      throw new BadRequestError('Failed to fetch KYC status');
    }

    if (!data) {
      return res.json({
        tier: 1,
        status: 'pending',
        submittedAt: null,
        message: 'No hay verificación KYC en proceso',
      });
    }

    res.json({
      tier: data.tier,
      status: data.status,
      submittedAt: data.submitted_at,
      message: `Verificación Tier ${data.tier} ${data.status}`,
    });

    return;
  })
);

/**
 * POST /api/v1/kyc/admin/:userId/decision
 * Admin approve/reject — única vía para salir de 'in_review'.
 * Body: { decision: 'approved' | 'rejected', note?: string }
 */
router.post(
  '/admin/:userId/decision',
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { userId } = req.params as Record<string, string>;
    const { decision, note } = req.body as { decision?: string; note?: string };

    if (decision !== 'approved' && decision !== 'rejected') {
      return res.status(400).json({ error: "decision must be 'approved' or 'rejected'" });
    }

    const { data, error } = await supabaseAdmin
      .from('kyc_verifications')
      .update({
        status: decision,
        reviewed_at: new Date().toISOString(),
        review_note: note ?? null,
      })
      .eq('user_id', userId)
      .select('user_id, tier, status')
      .maybeSingle();

    if (error) {
      logger.error(`KYC decision failed for user ${userId}:`, error);
      throw new BadRequestError('Failed to update KYC status');
    }
    if (!data) {
      return res.status(404).json({ error: 'No KYC submission found for user' });
    }

    logger.info(`KYC ${decision} for user ${userId} (tier ${data.tier}) by admin`);
    res.json({ success: true, user_id: userId, tier: data.tier, status: data.status });

    return;
  })
);

export default router;

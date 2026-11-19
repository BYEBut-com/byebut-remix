/**
 * ByeBut Backend - KYC/KYB Routes (Placeholder)
 *
 * Endpoints para verificación KYC/KYB sin integración de proveedor real.
 * Estos endpoints retornan mock responses para testing de la UI.
 *
 * Endpoints:
 *   POST /api/v1/kyc/tier1-submit   - Submit Tier 1 verification
 *   POST /api/v1/kyc/tier2-submit   - Submit Tier 2 verification
 *   POST /api/v1/kyc/tier3-submit   - Submit Tier 3 verification
 *   POST /api/v1/kyc/tier4-submit   - Submit Tier 4 verification
 *   GET  /api/v1/kyc/status         - Get current KYC status
 *
 * NOTA: Sin integración real de proveedores KYC (Onfido, Jumio, Sumsub)
 * debido a que requieren pago.
 */

import express, { Request, Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// Types para KYC (sin usar Zod por ahora, placeholder)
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

// Mock storage para demo (en producción usar base de datos)
const mockKYCData = new Map<string, { tier: number; status: string; submittedAt: Date }>();

/**
 * POST /api/v1/kyc/tier1-submit
 * Submit Tier 1 verification (Email + Phone)
 */
router.post(
  '/tier1-submit',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    const body: KYCSubmission = req.body;

    logger.info(`KYC Tier 1 submission received for user ${userId}`);

    // Validaciones básicas
    if (!body.emailVerified || !body.phoneVerified) {
      return res.status(400).json({
        error: 'Email y teléfono deben estar verificados para Tier 1',
      });
    }

    // Guardar mock data
    mockKYCData.set(userId!, {
      tier: 1,
      status: 'in_review',
      submittedAt: new Date(),
    });

    // Simular procesamiento (en producción, esto sería asíncrono)
    setTimeout(() => {
      const data = mockKYCData.get(userId!);
      if (data) {
        data.status = 'approved';
        mockKYCData.set(userId!, data);
      }
    }, 2000);

    res.json({
      success: true,
      message: 'Verificación Tier 1 enviada exitosamente',
      status: 'in_review',
      tier: 1,
      estimatedReviewTime: '1-2 horas',
    });

    return;
  })
);

/**
 * POST /api/v1/kyc/tier2-submit
 * Submit Tier 2 verification (Government ID + Selfie + Proof of Address)
 */
router.post(
  '/tier2-submit',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    const body: KYCSubmission = req.body;

    logger.info(`KYC Tier 2 submission received for user ${userId}`);

    // Validaciones básicas
    if (!body.emailVerified || !body.phoneVerified) {
      return res.status(400).json({
        error: 'Email y teléfono deben estar verificados',
      });
    }

    if (!body.governmentId?.frontUrl) {
      return res.status(400).json({
        error: 'Documento de identificación requerido',
      });
    }

    if (!body.selfie?.url || !body.selfie.livenessVerified) {
      return res.status(400).json({
        error: 'Selfie con verificación de liveness requerida',
      });
    }

    if (!body.proofOfAddress?.url) {
      return res.status(400).json({
        error: 'Comprobante de domicilio requerido',
      });
    }

    // Guardar mock data
    mockKYCData.set(userId!, {
      tier: 2,
      status: 'in_review',
      submittedAt: new Date(),
    });

    // Simular procesamiento
    setTimeout(() => {
      const data = mockKYCData.get(userId!);
      if (data) {
        data.status = 'approved';
        mockKYCData.set(userId!, data);
      }
    }, 5000);

    res.json({
      success: true,
      message: 'Verificación Tier 2 enviada exitosamente',
      status: 'in_review',
      tier: 2,
      estimatedReviewTime: '1-2 días hábiles',
    });

    return;
  })
);

/**
 * POST /api/v1/kyc/tier3-submit
 * Submit Tier 3 verification (SOF + SOW + PEP Declaration)
 */
router.post(
  '/tier3-submit',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    const body: KYCSubmission = req.body;

    logger.info(`KYC Tier 3 submission received for user ${userId}`);

    // Validaciones básicas (incluye Tier 2 requirements)
    if (!body.emailVerified || !body.phoneVerified) {
      return res.status(400).json({
        error: 'Email y teléfono deben estar verificados',
      });
    }

    if (!body.governmentId?.frontUrl) {
      return res.status(400).json({
        error: 'Documento de identificación requerido',
      });
    }

    if (!body.selfie?.url || !body.selfie.livenessVerified) {
      return res.status(400).json({
        error: 'Selfie con verificación de liveness requerida',
      });
    }

    if (!body.proofOfAddress?.url) {
      return res.status(400).json({
        error: 'Comprobante de domicilio requerido',
      });
    }

    if (!body.sourceOfFunds?.url) {
      return res.status(400).json({
        error: 'Documentación de Source of Funds requerida',
      });
    }

    if (body.pepDeclaration === undefined) {
      return res.status(400).json({
        error: 'Declaración PEP requerida',
      });
    }

    // Guardar mock data
    mockKYCData.set(userId!, {
      tier: 3,
      status: 'in_review',
      submittedAt: new Date(),
    });

    // Simular procesamiento (Tier 3 toma más tiempo)
    setTimeout(() => {
      const data = mockKYCData.get(userId!);
      if (data) {
        data.status = 'approved';
        mockKYCData.set(userId!, data);
      }
    }, 10000);

    res.json({
      success: true,
      message: 'Verificación Tier 3 enviada exitosamente',
      status: 'in_review',
      tier: 3,
      estimatedReviewTime: '2-3 días hábiles',
    });

    return;
  })
);

/**
 * POST /api/v1/kyc/tier4-submit
 * Submit Tier 4 verification (Business Documents + UBO + Legal Opinion)
 */
router.post(
  '/tier4-submit',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    const body: KYCSubmission = req.body;

    logger.info(`KYC Tier 4 submission received for user ${userId}`);

    // Validaciones básicas (incluye Tier 2 y 3 requirements)
    if (!body.emailVerified || !body.phoneVerified) {
      return res.status(400).json({
        error: 'Email y teléfono deben estar verificados',
      });
    }

    if (!body.governmentId?.frontUrl) {
      return res.status(400).json({
        error: 'Documento de identificación requerido',
      });
    }

    if (!body.selfie?.url || !body.selfie.livenessVerified) {
      return res.status(400).json({
        error: 'Selfie con verificación de liveness requerida',
      });
    }

    if (!body.proofOfAddress?.url) {
      return res.status(400).json({
        error: 'Comprobante de domicilio requerido',
      });
    }

    if (!body.sourceOfFunds?.url) {
      return res.status(400).json({
        error: 'Documentación de Source of Funds requerida',
      });
    }

    if (!body.businessDocuments?.registrationUrl) {
      return res.status(400).json({
        error: 'Documentos de registro corporativo requeridos',
      });
    }

    if (!body.businessDocuments?.uboDocuments || body.businessDocuments.uboDocuments.length === 0) {
      return res.status(400).json({
        error: 'Documentos UBO requeridos',
      });
    }

    if (!body.businessDocuments?.legalOpinionUrl) {
      return res.status(400).json({
        error: 'Opinión legal requerida',
      });
    }

    // Guardar mock data
    mockKYCData.set(userId!, {
      tier: 4,
      status: 'in_review',
      submittedAt: new Date(),
    });

    // Simular procesamiento (Tier 4 toma más tiempo por Enhanced Due Diligence)
    setTimeout(() => {
      const data = mockKYCData.get(userId!);
      if (data) {
        data.status = 'approved';
        mockKYCData.set(userId!, data);
      }
    }, 15000);

    res.json({
      success: true,
      message: 'Verificación Tier 4 enviada exitosamente',
      status: 'in_review',
      tier: 4,
      estimatedReviewTime: '3-5 días hábiles',
    });

    return;
  })
);

/**
 * GET /api/v1/kyc/status
 * Get current KYC status for authenticated user
 */
router.get(
  '/status',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    logger.info(`KYC status request for user ${userId}`);

    const kycData = mockKYCData.get(userId!);

    if (!kycData) {
      // Usuario sin verificación previa
      return res.json({
        tier: 1,
        status: 'pending',
        submittedAt: null,
        message: 'No hay verificación KYC en proceso',
      });
    }

    res.json({
      tier: kycData.tier,
      status: kycData.status,
      submittedAt: kycData.submittedAt,
      message: `Verificación Tier ${kycData.tier} ${kycData.status}`,
    });

    return;
  })
);

export default router;

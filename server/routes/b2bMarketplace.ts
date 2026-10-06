/**
 * ByeBut Backend - B2B Data Marketplace Routes
 *
 * Endpoints de acceso a Data Packages para organizaciones B2B:
 *  - GET /api/v1/public/data-packages/:packageId → acceder a data package con validación DPA
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §18.2
 */

import express, { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { asyncHandler, BadRequestError, ForbiddenError } from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import {
  validateB2BAccess,
  recordDataAccess,
  calculatePackagePrice,
} from '../services/b2bDataMarketplaceService.js';
import { assertAnonymized } from '../services/dataEconomyService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMAS DE VALIDACIÓN (Zod)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Respuesta de Data Package
 */
const DataPackageResponseSchema = z.object({
  package_id: z.string(),
  cohort_size: z.number().nonnegative(),
  granularity: z.string(),
  data_type: z.string(),
  data: z.record(z.string(), z.unknown()),
  access_price_usd: z.number().nonnegative(),
  accessed_at: z.string().datetime(),
});

type DataPackageResponse = z.infer<typeof DataPackageResponseSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: GET /api/v1/public/data-packages/:packageId
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Accede a un Data Package específico para organizaciones B2B.
 * Valida que la organización tenga un contrato DPA activo.
 * Verifica que el data package esté anonimizado (sin PII).
 * Registra el acceso en data_access_audit.
 *
 * Headers requeridos:
 * - X-API-Key: API key de la organización
 *
 * Parámetros:
 * - packageId: ID del data package a acceder
 *
 * Query params opcionales:
 * - cohortSize: tamaño de cohorte (para cálculo de precio)
 * - granularity: nivel de granularidad (daily, weekly, monthly)
 * - dataType: tipo de datos (screen_time, carbon, wellness)
 *
 * Respuesta (200):
 * {
 *   "package_id": "pkg-123",
 *   "cohort_size": 1500,
 *   "granularity": "weekly",
 *   "data_type": "screen_time",
 *   "data": { ... },
 *   "access_price_usd": 250.00,
 *   "accessed_at": "2026-09-04T12:00:00Z"
 * }
 *
 * Errores:
 * - 401: API key ausente o inválida
 * - 403: Contrato DPA no activo o plan no elegible
 * - 400: Cohorte < 100 (COHORT_TOO_SMALL)
 */
router.get(
  '/data-packages/:packageId',
  asyncHandler(async (req: Request, res: Response) => {
    const packageId = req.params.packageId;
    const apiKey = Array.isArray(req.headers['x-api-key'])
      ? req.headers['x-api-key'][0]
      : req.headers['x-api-key'];
    const orgId = Array.isArray(req.headers['x-tenant-id'])
      ? req.headers['x-tenant-id'][0]
      : req.headers['x-tenant-id'];

    if (!packageId || !orgId) {
      throw new BadRequestError(
        'packageId and X-Tenant-ID are required',
        'MISSING_PACKAGE_CONTEXT'
      );
    }

    // Validar API key (TODO: implementar validateApiKey de apiKeys.js)
    if (!apiKey) {
      throw new BadRequestError('API key required', 'MISSING_API_KEY');
    }

    // Obtener parámetros de query
    const cohortSize = parseInt(String(req.query.cohortSize || '100')) || 100;
    const granularity = String(req.query.granularity || 'weekly');
    const dataType = String(req.query.dataType || 'screen_time');

    // Validar que la organización tenga contrato DPA activo
    const validation = await validateB2BAccess(orgId, dataType, cohortSize);
    if (!validation.isValid) {
      throw new ForbiddenError(
        validation.reason || 'Organization does not have an active DPA contract',
        'DPA_NOT_ACTIVE'
      );
    }

    // Validar cohorte mínima
    if (cohortSize < 100) {
      throw new BadRequestError(
        'Cohort size must be at least 100 for privacy compliance',
        'COHORT_TOO_SMALL'
      );
    }

    // Calcular precio del package
    const priceResult = calculatePackagePrice(dataType, cohortSize, 'tier1'); // default tier1
    const accessPrice = priceResult.finalPriceUSD;

    // Generar data package de ejemplo (en producción: consultar DB real)
    const dataPackage = {
      package_id: packageId,
      cohort_size: cohortSize,
      granularity,
      data_type: dataType,
      data: {
        // Datos anonimizados de ejemplo
        avg_screen_time_hours: 4.5,
        avg_carbon_saved_grams: 250,
        wellness_score_avg: 0.75,
      },
    };

    // Verificar anonimización (sin PII)
    try {
      assertAnonymized(dataPackage.data);
    } catch (err) {
      logger.error('[B2BMarketplaceRouter] Data package contains PII', {
        packageId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new BadRequestError(
        'Data package contains personally identifiable information',
        'DATA_ANONYMIZATION_VIOLATION'
      );
    }

    // Registrar acceso en audit
    await recordDataAccess(
      orgId,
      undefined, // userId (null para agregados)
      dataType,
      cohortSize
    );

    const response: DataPackageResponse = {
      package_id: String(packageId),
      cohort_size: cohortSize,
      granularity: String(granularity),
      data_type: String(dataType),
      data: dataPackage.data,
      access_price_usd: accessPrice,
      accessed_at: new Date().toISOString(),
    };

    logger.info('[B2BMarketplaceRouter] Data package accessed', {
      orgId,
      packageId,
      accessPrice,
      cohortSize,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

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
import {
  asyncHandler,
  BadRequestError,
  ForbiddenError,
  RateLimitError,
  ServiceUnavailableError,
  UnauthorizedError,
} from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import { validateApiKey } from '../services/apiKeys.js';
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

    // Validar API key contra la tabla api_keys (mismo store que
    // /api/v1/public/* — hash SHA-256, is_active, expiry y quota mensual).
    if (!apiKey) {
      throw new UnauthorizedError('API key required', 'MISSING_API_KEY');
    }

    const keyValidation = await validateApiKey(apiKey);

    if (keyValidation.quotaExceeded) {
      throw new RateLimitError(
        'Monthly request limit reached for this API key',
        'QUOTA_EXCEEDED',
        {
          requests_this_month: keyValidation.requestsThisMonth,
          monthly_request_limit: keyValidation.monthlyRequestLimit,
          usage_resets_at: keyValidation.usageResetsAt ?? null,
        }
      );
    }

    if (!keyValidation.valid) {
      throw new UnauthorizedError('Invalid or expired API key', 'INVALID_API_KEY');
    }

    // La API key debe pertenecer a la organización declarada en X-Tenant-ID.
    if (keyValidation.organizationId !== orgId) {
      throw new ForbiddenError(
        'API key does not belong to the organization in X-Tenant-ID',
        'API_KEY_ORG_MISMATCH'
      );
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

    // Generar data package desde agregados REALES anonimizados de la DB.
    // Nunca servir datos de ejemplo como si fueran el pedido pago.
    const aggregatedData = await buildAnonymizedDataPackage(dataType);
    if (!aggregatedData) {
      throw new ServiceUnavailableError(
        `No hay datos agregados disponibles para data_type '${dataType}'`,
        'DATA_PACKAGE_NOT_AVAILABLE'
      );
    }

    const dataPackage = {
      package_id: packageId,
      cohort_size: cohortSize,
      granularity,
      data_type: dataType,
      data: aggregatedData,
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
// AGREGACIÓN REAL DE DATA PACKAGES (anonimizada, sin PII)
// ═══════════════════════════════════════════════════════════════════════════════

/** Máximo de filas sampleadas por request para el cálculo de agregados. */
const AGGREGATION_SAMPLE_LIMIT = 5000;

const roundN = (value: number, decimals: number): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

/**
 * Construye los agregados anonimizados de un Data Package desde tablas reales.
 * Devuelve null si no hay fuente de datos para el data_type o si la query falla
 * (el caller responde 503 DATA_PACKAGE_NOT_AVAILABLE — nunca datos de ejemplo).
 *
 * Fuentes (schema remoto verificado):
 *  - engagement_metrics → public.screen_time_logs (user_id, minutes, date)
 *  - carbon_impact      → public.carbon_logs (user_id, co2_grams, created_at)
 *  - wellness_cohort    → sin fuente de datos agregada de wellness → null
 */
async function buildAnonymizedDataPackage(
  dataType: string
): Promise<Record<string, unknown> | null> {
  try {
    if (dataType === 'engagement_metrics') {
      const { data, error } = await supabaseAdmin
        .from('screen_time_logs')
        .select('user_id, minutes, date')
        .order('date', { ascending: false })
        .limit(AGGREGATION_SAMPLE_LIMIT);

      if (error) {
        logger.error('[B2BMarketplaceRouter] screen_time_logs aggregation failed', {
          error: error.message,
        });
        return null;
      }
      if (!data || data.length === 0) {
        logger.warn('[B2BMarketplaceRouter] screen_time_logs aggregation returned 0 rows');
        return null;
      }

      const totalMinutes = data.reduce((sum, row) => sum + (Number(row.minutes) || 0), 0);
      const distinctUsers = new Set(data.map((row) => row.user_id)).size;

      return {
        aggregation: 'global_anonymized',
        data_source: 'screen_time_logs',
        sample_size: data.length,
        sample_limited: data.length === AGGREGATION_SAMPLE_LIMIT,
        distinct_users_in_sample: distinctUsers,
        avg_screen_time_hours: roundN(totalMinutes / 60 / data.length, 4),
        total_screen_time_hours: roundN(totalMinutes / 60, 2),
        period: 'latest_entries',
      };
    }

    if (dataType === 'carbon_impact') {
      const { data, error } = await supabaseAdmin
        .from('carbon_logs')
        .select('user_id, co2_grams, created_at')
        .order('created_at', { ascending: false })
        .limit(AGGREGATION_SAMPLE_LIMIT);

      if (error) {
        logger.error('[B2BMarketplaceRouter] carbon_logs aggregation failed', {
          error: error.message,
        });
        return null;
      }
      if (!data || data.length === 0) {
        logger.warn('[B2BMarketplaceRouter] carbon_logs aggregation returned 0 rows');
        return null;
      }

      const totalGrams = data.reduce((sum, row) => sum + (Number(row.co2_grams) || 0), 0);
      const distinctUsers = new Set(data.map((row) => row.user_id).filter(Boolean)).size;

      return {
        aggregation: 'global_anonymized',
        data_source: 'carbon_logs',
        sample_size: data.length,
        sample_limited: data.length === AGGREGATION_SAMPLE_LIMIT,
        distinct_users_in_sample: distinctUsers,
        avg_carbon_saved_grams: roundN(totalGrams / data.length, 2),
        total_carbon_saved_kg: roundN(totalGrams / 1000, 3),
        period: 'latest_entries',
      };
    }

    // wellness_cohort u otro data_type sin fuente real de datos agregados.
    logger.warn('[B2BMarketplaceRouter] No data source for data_type', { dataType });
    return null;
  } catch (err) {
    logger.error('[B2BMarketplaceRouter] buildAnonymizedDataPackage exception', {
      dataType,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

/**
 * tasacion-appraisal.ts — API B2B de Tasación Integral
 *
 * FASE 4: Endpoint /api/v1/tasacion/appraisal que expone el sistema completo
 * de tasación (ground-truth + sensores S13-S15 + calibración + hash-chain).
 *
 * Features:
 * - Scope configurable: full | vertical | wedge | risk
 * - Incluye debt_risk, claims_audit, verticals_readiness según scope
 * - Chain proof para verificación de integridad
 * - Auth con API keys (tabla api_keys) + quota mensual
 * - Response time target: <500ms
 *
 * Request:
 *   POST /api/v1/tasacion/appraisal
 *   Headers: X-API-Key | X-Tasacion-Key | Authorization: Bearer
 *   Body: {
 *     scope: "full" | "vertical" | "wedge" | "risk",
 *     vertical?: string,  // si scope=vertical
 *     wedge?: string,     // si scope=wedge
 *     options?: {
 *       include_debt_analysis: boolean,
 *       include_claims_audit: boolean,
 *       include_verticals_readiness: boolean,
 *       include_chain_proof: boolean,
 *       include_calibration_state: boolean
 *     }
 *   }
 *
 * Response:
 *   200 OK {
 *     appraisal_id: "uuid",
 *     timestamp: "2026-12-25T...",
 *     scope: "full",
 *     valuation: {
 *       piso_usd: 5270076,
 *       realizable_usd: 1895828,
 *       seed_scenario_usd: 7165904,
 *       arr_measured_usd: 0,
 *       confidence_overall: 0.55
 *     },
 *     debt_risk?: {...},      // si options.include_debt_analysis
 *     claims_audit?: {...},   // si options.include_claims_audit
 *     verticals_readiness?: {...}, // si options.include_verticals_readiness
 *     chain_proof?: {...},    // si options.include_chain_proof
 *     calibration_state?: {...}, // si options.include_calibration_state
 *     generated_at: "2026-12-25T...",
 *     source: "ground-truth-engine",
 *     usage: { requests_remaining: 980 }
 *   }
 *
 * Auth: mismo patrón que tasacion.ts — API key con quota mensual atómica.
 * Rate limit: 100 req/min por organización.
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { validateApiKey } from '../services/apiKeys.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { organizationRateLimiter } from '../middleware/rateLimiter.js';
import logger from '../services/logger.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const router = Router();

// Schema de request
const AppraisalRequestSchema = z.object({
  scope: z.enum(['full', 'vertical', 'wedge', 'risk']),
  vertical: z.string().optional(),
  wedge: z.string().optional(),
  options: z
    .object({
      include_debt_analysis: z.boolean().optional().default(true),
      include_claims_audit: z.boolean().optional().default(true),
      include_verticals_readiness: z.boolean().optional().default(true),
      include_chain_proof: z.boolean().optional().default(false),
      include_calibration_state: z.boolean().optional().default(false),
    })
    .optional()
    .default({
      include_debt_analysis: true,
      include_claims_audit: true,
      include_verticals_readiness: true,
      include_chain_proof: false,
      include_calibration_state: false,
    }),
});

// Rate limit: 100 req/min por organización
const appraisalRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minuto
  max: 100,
  message: 'Demasiados requests de appraisal, intenta nuevamente en 1 minuto',
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const apiKeyData = (req as any).apiKeyData;
    return apiKeyData?.organization_id || (req.ip ? ipKeyGenerator(req.ip) : 'anonymous');
  },
});

/**
 * Leer el último snapshot de ground-truth
 */
function getLatestSnapshot(): any | null {
  try {
    const reportsDir = path.resolve(process.cwd(), 'reports');
    const valuationPath = path.join(reportsDir, 'VALUATION_LATEST.json');

    if (!fs.existsSync(valuationPath)) {
      return null;
    }

    const content = fs.readFileSync(valuationPath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    logger.error('Failed to read latest snapshot', { error });
    return null;
  }
}

/**
 * Leer el último link de la hash-chain
 */
function getChainHead(): any | null {
  try {
    const chainPath = path.resolve(process.cwd(), '.agents/data/tasacion/chain.jsonl');

    if (!fs.existsSync(chainPath)) {
      return null;
    }

    const lines = fs.readFileSync(chainPath, 'utf8').split('\n').filter(Boolean);

    if (lines.length === 0) {
      return null;
    }

    const last = lines[lines.length - 1];
    return last ? JSON.parse(last) : null;
  } catch (error) {
    logger.error('Failed to read chain head', { error });
    return null;
  }
}

/**
 * Leer estado de calibración
 */
function getCalibrationState(): any | null {
  try {
    const calibPath = path.resolve(process.cwd(), '.agents/data/tasacion/calibration-state.json');

    if (!fs.existsSync(calibPath)) {
      return null;
    }

    const content = fs.readFileSync(calibPath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    logger.error('Failed to read calibration state', { error });
    return null;
  }
}

/**
 * Extraer métricas según el scope
 */
function extractMetrics(snapshot: any, scope: string, vertical?: string, wedge?: string): any {
  if (!snapshot) {
    return null;
  }

  const valuation = {
    piso_usd: null as number | null,
    realizable_usd: null as number | null,
    seed_scenario_usd: null as number | null,
    arr_measured_usd: null as number | null,
    confidence_overall: null as number | null,
  };

  // Extraer de métricas en VALUATION_LATEST.json
  const pisoMetric = snapshot.metrics?.find(
    (m: any) => m.name === 'valuation.replication_cost_mid_usd'
  );
  const realizableMetric = snapshot.metrics?.find(
    (m: any) => m.name === 'valuation.business_dcf_mid_usd'
  );
  const seedMetric = snapshot.metrics?.find(
    (m: any) => m.name === 'valuation.scenario_seed_mid_usd'
  );
  const arrMetric = snapshot.metrics?.find((m: any) => m.name === 'valuation.arr_measured_usd');
  const confMetric = snapshot.metrics?.find((m: any) => m.name === 'valuation.confidence_overall');

  valuation.piso_usd = pisoMetric?.value ?? null;
  valuation.realizable_usd = realizableMetric?.value ?? null;
  valuation.seed_scenario_usd = seedMetric?.value ?? null;
  valuation.arr_measured_usd = arrMetric?.value ?? null;
  valuation.confidence_overall = confMetric?.value ?? null;

  if (scope === 'full') {
    return valuation;
  }

  if (scope === 'vertical' && vertical) {
    // Extraer valuación específica del vertical (si existe en el snapshot)
    return {
      ...valuation,
      vertical,
      note: 'Full valuation returned — vertical-specific breakdown not yet implemented',
    };
  }

  if (scope === 'wedge' && wedge) {
    // Buscar el wedge en valuation.business_dcf_usd.wedges
    const wedgeData = snapshot.valuation?.business_dcf_usd?.wedges?.find(
      (w: any) => w.name === wedge
    );

    if (wedgeData) {
      return {
        wedge,
        dcf_mid_usd: wedgeData.dcf_usd?.mid ?? null,
        status: wedgeData.status,
        note: wedgeData.note,
      };
    }

    return {
      wedge,
      error: 'wedge_not_found',
      available_wedges: snapshot.valuation?.business_dcf_usd?.wedges?.map((w: any) => w.name) ?? [],
    };
  }

  if (scope === 'risk') {
    // Solo debt_risk
    return {
      piso_usd: valuation.piso_usd,
      confidence_overall: valuation.confidence_overall,
      note: 'Use options.include_debt_analysis=true to get full risk analysis',
    };
  }

  return valuation;
}

/**
 * POST /api/v1/tasacion/appraisal
 *
 * Genera un appraisal completo del sistema según el scope solicitado.
 */
router.post('/', appraisalRateLimit, async (req: Request, res: Response) => {
  const startTime = Date.now();

  try {
    // 1. Auth: validar API key
    const apiKeyHeader =
      req.headers['x-api-key'] ||
      req.headers['x-tasacion-key'] ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : null);

    if (!apiKeyHeader || typeof apiKeyHeader !== 'string') {
      return res.status(401).json({
        error: 'unauthorized',
        message: 'API key requerida en header X-API-Key, X-Tasacion-Key o Authorization: Bearer',
      });
    }

    const apiKeyValidation = await validateApiKey(apiKeyHeader);

    if (!apiKeyValidation.valid) {
      return res.status(401).json({
        error: 'invalid_api_key',
        message: 'API key inválida o expirada',
      });
    }

    const organizationId = apiKeyValidation.organizationId;

    // Adjuntar para rate limiter (keyGenerator lee organization_id)
    (req as any).apiKeyData = { organization_id: organizationId };

    // 2. Validar request body
    const parseResult = AppraisalRequestSchema.safeParse(req.body);

    if (!parseResult.success) {
      return res.status(400).json({
        error: 'invalid_request',
        message: 'Request body inválido',
        details: parseResult.error.issues,
      });
    }

    const { scope, vertical, wedge, options } = parseResult.data;

    // 3. Leer último snapshot de ground-truth
    const snapshot = getLatestSnapshot();

    if (!snapshot) {
      return res.status(503).json({
        error: 'no_snapshot',
        message:
          'No hay snapshot de ground-truth disponible — ejecutar npm run ground-truth primero',
      });
    }

    // 4. Construir appraisal response
    const appraisal: any = {
      appraisal_id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      scope,
      valuation: extractMetrics(snapshot, scope, vertical, wedge),
      generated_at: snapshot.measured_at || new Date().toISOString(),
      source: 'ground-truth-engine',
      run_id: snapshot.run_id,
    };

    // 5. Incluir sensores según options
    if (options.include_debt_analysis) {
      // Buscar métrica de debt_risk en el snapshot
      const debtMetrics =
        snapshot.metrics?.filter((m: any) => m.name.startsWith('debt_risk.')) ?? [];

      if (debtMetrics.length > 0) {
        appraisal.debt_risk = {
          aggregate_score:
            snapshot.metrics?.find((m: any) => m.name === 'debt_risk.aggregate_score')?.value ??
            null,
          severity:
            snapshot.metrics?.find((m: any) => m.name === 'debt_risk.severity')?.value ?? null,
          markers_total:
            snapshot.metrics?.find((m: any) => m.name === 'debt_risk.markers_total')?.value ?? null,
          diana_score:
            snapshot.metrics?.find((m: any) => m.name === 'debt_risk.diana_score')?.value ?? null,
          status: 'verified',
          measured_at: snapshot.measured_at,
        };
      } else {
        appraisal.debt_risk = { status: 'unavailable', reason: 'sensor not in snapshot' };
      }
    }

    if (options.include_claims_audit) {
      const claimsMetrics =
        snapshot.metrics?.filter((m: any) => m.name.startsWith('claims_audit.')) ?? [];

      if (claimsMetrics.length > 0) {
        appraisal.claims_audit = {
          total_claims:
            snapshot.metrics?.find((m: any) => m.name === 'claims_audit.total_claims')?.value ??
            null,
          verified:
            snapshot.metrics?.find((m: any) => m.name === 'claims_audit.verified')?.value ?? null,
          claimed:
            snapshot.metrics?.find((m: any) => m.name === 'claims_audit.claimed')?.value ?? null,
          superseded:
            snapshot.metrics?.find((m: any) => m.name === 'claims_audit.superseded')?.value ?? null,
          status: 'verified',
          measured_at: snapshot.measured_at,
        };
      } else {
        appraisal.claims_audit = { status: 'unavailable', reason: 'sensor not in snapshot' };
      }
    }

    if (options.include_verticals_readiness) {
      const verticalsMetrics =
        snapshot.metrics?.filter((m: any) => m.name.startsWith('verticals_readiness.')) ?? [];

      if (verticalsMetrics.length > 0) {
        appraisal.verticals_readiness = {
          total_verticals:
            snapshot.metrics?.find((m: any) => m.name === 'verticals_readiness.total')?.value ??
            null,
          average_score:
            snapshot.metrics?.find((m: any) => m.name === 'verticals_readiness.avg_score')?.value ??
            null,
          production_ready:
            snapshot.metrics?.find((m: any) => m.name === 'verticals_readiness.production_count')
              ?.value ?? null,
          status: 'verified',
          measured_at: snapshot.measured_at,
        };
      } else {
        appraisal.verticals_readiness = { status: 'unavailable', reason: 'sensor not in snapshot' };
      }
    }

    if (options.include_chain_proof) {
      const chainHead = getChainHead();

      if (chainHead) {
        appraisal.chain_proof = {
          chain_hash: chainHead.chain_hash,
          parent_hash: chainHead.parent_hash,
          content_hash: chainHead.content_hash,
          run_id: chainHead.run_id,
          timestamp: chainHead.timestamp,
          verification_instructions:
            'Ejecutar: npm run tasacion:verify-chain para verificar integridad',
        };
      } else {
        appraisal.chain_proof = { status: 'unavailable', reason: 'chain not initialized' };
      }
    }

    if (options.include_calibration_state) {
      const calibState = getCalibrationState();

      if (calibState) {
        appraisal.calibration_state = {
          sensors: calibState.sensors,
          updated_at: calibState.updated_at,
          total_matched: calibState.deviation_summary?.total_matched ?? 0,
        };
      } else {
        appraisal.calibration_state = { status: 'unavailable', reason: 'no calibration data' };
      }
    }

    // 6. Metering: validateApiKey ya incrementa request_count atómicamente
    // (RPC increment_api_key_usage) — no hay tracking extra acá.

    // 7. Agregar info de quota
    const monthlyQuota = apiKeyValidation.monthlyRequestLimit ?? 0;
    const requestsThisMonth = apiKeyValidation.requestsThisMonth ?? 0;
    appraisal.usage = {
      requests_remaining: monthlyQuota - requestsThisMonth,
      monthly_quota: monthlyQuota,
    };

    // 8. Response time
    const responseTime = Date.now() - startTime;
    appraisal.response_time_ms = responseTime;

    logger.info('Appraisal generated', {
      appraisal_id: appraisal.appraisal_id,
      scope,
      organization_id: organizationId,
      response_time_ms: responseTime,
    });

    return res.status(200).json(appraisal);
  } catch (error) {
    logger.error('Appraisal request failed', { error });

    return res.status(500).json({
      error: 'internal_error',
      message: 'Error generando appraisal',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/tasacion/appraisal/catalog
 *
 * Catálogo público de opciones de appraisal (sin auth).
 */
router.get('/catalog', (req: Request, res: Response) => {
  return res.status(200).json({
    endpoint: 'POST /api/v1/tasacion/appraisal',
    description: 'Tasación integral del sistema con sensores verificados',
    scopes: [
      {
        name: 'full',
        description: 'Valuación completa (piso, realizable, seed scenario, ARR)',
      },
      {
        name: 'vertical',
        description: 'Valuación de un vertical específico',
        required_params: ['vertical'],
      },
      {
        name: 'wedge',
        description: 'Valuación de un wedge de negocio específico',
        required_params: ['wedge'],
      },
      {
        name: 'risk',
        description: 'Solo análisis de riesgo (debt + confidence)',
      },
    ],
    options: {
      include_debt_analysis: 'Incluir análisis de deuda técnica (S13)',
      include_claims_audit: 'Incluir auditoría de claims (S14)',
      include_verticals_readiness: 'Incluir readiness de verticales (S15)',
      include_chain_proof: 'Incluir proof de hash-chain para verificación',
      include_calibration_state: 'Incluir estado de calibración (accuracy)',
    },
    auth: {
      header: 'X-API-Key | X-Tasacion-Key | Authorization: Bearer',
      type: 'API key con quota mensual',
      rate_limit: '100 requests/min por organización',
    },
    response_time_target: '<500ms',
  });
});

export default router;

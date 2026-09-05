/**
 * ByeBut Backend - Public API Routes
 * 
 * Endpoints de acceso público para organizaciones B2B:
 *  - GET  /api/v1/public/docs           → schema OpenAPI 3.0 (no requiere auth)
 *  - GET  /api/v1/public/devices       → dispositivos de la organización autenticada
 *  - GET  /api/v1/public/carbon/summary → resumen de carbono de la organización
 * 
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §9.1
 */

import express, { Request, Response } from 'express';
import { asyncHandler, ForbiddenError } from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import { requireApiKey } from '../middleware/publicApiAuth.js';
import { createApiKeyRateLimiter } from '../middleware/rateLimiter.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { openApiSpec } from '../openapi.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: API key auth + rate limiting
// ═══════════════════════════════════════════════════════════════════════════════

// Apply rate limiter to all routes
router.use(createApiKeyRateLimiter());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: GET /api/v1/public/docs
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retorna el schema OpenAPI 3.0 de la API pública.
 * No requiere autenticación (endpoint público).
 * 
 * Respuesta (200): OpenAPI 3.0 JSON schema
 */
router.get(
  '/docs',
  asyncHandler(async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.status(200).json(openApiSpec);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: GET /api/v1/public/devices
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retorna los dispositivos de la organización autenticada.
 * Aísla datos por organización: nunca retorna dispositivos de otras orgs.
 * Requiere API key válida y plan tier elegible.
 * 
 * Respuesta (200):
 * {
 *   "devices": [
 *     {
 *       "device_id": "device-123",
 *       "device_type": "phone",
 *       "storage_mode": "cloud",
 *       "created_at": "2026-09-01T00:00:00Z"
 *     }
 *   ]
 * }
 * 
 * Errores:
 * - 401: API key ausente o inválida
 * - 403: Plan tier no elegible
 */
router.get(
  '/devices',
  requireApiKey,
  asyncHandler(async (req: any, res: Response) => {
    const orgId = req.apiOrganization?.id;

    if (!orgId) {
      throw new ForbiddenError('Organization not found in request context', 'ORG_NOT_FOUND');
    }

    // Query devices for this organization only
    const { data: devices, error } = await supabaseAdmin
      .from('devices_unified')
      .select('device_id, device_type, storage_mode, created_at')
      .eq('organization_id', orgId);

    if (error) {
      logger.error('[PublicApiRouter] Devices query failed', {
        orgId,
        error: error.message,
      });
      throw new Error('Failed to query devices');
    }

    logger.info('[PublicApiRouter] Devices retrieved', {
      orgId,
      count: devices?.length || 0,
    });

    res.status(200).json({ devices: devices || [] });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 3: GET /api/v1/public/carbon/summary
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retorna el resumen de carbono de la organización autenticada.
 * Aísla datos por organización: nunca retorna carbono de otras orgs.
 * Requiere API key válida y plan tier elegible.
 * 
 * Respuesta (200):
 * {
 *   "total_credits": 1500,
 *   "available_credits": 750,
 *   "co2_avoided_kg": 2500,
 *   "certification_level": "silver"
 * }
 * 
 * Errores:
 * - 401: API key ausente o inválida
 * - 403: Plan tier no elegible
 */
router.get(
  '/carbon/summary',
  requireApiKey,
  asyncHandler(async (req: any, res: Response) => {
    const orgId = req.apiOrganization?.id;

    if (!orgId) {
      throw new ForbiddenError('Organization not found in request context', 'ORG_NOT_FOUND');
    }

    // Query carbon credentials for this organization
    const { data: credentials, error } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('organization_id', orgId)
      .single();

    if (error) {
      logger.error('[PublicApiRouter] Carbon credentials query failed', {
        orgId,
        error: error.message,
      });
      throw new Error('Failed to query carbon credentials');
    }

    const summary = credentials || {
      total_credits: 0,
      available_credits: 0,
      co2_avoided_kg: 0,
      certification_level: 'none',
    };

    logger.info('[PublicApiRouter] Carbon summary retrieved', {
      orgId,
      totalCredits: summary.total_credits,
    });

    res.status(200).json(summary);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

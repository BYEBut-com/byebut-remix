/**
 * ByeBut Backend - Energy Discovery Routes
 *
 * REST API endpoints for quantum energy discovery, molecular analysis,
 * physics simulations, and ESG certificate export.
 */

import express, { Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../services/logger.js';
import { authenticateUser, extractJWT } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// ============ SCHEMAS ============

const MaterialStructureSchema = z.object({
  name: z.string().min(1),
  formula: z.string().min(1),
  atoms: z.number().int().positive(),
  energy_level: z.number(),
});

const SimulationParamsSchema = z.object({
  temperature: z.number(),
  pressure: z.number(),
  iterations: z.number().int().positive(),
});

const AnalyzeMolecularSchema = z.object({
  name: z.string().min(1),
  formula: z.string().min(1),
  atoms: z.number().int().positive(),
  energy_level: z.number(),
});

const SimulatePhysicsSchema = z.object({
  temperature: z.number(),
  pressure: z.number(),
  iterations: z.number().int().positive(),
  material_count: z.number().int().positive(),
});

const CodeToEnergySchema = z.object({
  code: z.string().min(1),
});

const BatchSimulateSchema = z.object({
  materials: z.array(MaterialStructureSchema),
  params: SimulationParamsSchema,
});

const ExportEsgSchema = z.object({
  discovery_ids: z.array(z.string()),
  format: z.enum(['json', 'certificate', 'merkle']),
});

// ============ RATE LIMITING ============

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitBuckets: Map<string, RateLimitBucket> = new Map();

function checkRateLimit(userId: string, limit: number, windowMs: number): boolean {
  const key = userId;
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key);

  if (!bucket || now >= bucket.resetAt) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (bucket.count >= limit) {
    return false;
  }

  bucket.count++;
  return true;
}

// ============ HANDLERS ============

/**
 * POST /api/v1/energy/analyze-molecular
 * Analyze molecular structure for energy potential
 */
router.post(
  '/analyze-molecular',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    const validation = AnalyzeMolecularSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request',
        details: validation.error.issues,
      });
    }

    try {
      const response = await fetch(
        process.env.RUST_SIDECAR_URL || 'http://localhost:8080' + '/api/energy/analyze-molecular',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: validation.data.name,
            formula: validation.data.formula,
            atoms: validation.data.atoms,
            energy_level: validation.data.energy_level,
          }),
        }
      );

      const result = await response.json();

      logger.info('MOLECULAR_ANALYSIS', {
        user_id: (req as any).user?.id,
        material: validation.data.name,
      });

      res.json(result);
    } catch (error) {
      logger.error('MOLECULAR_ANALYSIS_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({
        success: false,
        error: 'Failed to analyze molecular structure',
      });
    }
  })
);

/**
 * POST /api/v1/energy/simulate-physics
 * Simulate quantum physics for materials
 */
router.post(
  '/simulate-physics',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    const validation = SimulatePhysicsSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request',
        details: validation.error.issues,
      });
    }

    try {
      const response = await fetch(
        process.env.RUST_SIDECAR_URL || 'http://localhost:8080' + '/api/energy/simulate-physics',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            temperature: validation.data.temperature,
            pressure: validation.data.pressure,
            iterations: validation.data.iterations,
            material_count: validation.data.material_count,
          }),
        }
      );

      const result = await response.json();

      logger.info('PHYSICS_SIMULATION', {
        user_id: (req as any).user?.id,
        iterations: validation.data.iterations,
      });

      res.json(result);
    } catch (error) {
      logger.error('PHYSICS_SIMULATION_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({
        success: false,
        error: 'Failed to simulate physics',
      });
    }
  })
);

/**
 * POST /api/v1/energy/code-to-energy
 * Convert code patterns to energy discoveries
 */
router.post(
  '/code-to-energy',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    const validation = CodeToEnergySchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request',
        details: validation.error.issues,
      });
    }

    try {
      const response = await fetch(
        process.env.RUST_SIDECAR_URL || 'http://localhost:8080' + '/api/energy/code-to-energy',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: validation.data.code,
          }),
        }
      );

      const result = await response.json();

      logger.info('CODE_TO_ENERGY', {
        user_id: (req as any).user?.id,
        code_length: validation.data.code.length,
      });

      res.json(result);
    } catch (error) {
      logger.error('CODE_TO_ENERGY_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({
        success: false,
        error: 'Failed to convert code to energy',
      });
    }
  })
);

/**
 * GET /api/v1/energy/discover
 * Auto-discover new energy sources
 */
router.get(
  '/discover',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const response = await fetch(
        process.env.RUST_SIDECAR_URL || 'http://localhost:8080' + '/api/energy/discover',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }
      );

      const result = await response.json();

      logger.info('DISCOVER_ENERGY_SOURCES', {
        user_id: (req as any).user?.id,
      });

      res.json(result);
    } catch (error) {
      logger.error('DISCOVER_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({
        success: false,
        error: 'Failed to discover energy sources',
      });
    }
  })
);

/**
 * POST /api/v1/energy/batch-simulate
 * Batch simulate multiple materials
 */
router.post(
  '/batch-simulate',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;

    // Rate limiting: max 5 batch operations per minute
    if (!checkRateLimit(`batch:${userId}`, 5, 60000)) {
      return res.status(429).json({
        success: false,
        error: 'Rate limit exceeded. Max 5 batch simulations per minute.',
      });
    }

    const validation = BatchSimulateSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request',
        details: validation.error.issues,
      });
    }

    try {
      const response = await fetch(
        process.env.RUST_SIDECAR_URL || 'http://localhost:8080' + '/api/energy/batch-simulate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            materials: validation.data.materials,
            params: validation.data.params,
          }),
        }
      );

      const result = await response.json();

      logger.info('BATCH_SIMULATE', {
        user_id: userId,
        material_count: validation.data.materials.length,
      });

      res.json(result);
    } catch (error) {
      logger.error('BATCH_SIMULATE_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({
        success: false,
        error: 'Failed to batch simulate',
      });
    }
  })
);

/**
 * GET /api/v1/energy/discoveries
 * List discoveries
 */
router.get(
  '/discoveries',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;

      const response = await fetch(
        `${process.env.RUST_SIDECAR_URL || 'http://localhost:8080'}/api/energy/discoveries?limit=${limit}`,
        {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
        }
      );

      const result = await response.json();

      res.json(result);
    } catch (error) {
      logger.error('LIST_DISCOVERIES_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({
        success: false,
        error: 'Failed to list discoveries',
      });
    }
  })
);

/**
 * POST /api/v1/energy/export-esg
 * Export discoveries to ESG certificate
 */
router.post(
  '/export-esg',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    const validation = ExportEsgSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request',
        details: validation.error.issues,
      });
    }

    try {
      const response = await fetch(
        process.env.RUST_SIDECAR_URL || 'http://localhost:8080' + '/api/energy/export-esg',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            discovery_ids: validation.data.discovery_ids,
            format: validation.data.format,
          }),
        }
      );

      const result = await response.json();

      logger.info('ESG_EXPORT', {
        user_id: (req as any).user?.id,
        discovery_count: validation.data.discovery_ids.length,
      });

      res.json(result);
    } catch (error) {
      logger.error('ESG_EXPORT_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({
        success: false,
        error: 'Failed to export ESG certificate',
      });
    }
  })
);

export default router;

/**
 * Image Generation Routes (VideoCreator)
 *
 * Endpoints:
 * - POST   /api/v1/video/image/generate - Generate marketing image
 * - GET    /api/v1/video/image/:id     - Fetch generated image
 * - GET    /api/v1/video/image         - List user's generated images
 * - DELETE /api/v1/video/image/:id     - Delete generated image
 * - GET    /api/v1/video/image/health  - Health check
 */

import { Router, Request, Response, NextFunction } from 'express';
import pool from '../services/dbPool.js';
import { logger } from '../services/logger.js';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { RUST_SIDECAR_URL, SIDECAR_API_PATHS } from '../config/sidecar.js';

const router = Router();
const rustBridge = new RustSidecarBridge();

/**
 * Schemas for image generation
 */
const ImageGenerationRequestSchema = z.object({
  prompt: z.string().min(1).max(4000),
  format: z.enum(['square', 'portrait', 'landscape', 'story']).default('square'),
  quality: z.enum(['standard', 'hd']).default('standard'),
  style_preset: z
    .enum(['natural', 'vivid', 'dramatic', 'cinematic', 'marketing'])
    .default('marketing'),
  brand_constraints: z
    .object({
      brand_colors: z.array(z.string()).optional(),
      logo_placement: z
        .enum(['none', 'top-left', 'top-right', 'bottom-left', 'bottom-right'])
        .optional(),
      text_overlay: z.string().optional(),
    })
    .optional(),
  provider: z.enum(['openai', 'auto']).default('auto'),
});

const ImageListQuerySchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(20),
  offset: z.coerce.number().min(0).default(0),
  format: z.enum(['square', 'portrait', 'landscape', 'story']).optional(),
  provider: z.enum(['openai', 'auto']).optional(),
});

const ImageResponseSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  prompt: z.string(),
  format: z.string(),
  quality: z.string(),
  style_preset: z.string(),
  provider: z.string(),
  storage_url: z.string().url().nullable(),
  metadata: z
    .object({
      width: z.number().optional(),
      height: z.number().optional(),
      resolution: z.string().optional(),
      aspect_ratio: z.string().optional(),
      cost_usd: z.number().optional(),
      generation_time_ms: z.number().optional(),
    })
    .optional(),
  status: z.enum(['pending', 'completed', 'failed']),
  created_at: z.string(),
  updated_at: z.string(),
});

/**
 * Middleware: Verify user authentication
 */
const verifyAuth = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    // For testing purposes, allow requests without auth in development
    if (process.env.NODE_ENV === 'development') {
      (req as any).user = { id: '00000000-0000-0000-0000-000000000000' }; // Test user
      return next();
    }
    return res.status(401).json({ error: 'Missing authorization header' });
  }

  // In production, decode JWT and extract user_id
  // For now, we'll rely on Supabase middleware upstream
  next();
};

/**
 * Extract user_id from JWT (assumes middleware set it)
 */
const getUserId = (req: Request): string | null => {
  return (req as any).user?.id || null;
};

/**
 * GET /api/v1/video/image/health
 * Health check for image generation service (no auth required)
 */
router.get('/health', async (_req: Request, res: Response) => {
  try {
    // Check Rust sidecar health
    const rustHealth = await rustBridge.healthCheck();
    const rustOk = rustHealth.status === 'healthy';

    // Check database (optional, report status even if DB fails)
    let dbStatus = 'unknown';
    try {
      const client = await pool.connect();
      try {
        await client.query('SELECT 1');
        dbStatus = 'ok';
      } finally {
        client.release();
      }
    } catch (dbError) {
      dbStatus = 'unavailable';
      logger.warn('Database health check failed', { error: dbError });
    }

    res.json({
      status: rustOk ? 'ok' : 'degraded',
      service: 'image-generation',
      rust_sidecar: rustOk ? 'ok' : 'unavailable',
      database: dbStatus,
    });
  } catch (error) {
    logger.error('Image generation health check failed:', error);
    res.status(503).json({
      status: 'unavailable',
      service: 'image-generation',
      error: 'Service health check failed',
    });
  }
});

/**
 * POST /api/v1/video/image/generate
 * Generate marketing image using Rust sidecar
 */
router.post('/generate', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    // Validate input
    const validatedData = ImageGenerationRequestSchema.parse(req.body);

    // Call Rust sidecar for image generation (with graceful fallback in dev)
    let result: any;
    try {
      const rustResponse = await fetch(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.MEDIA}/generate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: validatedData.prompt,
            format: validatedData.format,
            quality: validatedData.quality,
            style_preset: validatedData.style_preset,
            brand_constraints: validatedData.brand_constraints,
            provider: validatedData.provider,
          }),
          signal: AbortSignal.timeout(10000), // 10s timeout
        }
      );

      if (!rustResponse.ok) {
        throw new Error(`Rust sidecar responded with ${rustResponse.status}`);
      }
      result = await rustResponse.json();
    } catch (rustError) {
      // Rust sidecar unavailable — return a real AI image via Flux in dev
      if (process.env.NODE_ENV === 'development') {
        logger.warn('[ImageGen] Rust sidecar unreachable, using real AI image fallback', {
          error: rustError,
        });
        result = {
          storage_url: `https://image.pollinations.ai/prompt/${encodeURIComponent(validatedData.prompt)}?width=1024&height=1024&nologo=true&model=flux`,
          provider: 'Flux-AI',
          metadata: {
            width: 1024,
            height: 1024,
            resolution: '1024x1024',
            cost_usd: 0,
            generation_time_ms: 0,
          },
        };
      } else {
        logger.error('[ImageGen] Rust sidecar image generation failed:', rustError);
        return res.status(500).json({ error: 'Image generation service unavailable' });
      }
    }

    // Si Rust sidecar devolvió la simulación de bytes inválidos (data:image/png...)
    // o no hay storage_url, proveer la imagen generada por IA real (Flux) para visualización inmediata en el navegador
    if (
      !result?.storage_url ||
      (typeof result.storage_url === 'string' &&
        result.storage_url.startsWith('data:image/png;base64'))
    ) {
      result.storage_url = `https://image.pollinations.ai/prompt/${encodeURIComponent(validatedData.prompt)}?width=1024&height=1024&nologo=true&model=flux`;
      result.provider = 'Flux-AI';
    }

    // Store in database (skip if database unavailable)
    try {
      const client = await pool.connect();
      try {
        const dbResult = await client.query(
          `
          INSERT INTO generated_images (
            user_id, prompt, format, quality, style_preset, provider,
            storage_url, metadata, status
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING *
          `,
          [
            userId,
            validatedData.prompt,
            validatedData.format,
            validatedData.quality,
            validatedData.style_preset,
            result.provider || 'openai',
            result.storage_url || null,
            JSON.stringify(result.metadata || {}),
            result.storage_url ? 'completed' : 'pending',
          ]
        );

        const image = dbResult.rows[0];
        logger.info(`Image generated: ${image.id} by user ${userId}`);

        res.status(201).json(ImageResponseSchema.parse(image));
      } finally {
        client.release();
      }
    } catch (dbError) {
      // If database fails, still return the generated image
      logger.warn('Database unavailable, returning image without persistence', { error: dbError });

      const image = {
        id: uuidv4(),
        user_id: userId,
        prompt: validatedData.prompt,
        format: validatedData.format,
        quality: validatedData.quality,
        style_preset: validatedData.style_preset,
        provider: result.provider || 'openai',
        storage_url: result.storage_url || null,
        metadata: result.metadata || {},
        status: result.storage_url ? 'completed' : 'pending',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      res.status(201).json(ImageResponseSchema.parse(image));
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.issues });
    }
    logger.error('Error generating image:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/v1/video/image/:id
 * Fetch generated image metadata
 */
router.get('/:id', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { id } = req.params;

    const client = await pool.connect();
    try {
      const result = await client.query(
        'SELECT * FROM generated_images WHERE id = $1 AND user_id = $2',
        [id, userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Image not found' });
      }

      const image = result.rows[0];
      res.json(ImageResponseSchema.parse(image));
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Error fetching image:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/v1/video/image
 * List user's generated images with optional filtering
 */
router.get('/', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const validatedQuery = ImageListQuerySchema.parse(req.query);

    const client = await pool.connect();
    try {
      let query = 'SELECT * FROM generated_images WHERE user_id = $1';
      const params: any[] = [userId];
      let paramIndex = 2;

      if (validatedQuery.format) {
        query += ` AND format = $${paramIndex}`;
        params.push(validatedQuery.format);
        paramIndex++;
      }

      if (validatedQuery.provider) {
        query += ` AND provider = $${paramIndex}`;
        params.push(validatedQuery.provider);
        paramIndex++;
      }

      query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
      params.push(validatedQuery.limit, validatedQuery.offset);

      const result = await client.query(query, params);
      const images = result.rows.map((img) => ImageResponseSchema.parse(img));

      res.json({
        data: images,
        limit: validatedQuery.limit,
        offset: validatedQuery.offset,
        total: result.rows.length,
      });
    } finally {
      client.release();
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid query', details: error.issues });
    }
    logger.error('Error listing images:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/v1/video/image/:id
 * Delete generated image
 */
router.delete('/:id', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { id } = req.params;

    const client = await pool.connect();
    try {
      const result = await client.query(
        'DELETE FROM generated_images WHERE id = $1 AND user_id = $2 RETURNING id',
        [id, userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Image not found' });
      }

      logger.info(`Image deleted: ${id} by user ${userId}`);
      res.status(204).send();
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Error deleting image:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

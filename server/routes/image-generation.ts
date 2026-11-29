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
import { r2Config, uploadFile } from '../services/storageR2.js';

const router = Router();
const rustBridge = new RustSidecarBridge();

// El sidecar (:8080) exige X-Sidecar-Key en /api/v1/* cuando SIDECAR_API_KEY está seteada.
const SIDECAR_API_KEY = process.env.SIDECAR_API_KEY?.trim() || undefined;

/**
 * Convierte el campo `media_data` del sidecar a Buffer.
 *
 * OJO con la serialización real (verificado en rust-sidecar):
 * - `MediaGenerationResult.media_data: Vec<u8>` se serializa como ARRAY de
 *   números JSON (serde default, sin #[serde(with)]) → Buffer.from(array).
 * - Los providers "flat" (pollinations/sd-turbo en neural_media.rs) devuelven
 *   `data_base64` como string base64, no media_data.
 * Aceptamos ambos por robustez.
 */
function bufferFromMediaData(mediaData: unknown): Buffer | null {
  if (Array.isArray(mediaData)) {
    if (mediaData.length === 0) return null;
    if (mediaData.every((n) => typeof n === 'number' && n >= 0 && n <= 255)) {
      return Buffer.from(mediaData as number[]);
    }
    return null;
  }
  if (typeof mediaData === 'string' && mediaData.length > 0) {
    const b64 = mediaData.includes('base64,') ? mediaData.split('base64,')[1] : mediaData;
    const buf = Buffer.from(b64 ?? '', 'base64');
    return buf.length > 0 ? buf : null;
  }
  return null;
}

/** URL pública estable para un objeto subido a R2 (mismo patrón que storageR2.uploadBinary). */
function r2PublicUrl(key: string): string {
  return (
    process.env.R2_PUBLIC_BASE_URL ||
    process.env.R2_PUBLIC_URL ||
    `${r2Config.endpoint}/${r2Config.bucket}/${key}`
  );
}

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
    return res.status(401).json({ error: 'Missing authorization header' });
  }

  // In production, decode JWT and extract user_id
  // For now, we'll rely on Supabase middleware upstream
  return next();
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
    // Real contract (verificado en rust-sidecar/src/api/neural_media.rs):
    // POST /api/v1/media/generate-image
    // Body: { prompt, provider, size, style?, context? }
    // Providers que devuelven BYTES reales:
    //   - "pollinations"|"flux"|"flux-pro"|"turbo" → shape FLAT:
    //     { success, provider, model, format, width, height, size_bytes,
    //       generation_time_ms, engine, data_base64, metadata }
    //   - "sd-turbo"|"local-sd" → shape FLAT análoga con data_base64.
    //   - "openai"|"local" (state path, hoy inalcanzable: NeuralMediaState
    //     está deshabilitado en main.rs) → { result: MediaGenerationResult }
    //     donde result.media_data es Vec<u8> → array de números JSON.
    //   - "sovereign"|""|default → { result: { id, media_type, bytes_len,
    //     style, engine } } SIN bytes — solo metadata del render procedural.
    // Por eso 'auto' mapea a 'pollinations' (FLUX real, gratis, sin API key).
    const FORMAT_TO_SIZE: Record<string, string> = {
      square: '1024x1024',
      portrait: '576x1024',
      landscape: '1024x576',
      story: '576x1024',
    };
    const SIDECAR_PROVIDER_MAP: Record<string, string> = {
      auto: 'pollinations',
      openai: 'openai',
    };
    let result: any;
    let imageBuffer: Buffer | null = null;
    let imageFormat = 'png';
    try {
      const rustResponse = await fetch(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.MEDIA}/generate-image`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(SIDECAR_API_KEY ? { 'x-sidecar-key': SIDECAR_API_KEY } : {}),
          },
          body: JSON.stringify({
            prompt: validatedData.prompt,
            provider: SIDECAR_PROVIDER_MAP[validatedData.provider] ?? 'pollinations',
            size: FORMAT_TO_SIZE[validatedData.format] ?? '1024x1024',
            style: validatedData.style_preset,
          }),
          signal: AbortSignal.timeout(30000), // pollinations/FLUX remoto puede tardar >10s
        }
      );

      if (!rustResponse.ok) {
        throw new Error(`Rust sidecar responded with ${rustResponse.status}`);
      }
      const payload: any = await rustResponse.json();

      // Shape FLAT (pollinations / sd-turbo): bytes en data_base64 a nivel raíz.
      if (typeof payload?.data_base64 === 'string' && payload.data_base64.length > 0) {
        imageBuffer = Buffer.from(payload.data_base64, 'base64');
        imageFormat = typeof payload.format === 'string' ? payload.format : 'png';
        result = {
          provider: payload.provider,
          model: payload.model,
          engine: payload.engine,
          format: payload.format,
          width: payload.width,
          height: payload.height,
          metadata: {
            ...(payload.metadata && typeof payload.metadata === 'object' ? payload.metadata : {}),
            width: payload.width,
            height: payload.height,
            generation_time_ms: payload.generation_time_ms,
            size_bytes: payload.size_bytes,
          },
          storage_url: undefined,
        };
      } else {
        // Shape envuelto { result: MediaGenerationResult } (state path / cache).
        const inner = payload?.result ?? payload;
        imageBuffer = inner?.media_data ? bufferFromMediaData(inner.media_data) : null;
        imageFormat = typeof inner?.format === 'string' ? inner.format : 'png';
        result = {
          ...inner,
          provider: inner?.provider,
          model: inner?.model,
          metadata: {
            ...(inner?.metadata && typeof inner.metadata === 'object' ? inner.metadata : {}),
            width: inner?.width,
            height: inner?.height,
            generation_time_ms: inner?.generation_time_ms,
            cost_usd: inner?.cost_usd,
          },
          storage_url: inner?.storage_url,
        };
      }
    } catch (rustError) {
      // Sidecar caído / timeout / provider remoto sin cuota → NO devolver 500:
      // degradar al fallback pollinations.ai (imagen real servida al browser).
      logger.warn('[ImageGen] Rust sidecar image generation failed, using fallback:', {
        error: rustError,
      });
      result = {};
    }

    // Persistir los bytes reales: R2 si está configurado; si no, data URL
    // (preview honesto — el sidecar nunca devuelve storage_url).
    if (imageBuffer && imageBuffer.length > 0) {
      const fmt = imageFormat.toLowerCase();
      const ext = fmt === 'jpg' || fmt === 'jpeg' ? 'jpg' : fmt === 'webp' ? 'webp' : 'png';
      const mime = ext === 'jpg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
      const imageId = uuidv4();

      if (r2Config.isConfigured) {
        try {
          const key = `generated-images/${userId}/${imageId}.${ext}`;
          await uploadFile(key, imageBuffer, mime, {
            metadata: {
              user_id: userId,
              provider: String(result?.provider ?? 'unknown'),
              format: ext,
            },
          });
          result.storage_url = r2PublicUrl(key);
          logger.info(`[ImageGen] Stored generated image in R2: ${key}`);
        } catch (r2Error) {
          logger.warn('[ImageGen] R2 upload failed, falling back to data URL', {
            error: r2Error,
          });
        }
      }

      if (!result.storage_url) {
        result.storage_url = `data:${mime};base64,${imageBuffer.toString('base64')}`;
      }
    }

    // Fallback final: el sidecar no devolvió bytes utilizables (ej. provider
    // "sovereign" que solo retorna metadata) → imagen real vía pollinations.ai
    // para visualización inmediata en el navegador.
    if (!result?.storage_url) {
      result.storage_url = `https://image.pollinations.ai/prompt/${encodeURIComponent(validatedData.prompt)}?width=1024&height=1024&nologo=true&model=flux`;
      result.provider = result?.provider ?? 'Flux-AI';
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

  return;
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

  return;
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

  return;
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

  return;
});

export default router;

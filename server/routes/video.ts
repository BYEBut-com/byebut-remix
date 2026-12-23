/**
 * Video Streaming & Scheduled Programming Routes
 *
 * Endpoints:
 * - POST   /api/v1/video/upload     - Upload video with metadata
 * - GET    /api/v1/video/:videoId   - Fetch video metadata
 * - PUT    /api/v1/video/:videoId/schedule - Schedule video publication
 * - GET    /api/v1/video            - List user's videos
 * - DELETE /api/v1/video/:videoId   - Delete video
 * - GET    /api/v1/video/health     - Health check
 * - POST   /api/v1/video/generate   - Generate video via Rust Sidecar AI
 */

import { Router, Request, Response } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import { videoGenerationRateLimiter } from '../middleware/rateLimiter.js';
import pool from '../services/dbPool.js';
import { logger } from '../services/logger.js';
import {
  VideoUploadSchema,
  VideoScheduleSchema,
  ListVideosQuerySchema,
  VideoResponseSchema,
} from '../schemas/video.js';
import { z } from 'zod';
import { RUST_SIDECAR_URL, SIDECAR_API_PATHS } from '../config/sidecar.js';
import { r2Config, uploadFile } from '../services/storageR2.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const router = Router();

// El sidecar (:8080) exige X-Sidecar-Key en /api/v1/* cuando SIDECAR_API_KEY está seteada.
const SIDECAR_API_KEY = process.env.SIDECAR_API_KEY?.trim() || undefined;

// Directorio local de videos generados cuando R2 no está disponible.
// cwd del proceso byebut-api es la raíz del repo (ecosystem.config.cjs).
const GENERATED_VIDEO_DIR = path.resolve(
  process.env.GENERATED_MEDIA_DIR || path.join(process.cwd(), '.local-runtime', 'generated-videos')
);

/** URL pública HTTPS para objetos en R2 (mismo criterio que image-generation). */
function r2PublicUrl(key: string): string {
  const baseUrl = process.env.R2_PUBLIC_BASE_URL || process.env.R2_PUBLIC_URL;
  if (!baseUrl) {
    throw new Error('R2_PUBLIC_BASE_URL or R2_PUBLIC_URL must be configured for public assets');
  }
  const parsedUrl = new URL(baseUrl);
  if (parsedUrl.protocol !== 'https:') {
    throw new Error('The public R2 asset URL must use HTTPS');
  }
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  return `${baseUrl.replace(/\/+$/, '')}/${encodedKey}`;
}

/** Parsea `duration` del cliente: '10s' | 10 | '10' → segundos (1..30). */
function parseDurationSeconds(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(30, Math.max(1, Math.round(raw)));
  }
  if (typeof raw === 'string') {
    const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s*s?$/i);
    const seconds = m?.[1];
    if (seconds !== undefined) {
      return Math.min(30, Math.max(1, Math.round(parseFloat(seconds))));
    }
  }
  return 5;
}

/**
 * Middleware: Verify user authentication.
 * Antes solo chequeaba que existiera el header sin validar el JWT ni setear
 * req.user — las queries quedaban sin usuario. Ahora usa optionalAuth:
 * JWT válido → req.user real; ausente/inválido → los handlers devuelven 401
 * (o el fallback de desarrollo en getUserId).
 */
const verifyAuth = optionalAuth;

/**
 * Extract user_id from JWT (assumes middleware set it)
 */
const getUserId = (req: Request): string | null => {
  return (req as any).user?.id || null;
};

/**
 * POST /api/v1/video/generate
 * Generate a video using the Rust Sidecar AI engine
 */
router.post(
  '/generate',
  verifyAuth,
  videoGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const userId = getUserId(req);
      // Dev sin sesión: usuario sintético fijo (mismo criterio que authWithDevBypass).
      const effectiveUserId =
        userId ??
        (process.env.NODE_ENV === 'development' ? '00000000-0000-4000-8000-000000000001' : null);
      if (!effectiveUserId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      const {
        prompt,
        style = 'cinematic',
        duration = '5s',
        width,
        height,
        fps,
        segment,
        creative_mode,
      } = req.body ?? {};

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'prompt is required' });
      }

      const durationSeconds = parseDurationSeconds(duration);

      // Contrato real del sidecar (rust-sidecar/src/api/media.rs):
      // POST /api/v1/media/video/generate → bytes MP4 (video/mp4) + headers X-*.
      // Antes se esperaba JSON {job_id} → rustResponse.json() explotaba y el
      // usuario recibía 500 aunque el MP4 se hubiera generado.
      const rustResponse = await fetch(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.MEDIA}/video/generate`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(SIDECAR_API_KEY ? { 'x-sidecar-key': SIDECAR_API_KEY } : {}),
          },
          body: JSON.stringify({
            prompt: prompt.trim(),
            duration_seconds: durationSeconds,
            fps: typeof fps === 'number' ? fps : 15,
            width: typeof width === 'number' ? width : 854,
            height: typeof height === 'number' ? height : 480,
            creative_mode: creative_mode === true,
            segment: typeof segment === 'string' ? segment : undefined,
          }),
          signal: AbortSignal.timeout(180000),
        }
      );

      if (!rustResponse.ok) {
        const errText = await rustResponse.text().catch(() => '');
        logger.error('[VideoGen] Rust sidecar falló', {
          status: rustResponse.status,
          body: errText.slice(0, 300),
        });
        const unavailable = rustResponse.status === 503;
        return res.status(unavailable ? 503 : 502).json({
          error: unavailable ? 'video_engine_unavailable' : 'video_generation_failed',
          message: unavailable
            ? 'El motor de video no está disponible (¿falta ffmpeg en el sidecar?).'
            : `El motor de video respondió ${rustResponse.status}.`,
        });
      }

      const mp4 = Buffer.from(await rustResponse.arrayBuffer());
      if (mp4.length === 0) {
        return res
          .status(502)
          .json({ error: 'video_generation_failed', message: 'El motor devolvió un video vacío.' });
      }

      const meta = {
        generation_time_ms: Number(rustResponse.headers.get('x-generation-time-ms')) || null,
        frame_count: Number(rustResponse.headers.get('x-frame-count')) || null,
        codec: rustResponse.headers.get('x-codec') || null,
        resolution: rustResponse.headers.get('x-resolution') || null,
        style,
      };

      // Storage: R2 si está configurado; si no, disco local servido por /file/:name.
      const fileName = `${randomUUID()}.mp4`;
      let storageUrl: string | null = null;
      let storageKind: 'r2' | 'local' = 'local';
      let r2Key: string | null = null;

      if (r2Config.isConfigured) {
        try {
          r2Key = `generated-videos/${effectiveUserId}/${fileName}`;
          await uploadFile(r2Key, mp4, 'video/mp4');
          storageUrl = r2PublicUrl(r2Key);
          storageKind = 'r2';
        } catch (r2Error) {
          logger.warn('[VideoGen] R2 upload falló, fallback a disco local', { error: r2Error });
          r2Key = null;
        }
      }

      if (!storageUrl) {
        await mkdir(GENERATED_VIDEO_DIR, { recursive: true });
        await writeFile(path.join(GENERATED_VIDEO_DIR, fileName), mp4);
        storageUrl = `/api/v1/video/file/${fileName}`;
        storageKind = 'local';
      }

      // Persistir en `videos` (best-effort: el video ya está generado y servido;
      // si la DB falla se reporta persisted=false en vez de perder el resultado).
      let videoId: string | null = null;
      let persisted = false;
      try {
        const client = await pool.connect();
        try {
          const title = prompt.trim().slice(0, 120);
          const ins = await client.query(
            `INSERT INTO videos (user_id, title, description, storage_url, duration_seconds, resolution, file_size_bytes, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'draft') RETURNING id`,
            [
              effectiveUserId,
              title,
              `Generado por ByeBut Engine — style=${style} prompt="${prompt.trim().slice(0, 500)}"`,
              storageUrl,
              durationSeconds,
              meta.resolution,
              mp4.length,
            ]
          );
          videoId = ins.rows[0]?.id ?? null;
          persisted = videoId !== null;
        } finally {
          client.release();
        }
      } catch (dbError) {
        logger.warn('[VideoGen] No se pudo persistir el video en DB', { error: dbError });
      }

      logger.info(
        `[VideoGen] Video generado: ${mp4.length}B en ${meta.generation_time_ms}ms — ${storageKind}`
      );
      res.status(201).json({
        success: true,
        message: 'Video generado correctamente',
        video_id: videoId,
        video_url: storageUrl,
        storage_url: storageUrl,
        storage_kind: storageKind,
        persisted,
        file_size_bytes: mp4.length,
        duration_seconds: durationSeconds,
        ...meta,
      });
    } catch (error) {
      logger.error('[VideoGen] Unexpected error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }

    return;
  }
);

/**
 * GET /api/v1/video/file/:name
 * Sirve videos generados guardados en disco local (fallback cuando R2 no está).
 * Solo nombres generados por /generate (uuid.mp4) — sin path traversal.
 */
router.get('/file/:name', verifyAuth, async (req: Request, res: Response) => {
  const name = String(req.params.name || '');
  if (!/^[0-9a-f-]{36}\.mp4$/i.test(name)) {
    return res.status(400).json({ error: 'Invalid file name' });
  }
  const filePath = path.join(GENERATED_VIDEO_DIR, name);
  if (!existsSync(filePath)) {
    return res.status(404).json({ error: 'Video not found' });
  }
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  createReadStream(filePath).pipe(res);
  return;
});

/**
 * POST /api/v1/video/upload
 * Upload video with metadata
 */
router.post('/upload', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    // Validate input
    const validatedData = VideoUploadSchema.parse(req.body);

    const client = await pool.connect();
    try {
      const result = await client.query(
        `
        INSERT INTO videos (
          user_id, title, description, storage_url, thumbnail_url,
          duration_seconds, bitrate_kbps, resolution, file_size_bytes, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft')
        RETURNING *
        `,
        [
          userId,
          validatedData.title,
          validatedData.description || null,
          validatedData.storage_url,
          validatedData.thumbnail_url || null,
          validatedData.metadata?.duration_seconds || null,
          validatedData.metadata?.bitrate_kbps || null,
          validatedData.metadata?.resolution || null,
          validatedData.metadata?.file_size_bytes || null,
        ]
      );

      const video = result.rows[0];
      logger.info(`Video uploaded: ${video.id} by user ${userId}`);

      res.status(201).json(VideoResponseSchema.parse(video));
    } finally {
      client.release();
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.issues });
    }
    logger.error('Error uploading video:', error);
    res.status(500).json({ error: 'Internal server error' });
  }

  return;
});

/**
 * GET /api/v1/video/:videoId
 * Fetch video metadata
 */
router.get('/:videoId', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { videoId } = req.params;

    const client = await pool.connect();
    try {
      const result = await client.query('SELECT * FROM videos WHERE id = $1 AND user_id = $2', [
        videoId,
        userId,
      ]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Video not found' });
      }

      const video = result.rows[0];
      res.json(VideoResponseSchema.parse(video));
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Error fetching video:', error);
    res.status(500).json({ error: 'Internal server error' });
  }

  return;
});

/**
 * PUT /api/v1/video/:videoId/schedule
 * Schedule video publication
 */
router.put('/:videoId/schedule', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { videoId } = req.params;
    const validatedData = VideoScheduleSchema.parse(req.body);

    const client = await pool.connect();
    try {
      // First, verify ownership
      const checkResult = await client.query(
        'SELECT id FROM videos WHERE id = $1 AND user_id = $2',
        [videoId, userId]
      );

      if (checkResult.rows.length === 0) {
        return res.status(404).json({ error: 'Video not found' });
      }

      // Update with new schedule
      const status = validatedData.scheduled_at ? 'scheduled' : 'draft';
      const updateResult = await client.query(
        `
        UPDATE videos 
        SET scheduled_at = $1, status = $2
        WHERE id = $3 AND user_id = $4
        RETURNING *
        `,
        [validatedData.scheduled_at || null, status, videoId, userId]
      );

      const video = updateResult.rows[0];
      logger.info(`Video scheduled: ${videoId} for ${validatedData.scheduled_at || 'now'}`);

      res.json(VideoResponseSchema.parse(video));
    } finally {
      client.release();
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.issues });
    }
    logger.error('Error scheduling video:', error);
    res.status(500).json({ error: 'Internal server error' });
  }

  return;
});

/**
 * GET /api/v1/video
 * List user's videos with optional filtering
 */
router.get('/', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const validatedQuery = ListVideosQuerySchema.parse(req.query);

    const client = await pool.connect();
    try {
      let query = 'SELECT * FROM videos WHERE user_id = $1';
      const params: any[] = [userId];
      let paramIndex = 2;

      if (validatedQuery.status) {
        query += ` AND status = $${paramIndex}`;
        params.push(validatedQuery.status);
        paramIndex++;
      }

      query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
      params.push(validatedQuery.limit, validatedQuery.offset);

      const result = await client.query(query, params);
      const videos = result.rows.map((v) => VideoResponseSchema.parse(v));

      res.json({
        data: videos,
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
    logger.error('Error listing videos:', error);
    res.status(500).json({ error: 'Internal server error' });
  }

  return;
});

/**
 * DELETE /api/v1/video/:videoId
 * Delete video
 */
router.delete('/:videoId', verifyAuth, async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { videoId } = req.params;

    const client = await pool.connect();
    try {
      const result = await client.query(
        'DELETE FROM videos WHERE id = $1 AND user_id = $2 RETURNING id',
        [videoId, userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Video not found' });
      }

      logger.info(`Video deleted: ${videoId} by user ${userId}`);
      res.status(204).send();
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Error deleting video:', error);
    res.status(500).json({ error: 'Internal server error' });
  }

  return;
});

/**
 * GET /api/v1/video/health
 * Health check for video service
 */
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const client = await pool.connect();
    try {
      await client.query('SELECT 1');
      res.json({ status: 'ok', service: 'video' });
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Video health check failed:', error);
    res.status(503).json({ status: 'unavailable', error: 'Database connection failed' });
  }
});

export default router;

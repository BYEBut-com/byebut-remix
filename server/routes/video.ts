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

import { Router, Request, Response, NextFunction } from 'express';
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

const router = Router();

/**
 * Middleware: Verify user authentication
 */
const verifyAuth = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    // Dev bypass: allow unauthenticated requests in development
    if (process.env.NODE_ENV === 'development') {
      (req as any).user = { id: '00000000-0000-0000-0000-000000000000' };
      return next();
    }
    return res.status(401).json({ error: 'Missing authorization header' });
  }
  next();
};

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
router.post('/generate', verifyAuth, async (req: Request, res: Response) => {
  try {
    const { prompt, style = 'cinematic', duration = '10s' } = req.body;

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required' });
    }

    // Call Rust Sidecar for video generation (with graceful fallback in dev)
    let result: any;
    try {
      const rustResponse = await fetch(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.MEDIA}/video/generate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, style, duration }),
          signal: AbortSignal.timeout(15000),
        }
      );

      if (!rustResponse.ok) throw new Error(`Rust sidecar: ${rustResponse.status}`);
      result = await rustResponse.json();
    } catch (rustError) {
      if (process.env.NODE_ENV === 'development') {
        logger.warn('[VideoGen] Rust sidecar unreachable, using dev fallback', {
          error: rustError,
        });
        result = {
          job_id: `dev-${Date.now()}`,
          status: 'queued',
          message: `Video encolado en modo dev (Rust Sidecar caído). Prompt: "${prompt.slice(0, 60)}..."`,
          estimated_seconds: 30,
        };
      } else {
        logger.error('[VideoGen] Rust sidecar failed:', rustError);
        return res.status(500).json({ error: 'Video generation service unavailable' });
      }
    }

    logger.info(`[VideoGen] Job queued: ${result.job_id} — style=${style} duration=${duration}`);
    res.status(202).json(result);
  } catch (error) {
    logger.error('[VideoGen] Unexpected error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }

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

/**
 * GIF Explanations API Routes
 *
 * Express proxy to Rust Sidecar GIF generation endpoints
 *
 * Endpoints:
 * - POST /api/v1/gif/generate-from-video - Generate GIF from video
 * - POST /api/v1/gif/generate-from-frames - Generate GIF from frames
 */

import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  CircuitBreakerOpenError,
  RustSidecarBridge,
  SidecarDegradedError,
  SidecarTimeoutError,
  SidecarUnavailableError,
} from '../services/rustBridge.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const rustBridge = new RustSidecarBridge(process.env.RUST_SIDECAR_URL || 'http://localhost:8080');

// ============================================================================
// ZOD SCHEMAS
// ============================================================================

const GifFromVideoSchema = z.object({
  video_base64: z.string().min(1),
  duration_seconds: z.number().min(1).max(30),
  fps: z.number().min(1).max(30),
  width: z.number().min(320).max(1920),
  height: z.number().min(240).max(1080),
  quality: z.enum(['low', 'medium', 'high']),
  include_captions: z.boolean().default(false),
  caption_text: z.string().optional(),
  caption_position: z.enum(['top', 'bottom', 'center']).optional(),
  effects: z.array(z.enum(['grayscale', 'sepia', 'blur', 'pixelate', 'invert'])).optional(),
});

const GifFromFramesSchema = z.object({
  frames: z.array(z.string().min(1)).min(1).max(300),
  duration_seconds: z.number().min(1).max(30),
  fps: z.number().min(1).max(30),
  width: z.number().min(320).max(1920),
  height: z.number().min(240).max(1080),
  quality: z.enum(['low', 'medium', 'high']),
  include_captions: z.boolean().default(false),
  caption_text: z.string().optional(),
  caption_position: z.enum(['top', 'bottom', 'center']).optional(),
  effects: z.array(z.enum(['grayscale', 'sepia', 'blur', 'pixelate', 'invert'])).optional(),
});

// ============================================================================
// TYPES
// ============================================================================

export interface GifFromVideoRequest {
  video_base64: string;
  duration_seconds: number;
  fps: number;
  width: number;
  height: number;
  quality: 'low' | 'medium' | 'high';
  include_captions: boolean;
  caption_text?: string;
  caption_position?: 'top' | 'bottom' | 'center';
  effects?: string[];
}

export interface GifFromFramesRequest {
  frames: string[];
  duration_seconds: number;
  fps: number;
  width: number;
  height: number;
  quality: 'low' | 'medium' | 'high';
  include_captions: boolean;
  caption_text?: string;
  caption_position?: 'top' | 'bottom' | 'center';
  effects?: string[];
}

export interface GifGenerationResponse {
  success: boolean;
  result?: {
    gif_bytes: number[];
    duration_seconds: number;
    fps: number;
    width: number;
    height: number;
    frame_count: number;
    size_kb: number;
    quality: string;
    generation_time_ms: number;
  };
  error?: string;
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

const handleError = (res: Response, error: unknown, endpoint: string): Response => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${endpoint}] Error:`, message);

  if (error instanceof z.ZodError) {
    return res.status(400).json({
      error: 'Invalid GIF request',
      issues: error.issues,
    });
  }

  if (
    error instanceof SidecarUnavailableError ||
    error instanceof SidecarTimeoutError ||
    error instanceof CircuitBreakerOpenError
  ) {
    return res.status(503).json({
      error: 'GIF sidecar unavailable',
      message,
    });
  }

  if (error instanceof SidecarDegradedError) {
    const degradedStatus = /^Rust sidecar degraded: (\d{3})$/.exec(message);
    const status = degradedStatus?.[1] === '501' ? 501 : 502;
    return res.status(status).json({
      error: status === 501 ? 'GIF operation not implemented' : 'GIF sidecar degraded',
      message,
      ...(degradedStatus ? { upstream_status: Number(degradedStatus[1]) } : {}),
    });
  }

  const upstreamStatus = /^Rust sidecar error: (\d{3})$/.exec(message);
  if (upstreamStatus) {
    const status = Number(upstreamStatus[1]);
    return res.status(status === 501 ? 501 : status === 404 ? 502 : status).json({
      error: status === 501 ? 'GIF operation not implemented' : 'GIF sidecar request failed',
      upstream_status: status,
    });
  }

  if (message.includes('ffmpeg')) {
    return res.status(503).json({
      error: 'FFmpeg not available',
      message: 'Install FFmpeg from https://ffmpeg.org/download.html',
    });
  }

  return res.status(500).json({ error: 'Internal server error' });
};

// ============================================================================
// ROUTES
// ============================================================================

// POST /api/v1/gif/generate-from-video — sin consumidores conocidos; cómputo
// de sidecar → requireAuth (mismo criterio que /speech).
router.post('/generate-from-video', requireAuth, async (req: Request, res: Response) => {
  try {
    const body = GifFromVideoSchema.parse(req.body);

    const data = await rustBridge.proxyRequest(
      'POST',
      '/api/v1/gif/generate-from-video',
      body,
      60000
    );

    res.json(data);
  } catch (error: any) {
    handleError(res, error, 'generate-from-video');
  }
});

// POST /api/v1/gif/generate-from-frames
router.post('/generate-from-frames', requireAuth, async (req: Request, res: Response) => {
  try {
    const body = GifFromFramesSchema.parse(req.body);

    const data = await rustBridge.proxyRequest(
      'POST',
      '/api/v1/gif/generate-from-frames',
      body,
      60000
    );

    res.json(data);
  } catch (error: any) {
    handleError(res, error, 'generate-from-frames');
  }
});

export default router;

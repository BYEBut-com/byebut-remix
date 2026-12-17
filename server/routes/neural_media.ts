/**
 * Neural Media Studio API Routes
 *
 * Express proxy to Rust Sidecar neural media endpoints
 *
 * Endpoints:
 * - POST   /api/v1/media/generate-image - Generate image (DALL-E 3 or local)
 * - POST   /api/v1/media/generate-video - Generate video (ffmpeg + frames)
 * - POST   /api/v1/media/batch-generate - Batch generation
 * - POST   /api/v1/media/quality-check - Quality check from base64
 * - GET    /api/v1/media/cache-status - Cache statistics
 * - POST   /api/v1/media/clear-cache - Clear cache by pattern
 * - GET    /api/v1/media/templates - Brand templates list
 * - POST   /api/v1/media/export-multi-platform - Export asset to multiple formats and platforms
 */

import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import {
  CircuitBreakerOpenError,
  RustSidecarBridge,
  SidecarDegradedError,
  SidecarTimeoutError,
  SidecarUnavailableError,
} from '../services/rustBridge.js';
import { analyzeMedia, getPersistentTask } from '../services/mediaAiReview.js';

const router = Router();
const rustBridge = new RustSidecarBridge(
  process.env.RUST_MEDIA_SIDECAR_URL || 'http://localhost:8083'
);

// ============================================================================
// ZOD SCHEMAS
// ============================================================================

const ImageGenerationSchema = z.object({
  prompt: z.string().min(1).max(1000),
  provider: z.enum(['openai', 'local', 'stable-diffusion', 'sovereign']).default('sovereign'),
  size: z
    .enum(['256x256', '512x512', '1024x1024', '1792x1024', '1024x1792', 'square', 'hd'])
    .default('512x512'),
  style: z.string().optional(),
  context: z.string().optional(),
});

const VideoGenerationSchema = z.object({
  prompt: z.string().min(1).max(500),
  duration_seconds: z.number().min(1).max(60).optional(),
  fps: z.number().min(1).max(120).optional(),
  resolution: z.enum(['720p', '1080p', '4k', 'draft']).optional(),
  creative_mode: z.boolean().optional(),
  // Compat: clientes viejos podían enviar frames_per_second; el sidecar lo ignora.
  frames_per_second: z.number().min(1).max(120).optional(),
});

const BatchGenerationSchema = z.object({
  prompt: z.string().min(1).max(1000),
  count: z.number().int().min(1).max(20).default(4),
  provider: z.enum(['openai', 'local', 'stable-diffusion', 'sovereign']).optional(),
  size: z
    .enum(['256x256', '512x512', '1024x1024', '1792x1024', '1024x1792', 'square', 'hd'])
    .optional(),
  style: z.string().optional(),
});

const QualityCheckSchema = z.object({
  prompt: z.string().min(1).max(1000).optional(),
  provider: z.enum(['openai', 'local', 'stable-diffusion', 'sovereign']).optional(),
  size: z
    .enum(['256x256', '512x512', '1024x1024', '1792x1024', '1024x1792', 'square', 'hd'])
    .optional(),
  style: z.string().optional(),
  image_url: z.string().optional(),
  image_data: z.string().optional(),
  image_id: z.string().optional(),
});

const ClearCacheSchema = z.object({
  pattern: z.string().optional(),
});

const MultiPlatformExportSchema = z.object({
  master_data: z.string().min(1), // Base64 encoded
  media_type: z.enum(['image', 'audio', 'video']),
  target_platforms: z.array(z.enum(['ios', 'android', 'web', 'all'])).min(1),
  formats: z
    .array(z.enum(['png', 'jpg', 'webp', 'avif', 'svg', 'wav', 'mp3', 'ogg', 'ico', 'heic']))
    .min(1),
  include_metadata: z.boolean().default(false),
  quality: z.enum(['low', 'medium', 'high', 'ultra']).default('high'),
  srcset_sizes: z.array(z.number()).optional(),
  generate_icons: z.boolean().default(false),
  prompt: z.string().optional(),
  copyright: z.string().optional(),
});

// ============================================================================
// TYPES
// ============================================================================

export interface ImageGenerationRequest {
  prompt: string;
  provider: 'openai' | 'local' | 'stable-diffusion';
  size: '256x256' | '512x512' | '1024x1024' | '1792x1024' | '1024x1792';
  style?: string;
  context?: string;
}

export interface ImageGenerationResponse {
  result: MediaGenerationResult;
  quality_metrics: QualityMetrics;
  cached: boolean;
  execution_time_ms: number;
}

export interface MediaGenerationResult {
  id: string;
  media_type: 'image' | 'video';
  provider: string;
  url?: string;
  base64_data?: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface QualityMetrics {
  sharpness: number;
  color_balance: number;
  composition_score: number;
  brightness: number;
  contrast: number;
  overall_score: number;
}

export interface VideoGenerationRequest {
  prompt: string;
  duration_seconds: number;
  fps: number;
  resolution: '720p' | '1080p' | '4k';
  frames_per_second: number;
}

export interface VideoGenerationResponse {
  result: VideoResult;
  execution_time_ms: number;
}

export interface VideoResult {
  id: string;
  video_path: string;
  duration_seconds: number;
  fps: number;
  resolution: string;
  metadata: Record<string, unknown>;
}

export interface BatchGenerationResponse {
  results: BatchGenerationItemResult[];
  total_execution_time_ms: number;
}

export interface BatchGenerationItemResult {
  id: string;
  result?: MediaGenerationResult;
  error?: string;
  execution_time_ms: number;
}

export interface CacheStatusResponse {
  total_entries: number;
  total_size_bytes: number;
  oldest_entry: string | null;
  newest_entry: string | null;
  hit_rate: number;
}

export interface ClearCacheResponse {
  cleared_count: number;
  freed_bytes: number;
}

export interface BrandTemplate {
  id: string;
  name: string;
  description: string;
  prompt_template: string;
  default_style: string;
  default_size: string;
}

export interface MultiPlatformExportRequest {
  master_data: string; // Base64 encoded
  media_type: 'image' | 'audio' | 'video';
  target_platforms: ('ios' | 'android' | 'web' | 'all')[];
  formats: ('png' | 'jpg' | 'webp' | 'avif' | 'svg' | 'wav' | 'mp3' | 'ogg' | 'ico' | 'heic')[];
  include_metadata?: boolean;
  quality?: 'low' | 'medium' | 'high' | 'ultra';
  srcset_sizes?: number[];
  generate_icons?: boolean;
  prompt?: string;
  copyright?: string;
}

export interface MultiPlatformExportResponse {
  success: boolean;
  result: {
    exported_assets: ExportedAsset[];
    total_size_bytes: number;
    export_time_ms: number;
    srcset_html?: string;
    icons?: ExportedAsset[];
  };
  error?: string;
}

export interface ExportedAsset {
  filename: string;
  format: string;
  platform: string;
  data_base64: string;
  size_bytes: number;
  width?: number;
  height?: number;
  metadata?: AssetMetadata;
}

export interface AssetMetadata {
  prompt: string;
  timestamp: string;
  copyright: string;
  prompt_hash: string;
  exif_data?: Record<string, string>;
  iptc_data?: Record<string, string>;
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

const handleError = (res: Response, error: unknown, endpoint: string): Response => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${endpoint}] Error:`, message);

  if (error instanceof z.ZodError) {
    return res.status(400).json({
      error: 'Invalid media request',
      issues: error.issues,
    });
  }

  if (
    error instanceof SidecarUnavailableError ||
    error instanceof SidecarTimeoutError ||
    error instanceof CircuitBreakerOpenError
  ) {
    return res.status(503).json({
      error: 'Media sidecar unavailable',
      message,
    });
  }

  if (error instanceof SidecarDegradedError) {
    const degradedStatus = /^Rust sidecar degraded: (\d{3})$/.exec(message);
    const status = degradedStatus?.[1] === '501' ? 501 : 502;
    return res.status(status).json({
      error: status === 501 ? 'Media operation not implemented' : 'Media sidecar degraded',
      message,
      ...(degradedStatus ? { upstream_status: Number(degradedStatus[1]) } : {}),
    });
  }

  const upstreamStatus = /^Rust sidecar error: (\d{3})$/.exec(message);
  if (upstreamStatus) {
    const status = Number(upstreamStatus[1]);
    return res.status(status === 501 ? 501 : status === 404 ? 502 : status).json({
      error: status === 501 ? 'Media operation not implemented' : 'Media sidecar request failed',
      upstream_status: status,
    });
  }

  if (message.includes('ffmpeg not found')) {
    return res.status(503).json({
      error: 'ffmpeg not available',
      message: 'Install ffmpeg from https://ffmpeg.org/download.html',
    });
  }

  if (message.includes('OPENAI_API_KEY')) {
    return res.status(500).json({
      error: 'OpenAI API key missing',
      message: 'Set OPENAI_API_KEY env var for DALL-E 3 generation',
    });
  }

  return res.status(500).json({ error: 'Internal server error' });
};

// ============================================================================
// ROUTES
// ============================================================================

// POST /api/v1/media/generate-image
router.post(
  '/generate-image',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const body = ImageGenerationSchema.parse(req.body);

      const data = await rustBridge.proxyRequest(
        'POST',
        '/api/v1/media/generate-image',
        body,
        30000
      );

      res.json(data);
    } catch (error: any) {
      handleError(res, error, 'generate-image');
    }
  }
);

// POST /api/v1/media/generate-video
router.post(
  '/generate-video',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const body = VideoGenerationSchema.parse(req.body);

      const data = await rustBridge.proxyRequest(
        'POST',
        '/api/v1/media/generate-video',
        body,
        120000
      );

      res.json(data);
    } catch (error: any) {
      handleError(res, error, 'generate-video');
    }
  }
);

// POST /api/v1/media/batch-generate
router.post(
  '/batch-generate',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const body = BatchGenerationSchema.parse(req.body);

      // El sidecar espera un array plano de ImageGenerationRequest.
      // Generamos `count` requests con el mismo prompt base.
      const requests = Array.from({ length: body.count }, () => ({
        prompt: body.prompt,
        provider: body.provider ?? 'sovereign',
        size: body.size ?? '512x512',
        style: body.style,
      }));

      const data = await rustBridge.proxyRequest(
        'POST',
        '/api/v1/media/batch-generate',
        requests,
        120000
      );

      // Normalizamos la respuesta: el sidecar devuelve un array de
      // ImageGenerationResponse; el frontend espera un resumen agregado.
      const items = Array.isArray(data) ? data : [];
      const successful = items.filter((r: any) => r?.status === 'completed').length;
      res.json({
        success: true,
        total: items.length,
        successful,
        failed: items.length - successful,
        results: items,
      });
    } catch (error: any) {
      handleError(res, error, 'batch-generate');
    }
  }
);

// POST /api/v1/media/quality-check
router.post(
  '/quality-check',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const body = QualityCheckSchema.parse(req.body);

      // El sidecar espera ImageGenerationRequest {prompt, provider?, size?, style?}.
      const upstream = {
        prompt: body.prompt ?? 'quality-check',
        provider: body.provider ?? 'sovereign',
        size: body.size ?? '512x512',
        style: body.style,
      };

      const data = await rustBridge.proxyRequest(
        'POST',
        '/api/v1/media/quality-check',
        upstream,
        5000
      );

      res.json(data);
    } catch (error: any) {
      handleError(res, error, 'quality-check');
    }
  }
);

// GET /api/v1/media/cache-status
router.get('/cache-status', async (req: Request, res: Response) => {
  try {
    const data = await rustBridge.proxyRequest(
      'GET',
      '/api/v1/media/cache-status',
      undefined,
      5000
    );

    res.json(data);
  } catch (error: any) {
    handleError(res, error, 'cache-status');
  }
});

// POST /api/v1/media/clear-cache
router.post(
  '/clear-cache',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const body = ClearCacheSchema.parse(req.body);

      const data = await rustBridge.proxyRequest('POST', '/api/v1/media/clear-cache', body, 10000);

      res.json(data);
    } catch (error: any) {
      handleError(res, error, 'clear-cache');
    }
  }
);

// GET /api/v1/media/templates
router.get('/templates', async (req: Request, res: Response) => {
  try {
    const data = await rustBridge.proxyRequest('GET', '/api/v1/media/templates', undefined, 5000);

    res.json(data);
  } catch (error: any) {
    handleError(res, error, 'templates');
  }
});

// POST /api/v1/media/export-multi-platform
router.post(
  '/export-multi-platform',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const body = MultiPlatformExportSchema.parse(req.body);

      const data = await rustBridge.proxyRequest(
        'POST',
        '/api/v1/media/export-multi-platform',
        body,
        60000 // 60 seconds timeout for export
      );

      res.json(data);
    } catch (error: any) {
      handleError(res, error, 'export-multi-platform');
    }
  }
);

// ============================================================================
// AI MEDIA ANALYSIS (Astra video/audio understanding vía :8092)
// ============================================================================

const AnalyzeMediaSchema = z.object({
  kind: z.enum(['video', 'audio']),
  source: z.object({
    type: z.enum(['url', 'base64']),
    value: z.string().min(1),
    filename: z.string().max(255).optional(),
    content_type: z.string().max(100).optional(),
  }),
  prompt: z.string().min(1).max(4000),
  model: z.string().max(100).optional(),
  keep_file: z.boolean().optional(),
  persistent: z.boolean().optional(),
});

// POST /api/v1/media/analyze-media — sube el media a /v1/files del
// llm-sidecar y corre la Responses API (video_read / input_audio).
// persistent:true → background task; se consulta con el GET de abajo.
router.post(
  '/analyze-media',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const body = AnalyzeMediaSchema.parse(req.body);
      const result = await analyzeMedia(body);
      res.json(result);
    } catch (error: any) {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: 'Invalid analyze-media request', issues: error.issues });
      } else {
        console.error('[analyze-media] Error:', message);
        // 503 honesto cuando el provider openai no tiene key o el sidecar cae.
        const status = /no API key|unavailable|ECONNREFUSED|fetch failed/i.test(message)
          ? 503
          : 502;
        res.status(status).json({ error: 'Media AI analysis failed', message });
      }
    }
  }
);

// GET /api/v1/media/analyze-media/persistent/:id — estado de una tarea
// persistente (persistent reasoning, hasta 24h del lado de OpenAI).
router.get(
  '/analyze-media/persistent/:id',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const data = await getPersistentTask(String(req.params.id));
      res.json(data);
    } catch (error: any) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[analyze-media-persistent] Error:', message);
      res.status(502).json({ error: 'Persistent task lookup failed', message });
    }
  }
);

export default router;

/**
 * MediaForge API — generación de media (imagen/video) por API key.
 *
 * Capa de producto B2B sobre el pipeline real de rust-media-sidecar (:8083,
 * motor BSRE "Sovereign Render"). NO es un mock: cada request ejecuta el
 * render procedural real del sidecar y devuelve los bytes inline en base64.
 *
 * Autenticación: API key de organización (X-API-Key o Authorization: Bearer),
 * mismo mecanismo que /api/v1/public/v1 (services/apiKeys.js → tabla api_keys,
 * SHA-256, quota mensual por clave, metering atómico).
 *
 * Endpoints (montados en /api/v1/mediaforge por routes/loader.ts):
 *   GET  /            - catálogo público (sin auth)
 *   POST /generate    - genera imagen o video (1 unidad de quota por request)
 *   GET  /usage       - quota/usage de la API key (también consume 1 unidad,
 *                       igual que cualquier endpoint autenticado de la Public API)
 *   GET  /models      - catálogo estático de providers/tamaños soportados
 *
 * Limitaciones honestas (contrato real del sidecar, verificado en
 * rust-media-sidecar/src/main.rs):
 *   - El sidecar NO persiste: devuelve `media_data` como data URI base64
 *     (image_base64 / video_base64). Express lo persiste post-render a R2
 *     (o disco local → /file/:name) y devuelve `storage_url` durable.
 *   - provider/size/style se reenvían tal cual; el handler actual del sidecar
 *     usa prompt + size (mapeado a format) + style (como quality). `provider`
 *     es aceptado por el struct pero no altera el motor hoy.
 *   - Video es SÍNCRONO (bsre_generate_video await) con duration clamp 1-15s.
 *   - carbon_footprint_g es ESTIMACIÓN por tiempo de CPU (65W × grid avg),
 *     no medición real — se reenvía junto a carbon_source.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { SmartBriefSchema, compileSmartBriefData } from './smartBrief.js';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { validateApiKey, consumeMediaforgeCredits } from '../services/apiKeys.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { trackAPIUsage } from '../services/dataAnalyticsService.js';
import { organizationRateLimiter } from '../middleware/rateLimiter.js';
import {
  CircuitBreakerOpenError,
  RustSidecarBridge,
  SidecarDegradedError,
  SidecarTimeoutError,
  SidecarUnavailableError,
} from '../services/rustBridge.js';
import { DATA_PRICING, MEDIAFORGE_PRICING } from '../config/pricing.js';
import logger from '../services/logger.js';
import { r2Config, uploadFile } from '../services/storageR2.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const router = Router();

// Sidecar real de media (Neural Media Studio / BSRE). Mismo default que
// neural_media.ts: RUST_MEDIA_SIDECAR_URL o http://localhost:8083.
const rustBridge = new RustSidecarBridge(
  process.env.RUST_MEDIA_SIDECAR_URL || 'http://localhost:8083'
);

// Persistencia del media generado (mismo patrón que /api/v1/video/generate):
// R2 si está configurado; si no, disco local servido por /file/:name.
// cwd del proceso byebut-api es la raíz del repo (ecosystem.config.cjs).
const GENERATED_MEDIAFORGE_DIR = path.resolve(
  process.env.GENERATED_MEDIA_DIR ||
    path.join(process.cwd(), '.local-runtime', 'generated-mediaforge')
);

/** URL pública HTTPS para objetos en R2 (mismo criterio que video.ts). */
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

const MEDIAFORGE_FILE_RE = /^[0-9a-f-]{36}\.(png|jpe?g|webp|gif|mp4|webm|bin)$/i;

// Rate limit por organización (ventana por minuto) — mismo limiter que la
// Public API. Como los requests con API key no tienen req.user, la key cae al
// IP; el límite fino por credencial lo aplica generateRateLimiter más abajo.
router.use(organizationRateLimiter);

// ─── Billing bridge (mismo patrón que publicApi.ts) ──────────────────────────
// Cada request autenticado cuenta como api_calls_used en la suscripción
// data_analytics activa de la org (service_type 'api' — SKU DATA_PRICING.apiAccess).
// Lookup cacheado 60s; tracking fire-and-forget, nunca bloquea el request.
const apiSubCache = new Map<string, { subscriptionId: string | null; expiresAt: number }>();
const API_SUB_CACHE_TTL_MS = 60_000;

async function trackMediaForgeUsage(orgId: string, endpoint: string): Promise<void> {
  try {
    const cached = apiSubCache.get(orgId);
    let subscriptionId: string | null = null;
    if (cached && cached.expiresAt > Date.now()) {
      subscriptionId = cached.subscriptionId;
    } else {
      const { data } = await supabaseAdmin
        .from('data_analytics_subscriptions')
        .select('id')
        .eq('organization_id', orgId)
        .eq('service_type', 'api')
        .eq('status', 'active')
        .maybeSingle();
      subscriptionId = data?.id ?? null;
      apiSubCache.set(orgId, { subscriptionId, expiresAt: Date.now() + API_SUB_CACHE_TTL_MS });
    }
    if (!subscriptionId) return;
    await trackAPIUsage({ subscription_id: subscriptionId, endpoint, calls_count: 1 });
  } catch (err) {
    logger.warn('[MediaForge] Failed to track API usage for billing', {
      orgId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ─── API Key middleware (mismo contrato que publicApi.ts) ────────────────────

async function requireApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  const apiKey = req.headers['x-api-key'] || req.headers['authorization']?.replace('Bearer ', '');

  if (!apiKey) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'API key is required. Use X-API-Key or Authorization header.',
    });
    return;
  }

  const validation = await validateApiKey(apiKey as string);

  // Quota mensual excedido → 429 (capa de billing; el rate limit por minuto
  // sigue aplicando antes vía organizationRateLimiter).
  if (validation.quotaExceeded) {
    const resetsAt = validation.usageResetsAt ? new Date(validation.usageResetsAt) : null;
    const retryAfterSec = resetsAt
      ? Math.max(1, Math.ceil((resetsAt.getTime() - Date.now()) / 1000))
      : undefined;
    if (retryAfterSec) res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: 'QUOTA_EXCEEDED',
      message: 'Monthly request limit reached for this API key',
      requests_this_month: validation.requestsThisMonth,
      monthly_request_limit: validation.monthlyRequestLimit,
      usage_resets_at: validation.usageResetsAt ?? null,
      retry_after_seconds: retryAfterSec ?? null,
    });
    return;
  }

  if (!validation.valid) {
    res.status(401).json({
      error: 'INVALID_API_KEY',
      message: 'Invalid or expired API key',
    });
    return;
  }

  // Attach organization context (campos declarados globalmente en publicApi.ts)
  // + la validación completa para que /generate reporte el uso post-consumo.
  req.apiKey = apiKey as string;
  req.apiKeyId = validation.apiKeyId;
  req.organizationId = validation.organizationId;
  req.organization = validation.organization;
  (req as any).apiKeyValidation = validation;

  // Metering billing: no bloquea el request.
  if (validation.organizationId) {
    void trackMediaForgeUsage(validation.organizationId, req.path);
  }

  next();
}

/**
 * Rate limit fino por API key en el endpoint caro (generate). Se aplica
 * DESPUÉS de requireApiKey para keyear por apiKeyId (no por IP).
 * 30 generaciones/minuto por clave — prudente para un render que tarda ~7s.
 */
const generateRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as Request).apiKeyId || ipKeyGenerator(req as any),
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many generation requests for this API key. Please slow down.',
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many generation requests for this API key. Please slow down.',
      retryAfter: 60,
    });
  },
});

// ─── Schemas ─────────────────────────────────────────────────────────────────

const GenerateSchema = z
  .object({
    type: z.enum(['image', 'video']),
    prompt: z.string().min(1).max(2000),
    brief: SmartBriefSchema.optional(),
    // Imagen (ImageGenerationRequest del sidecar)
    size: z.enum(['256x256', '512x512', '1024x1024', 'square', 'hd']).optional(),
    style: z.string().max(200).optional(),
    provider: z.string().max(50).optional(),
    // Video (VideoGenerationRequest del sidecar — duration clamp real 1-15s)
    duration_seconds: z.number().int().min(1).max(15).optional(),
    fps: z.number().int().min(1).max(60).optional(),
    resolution: z.enum(['720p', '1080p', '4k', 'draft']).optional(),
    creative_mode: z.boolean().optional(),
  })
  .strict();

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Primer día del mes UTC siguiente — reset del ciclo de quota (mismo criterio que apiKeys.js). */
function nextMonthStartISO(date = new Date()): string {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString();
}

/** Parsea el data URI del sidecar: "data:image/png;base64,...." → mime + payload. */
function parseMediaDataUri(
  dataUri: unknown
): { mime: string; format: string; data: string } | null {
  if (typeof dataUri !== 'string' || dataUri.length === 0) return null;
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(dataUri);
  const mime = match?.[1];
  const data = match?.[2];
  if (mime && data) {
    const format = mime.split('/')[1] || 'bin';
    return { mime, format, data };
  }
  // Por robustez: si llega base64 crudo sin prefijo data:, lo aceptamos.
  return { mime: 'application/octet-stream', format: 'bin', data: dataUri };
}

/**
 * DATA_PRICING es Record<string, DataPricingConfig> → bajo noUncheckedIndexedAccess
 * `apiAccess` es opcional para el typecheck aunque el SKU exista en runtime.
 * Un solo lookup con fallback null explícito (nunca inventar precios).
 */
function billingReferencePayload() {
  const apiAccess = DATA_PRICING.apiAccess;
  return {
    plan: 'apiAccess',
    monthly_fee_usd: apiAccess?.monthlyFeeUSD ?? null,
    calls_included_per_month: apiAccess?.apiCallsIncluded ?? null,
    overage_per_call_usd: apiAccess?.overagePerCallUSD ?? null,
  };
}

/**
 * Créditos MediaForge por request (decisión
 * docs/decisions/2026-12-08-pricing-mediaforge.md): 1 crédito = 1 imagen
 * ó 1 segundo de video. Los costos por plan son uniformes hoy (todos = 1);
 * se lee del plan 'starter' como default canónico.
 */
function mediaforgeCreditCost(type: 'image' | 'video', durationSeconds: number): number {
  const plan = MEDIAFORGE_PRICING.plans.starter;
  return type === 'image'
    ? plan.imageCreditCost
    : Math.max(1, durationSeconds) * plan.videoCreditCostPerSecond;
}

function usagePayload(validation: {
  requestsThisMonth?: number;
  monthlyRequestLimit?: number | null;
}) {
  return {
    requests_this_month: validation.requestsThisMonth ?? null,
    monthly_request_limit: validation.monthlyRequestLimit ?? null,
    usage_resets_at: nextMonthStartISO(),
    note: '1 request autenticado = 1 unidad de quota (generate, usage, models).',
  };
}

function handleSidecarError(res: Response, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  logger.error('[MediaForge] Sidecar error', { error: message });

  if (error instanceof z.ZodError) {
    res.status(400).json({ error: 'VALIDATION_ERROR', issues: error.issues });
    return;
  }

  if (
    error instanceof SidecarUnavailableError ||
    error instanceof SidecarTimeoutError ||
    error instanceof CircuitBreakerOpenError
  ) {
    res.status(503).json({
      error: 'MEDIA_ENGINE_UNAVAILABLE',
      message: 'Media generation engine is unavailable. Retry later.',
    });
    return;
  }

  if (error instanceof SidecarDegradedError) {
    res.status(502).json({
      error: 'MEDIA_ENGINE_DEGRADED',
      message,
    });
    return;
  }

  const upstreamStatus = /^Rust sidecar error: (\d{3})$/.exec(message);
  if (upstreamStatus) {
    const status = Number(upstreamStatus[1]);
    res.status(status === 501 ? 501 : status).json({
      error: 'MEDIA_GENERATION_FAILED',
      upstream_status: status,
    });
    return;
  }

  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Media generation failed' });
}

// ─── Catálogo público (sin auth) ─────────────────────────────────────────────

router.get('/', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    name: 'MediaForge API',
    version: 'v1',
    description:
      'Generación de imágenes y video por API key sobre el motor BSRE (Sovereign Render) de ByeBut. Respuesta síncrona con media inline en base64.',
    authentication: 'X-API-Key header (org-scoped bb_* keys, same as /api/v1/public/v1)',
    rate_limiting: 'per-organization (1000/min) + per-key on /generate (30/min)',
    quota: 'monthly_request_limit per API key → 429 QUOTA_EXCEEDED',
    billing_reference: {
      // Valores reales de packages/pricing — no inventados.
      ...billingReferencePayload(),
      mediaforge_pricing: MEDIAFORGE_PRICING,
      credits:
        'Créditos internos de cuota MediaForge, no saldo de proveedor: 1 crédito = 1 imagen ó 1 segundo de video. /generate consume créditos antes de renderizar y devuelve 402 CREDITS_EXHAUSTED al agotar el tope. Son distintos del metering de requests de API.',
      note: 'La cuota efectiva la definen monthly_request_limit / monthly_credit_limit de cada API key. Requests autenticados también se registran en una suscripción API activa y pueden afectar su overage.',
    },
    endpoints: [
      { method: 'GET', path: '/', auth: 'public', description: 'Este catálogo' },
      {
        method: 'POST',
        path: '/generate',
        auth: 'api_key',
        description:
          'Genera imagen o video. Body: {type, prompt, ...}. Devuelve media_data base64.',
      },
      {
        method: 'GET',
        path: '/usage',
        auth: 'api_key',
        description: 'Quota y uso mensual de la API key.',
      },
      {
        method: 'GET',
        path: '/models',
        auth: 'api_key',
        description: 'Providers, tamaños y resoluciones soportados por el engine actual.',
      },
    ],
    limitations: [
      'Sin persistencia en el sidecar: Express guarda el media en R2 (o disco local vía /file/:name) y devuelve storage_url; media_data sigue inline base64.',
      'Video síncrono, duración máx 15s (clamp del engine).',
      'carbon_footprint_g es estimación por CPU, no medición real.',
    ],
  });
});

// ─── Rutas autenticadas ──────────────────────────────────────────────────────

router.use(requireApiKey);

/**
 * POST /api/v1/mediaforge/generate
 * Body: { type: 'image'|'video', prompt, size?, style?, provider?,
 *         duration_seconds?, fps?, resolution?, creative_mode? }
 *
 * Proxya al sidecar real :8083 con el contrato verificado:
 *   image → POST /api/v1/media/generate-image {prompt, provider, size, style}
 *   video → POST /api/v1/media/generate-video {prompt, duration_seconds, fps,
 *           resolution, creative_mode}
 */
router.post('/generate', generateRateLimiter, async (req: Request, res: Response) => {
  try {
    const body = GenerateSchema.parse(req.body);
    const effectivePrompt = body.brief
      ? `${body.prompt} | Contexto: ${compileSmartBriefData(body.brief).effectivePromptContext}`
      : body.prompt;

    // ─── Billing por créditos (MEDIAFORGE_PRICING) ──────────────────────────
    // 1 crédito = 1 imagen ó 1 segundo de video. Se consume ANTES de llamar
    // al sidecar: si la key no tiene saldo → 402 y no se gasta compute.
    const durationSeconds = body.duration_seconds ?? 3;
    const creditsCost = mediaforgeCreditCost(body.type, durationSeconds);
    const creditResult = await consumeMediaforgeCredits(req.apiKey as string, creditsCost);
    if (!creditResult.ok) {
      res.status(402).json({
        error: 'CREDITS_EXHAUSTED',
        message:
          'Sin créditos MediaForge disponibles este ciclo. Upgrade de plan o esperá el reset mensual.',
        credits_cost: creditsCost,
        credits_used_this_month: creditResult.creditsUsed ?? null,
        monthly_credit_limit: creditResult.creditLimit ?? null,
        usage_resets_at: creditResult.usageResetsAt ?? null,
        pricing: MEDIAFORGE_PRICING.plans,
      });
      return;
    }

    let upstream: Record<string, unknown>;
    let endpoint: string;
    let timeoutMs: number;

    if (body.type === 'image') {
      endpoint = '/api/v1/media/generate-image';
      timeoutMs = 60_000;
      upstream = {
        prompt: effectivePrompt,
        provider: body.provider ?? 'sovereign',
        size: body.size ?? '512x512',
        ...(body.style ? { style: body.style } : {}),
      };
    } else {
      endpoint = '/api/v1/media/generate-video';
      timeoutMs = 120_000;
      upstream = {
        prompt: effectivePrompt,
        duration_seconds: durationSeconds,
        fps: body.fps ?? 15,
        resolution: body.resolution ?? '720p',
        ...(body.creative_mode !== undefined ? { creative_mode: body.creative_mode } : {}),
      };
    }

    const data: any = await rustBridge.proxyRequest('POST', endpoint, upstream, timeoutMs);

    // Contrato real del sidecar (rust-media-sidecar/src/main.rs):
    // image → { id, prompt, status, image_url:null, image_base64:"data:image/png;base64,...",
    //           execution_time_ms, created_at, carbon_footprint_g?, carbon_source? }
    // video → { id, prompt, status, video_url:null, video_base64:"data:video/mp4;base64,...", ... }
    const rawMedia = body.type === 'image' ? data?.image_base64 : data?.video_base64;
    const parsed = parseMediaDataUri(rawMedia);

    if (!parsed) {
      // El sidecar respondió pero sin bytes: honesto, no inventamos storage_url.
      res.status(502).json({
        error: 'MEDIA_GENERATION_EMPTY',
        message: 'Sidecar respondió sin media_data. Reintentá o cambiá el prompt.',
        upstream_status: data?.status ?? null,
      });
      return;
    }

    // ─── Persistencia (R2 → disco local → inline) ──────────────────────────
    // El sidecar devuelve bytes efímeros en base64; acá los persistimos para
    // devolver storage_url durable (decisión pricing 2026-12-08, paso 4).
    const mediaBuffer = Buffer.from(parsed.data, 'base64');
    const ext = (parsed.format || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    const fileName = `${randomUUID()}.${ext}`;
    let storageUrl: string | null = null;
    let storageKind: 'r2' | 'local' | 'inline_base64' = 'inline_base64';

    if (mediaBuffer.length > 0 && r2Config.isConfigured) {
      try {
        const key = `mediaforge/${fileName}`;
        await uploadFile(key, mediaBuffer, parsed.mime);
        storageUrl = r2PublicUrl(key);
        storageKind = 'r2';
      } catch (r2Error) {
        logger.warn('[MediaForge] R2 upload falló, fallback a disco local', {
          error: r2Error,
        });
      }
    }

    if (!storageUrl && mediaBuffer.length > 0) {
      try {
        await mkdir(GENERATED_MEDIAFORGE_DIR, { recursive: true });
        await writeFile(path.join(GENERATED_MEDIAFORGE_DIR, fileName), mediaBuffer);
        storageUrl = `/api/v1/mediaforge/file/${fileName}`;
        storageKind = 'local';
      } catch (fsError) {
        logger.warn('[MediaForge] escritura local falló, queda inline_base64', {
          error: fsError,
        });
      }
    }

    res.json({
      success: true,
      generation: {
        credits_cost: creditsCost,
        credits_used_this_month: creditResult.creditsUsed ?? null,
        monthly_credit_limit: creditResult.creditLimit ?? null,
        id: data?.id ?? null,
        type: body.type,
        status: data?.status ?? 'completed',
        prompt: data?.prompt ?? body.prompt,
        created_at: data?.created_at ?? null,
        execution_time_ms: data?.execution_time_ms ?? null,
        // media_data: data URI base64 completa (image_base64/video_base64 del sidecar).
        media_data: `data:${parsed.mime};base64,${parsed.data}`,
        mime_type: parsed.mime,
        media_format: parsed.format,
        // Persistencia server-side: storage_url durable cuando R2/disco funcionan;
        // si ambas fallan queda null y el consumidor usa media_data inline.
        storage: storageKind,
        storage_url: storageUrl,
        file_size_bytes: mediaBuffer.length,
        carbon_footprint_g: data?.carbon_footprint_g ?? null,
        carbon_source: data?.carbon_source ?? null,
      },
      usage: usagePayload((req as any).apiKeyValidation ?? {}),
    });
  } catch (error) {
    handleSidecarError(res, error);
  }
});

/**
 * GET /api/v1/mediaforge/usage
 * Quota mensual de la API key (requestsThisMonth / monthlyRequestLimit).
 */
router.get('/usage', async (req: Request, res: Response) => {
  // requireApiKey ya consumió la unidad de este request y dejó la validación;
  // para reportar el estado POST-consumo revalidamos el contador real desde DB.
  try {
    const apiKeyId = req.apiKeyId;
    let row: any = null;
    if (apiKeyId) {
      const { data } = await supabaseAdmin
        .from('api_keys')
        .select(
          'requests_this_month, monthly_request_limit, usage_reset_at, request_count, monthly_credit_limit, credits_used_this_month'
        )
        .eq('id', apiKeyId)
        .maybeSingle();
      row = data;
    }
    res.json({
      success: true,
      api_key_id: apiKeyId ?? null,
      organization_id: req.organizationId ?? null,
      usage: {
        requests_this_month: row?.requests_this_month ?? null,
        monthly_request_limit: row?.monthly_request_limit ?? null,
        total_requests_lifetime: row?.request_count ?? null,
        usage_resets_at: row?.usage_reset_at ?? nextMonthStartISO(),
        cycle_anchor: 'utc_month_start',
      },
      credits: {
        credits_used_this_month: row?.credits_used_this_month ?? null,
        monthly_credit_limit: row?.monthly_credit_limit ?? null,
        credit_unit: MEDIAFORGE_PRICING.creditUnit,
        cost: '1 crédito = 1 imagen ó 1 segundo de video',
        usage_resets_at: row?.usage_reset_at ?? nextMonthStartISO(),
      },
      billing_reference: billingReferencePayload(),
    });
  } catch (error) {
    logger.error('[MediaForge] usage error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to read usage' });
  }
});

/**
 * GET /api/v1/mediaforge/models
 * Catálogo estático y honesto de lo que el engine actual soporta.
 * (El sidecar no expone /models; esta lista deriva del contrato real.)
 */
router.get('/models', (_req: Request, res: Response) => {
  res.json({
    success: true,
    engine: 'rust-media-sidecar BSRE (Sovereign Render) — procedural, síncrono',
    note: 'provider se reenvía al sidecar pero el handler actual no lo usa para bifurcar motores: todo render pasa por bsre_generate_image/video.',
    image: {
      endpoint: 'POST /api/v1/mediaforge/generate {type:"image"}',
      sizes: ['256x256', '512x512', '1024x1024', 'square', 'hd'],
      providers_accepted: ['sovereign', 'local', 'mock', '(cualquier string — pass-through)'],
      default_size: '512x512',
      default_provider: 'sovereign',
      typical_latency_ms:
        '~7000 (remoto/pollinations en algunos providers; BSRE local es inmediato)',
    },
    video: {
      endpoint: 'POST /api/v1/mediaforge/generate {type:"video"}',
      duration_seconds: '1-15 (default 3, clamp del engine)',
      fps: 'default 15',
      resolutions: ['720p', '1080p', '4k', 'draft'],
      default_resolution: '720p',
      output: 'video/mp4 base64 inline',
    },
    response_media:
      'media_data inline base64 + storage_url persistente (R2 o disco local via /file/:name)',
  });
});

/**
 * GET /api/v1/mediaforge/file/:name
 * Sirve media generado guardado en disco local (fallback cuando R2 no está).
 * Solo nombres generados por /generate (uuid.ext) — sin path traversal.
 * Requiere API key: está debajo de router.use(requireApiKey).
 */
router.get('/file/:name', async (req: Request, res: Response) => {
  const name = String(req.params.name || '');
  if (!MEDIAFORGE_FILE_RE.test(name)) {
    return res.status(400).json({ error: 'Invalid file name' });
  }
  const filePath = path.join(GENERATED_MEDIAFORGE_DIR, name);
  if (!existsSync(filePath)) {
    return res.status(404).json({ error: 'Media not found' });
  }
  const ext = name.split('.').pop()?.toLowerCase() || 'bin';
  const mimeByExt: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    mp4: 'video/mp4',
    webm: 'video/webm',
    bin: 'application/octet-stream',
  };
  res.setHeader('Content-Type', mimeByExt[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  createReadStream(filePath).pipe(res);
  return;
});

export default router;

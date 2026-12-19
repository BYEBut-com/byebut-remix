/**
 * ByeBut Bench API — benchmarking de endpoints de IA por API key.
 *
 * Capa de producto sobre server/services/benchRunner.ts: el cliente
 * mide SU endpoint OpenAI-compatible contra una suite fija y versionada
 * y recibe un scorecard verificable (score 0-100 con rubric publicado).
 *
 * Naming público: "ByeBut Bench". Nunca exponer "predictor",
 * "sidecar" ni "swarm" al cliente (ver docs/BENCH_PRODUCT_SPEC.md).
 *
 * Autenticación: API key de organización (tabla api_keys, SHA-256, quota
 * mensual atómica vía RPC consume_api_key_request). Header aceptado, en
 * orden: X-Bench-Key → X-API-Key → Authorization: Bearer.
 *
 * Seguridad: la api_key DEL TARGET (la del endpoint que el cliente quiere
 * medir) viaja solo en el header Authorization del request saliente —
 * NUNCA se persiste en el run ni se loguea. SSRF guard en assertPublicTargetUrl
 * (https obligatorio, sin credenciales en URL, DNS → solo IPs públicas).
 *
 * Endpoints (montados en /api/v1/bench por routes/loader.ts):
 *   GET  /          - catálogo público (sin auth)
 *   GET  /suites    - suites publicadas (prompts completos, transparencia)
 *   GET  /openapi.json - spec OpenAPI 3.0.3 mínima
 *   POST /run       - dispara un run async (202 + poll en /runs/:id)
 *   GET  /runs/:id  - estado/resultados de un run (org-scoped)
 *   GET  /runs      - lista de runs de la org
 *   GET  /usage     - quota/usage de la API key
 */

import { Router, Request, Response, NextFunction } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { validateApiKey } from '../services/apiKeys.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { trackAPIUsage } from '../services/dataAnalyticsService.js';
import { organizationRateLimiter } from '../middleware/rateLimiter.js';
import { DATA_PRICING } from '../config/pricing.js';
import logger from '../services/logger.js';
import {
  BENCH_SUITES,
  BENCH_PROBE_SUITE,
  BENCH_QUALITY_VERSIONS,
  BenchRunRequestSchema,
  assertPublicTargetUrl,
  runBenchSuite,
  runProbeSuite,
  writeBenchRun,
  getBenchRun,
  listBenchRuns,
  computeBenchParamsHash,
  computeBenchReportHash,
  benchCertificateSecret,
  listRunsByMonitor,
  HttpEndpointTargetSchema,
  BenchTargetError,
} from '../services/benchRunner.js';
import type { BenchRunRecord } from '../services/benchRunner.js';
import { commitToBeacon, revealCommitment } from '../services/entropyBeacon.js';
import {
  writeMonitor,
  getMonitor,
  deleteMonitor,
  listMonitors,
  countOrgMonitors,
  startBenchMonitorScheduler,
  MIN_INTERVAL_MINUTES,
  MAX_MONITORS_PER_ORG,
} from '../services/benchMonitors.js';

const router = Router();

// Rate limit por organización (ventana por minuto) — mismo limiter que
// Tasación/Public API. El límite fino por credencial lo aplica runRateLimiter.
router.use(organizationRateLimiter);

// ─── Billing bridge (mismo patrón que tasacion.ts) ───────────────────────────
// Cada request autenticado cuenta como api_calls_used en la suscripción
// data_analytics activa de la org (service_type 'api' — SKU DATA_PRICING.apiAccess).
const apiSubCache = new Map<string, { subscriptionId: string | null; expiresAt: number }>();
const API_SUB_CACHE_TTL_MS = 60_000;

async function trackBenchUsage(orgId: string, endpoint: string): Promise<void> {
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
    logger.warn('[Bench] Failed to track API usage for billing', {
      orgId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ─── API Key middleware ──────────────────────────────────────────────────────

async function requireApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  const apiKey =
    (req.headers['x-bench-key'] as string | undefined) ||
    (req.headers['x-api-key'] as string | undefined) ||
    (req.headers['authorization'] as string | undefined)?.replace(/^Bearer\s+/i, '');

  if (!apiKey) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'API key is required. Use X-Bench-Key, X-API-Key or Authorization: Bearer.',
    });
    return;
  }

  const validation = await validateApiKey(apiKey);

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

  req.apiKey = apiKey;
  req.apiKeyId = validation.apiKeyId;
  req.organizationId = validation.organizationId;
  req.organization = validation.organization;
  (req as any).apiKeyValidation = validation;

  if (validation.organizationId) {
    void trackBenchUsage(validation.organizationId, req.path);
  }

  next();
}

/**
 * Rate limit en /run: 6 runs por hora por API key. Un run ejecuta hasta 8
 * requests salientes contra el target del cliente — el límite protege
 * tanto nuestra cuota como la del target.
 */
const runRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as Request).apiKeyId || ipKeyGenerator(req as any),
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many bench runs for this API key. Limit: 6 runs per hour.',
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many bench runs for this API key. Limit: 6 runs per hour.',
      retryAfter: 3600,
    });
  },
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function nextMonthStartISO(date = new Date()): string {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString();
}

function billingReferencePayload() {
  const apiAccess = DATA_PRICING.apiAccess;
  return {
    plan: 'apiAccess',
    monthly_fee_usd: apiAccess?.monthlyFeeUSD ?? null,
    calls_included_per_month: apiAccess?.apiCallsIncluded ?? null,
    overage_per_call_usd: apiAccess?.overagePerCallUSD ?? null,
  };
}

function usagePayload(validation: {
  requestsThisMonth?: number;
  monthlyRequestLimit?: number | null;
}) {
  return {
    requests_this_month: validation.requestsThisMonth ?? null,
    monthly_request_limit: validation.monthlyRequestLimit ?? null,
    usage_resets_at: nextMonthStartISO(),
    note: '1 request autenticado = 1 unidad de quota mensual de la API key.',
  };
}

/** Descriptor público del target — NUNCA incluye api_key. */
function targetDescriptor(target: {
  type: string;
  base_url: string;
  model?: string;
  path?: string;
  expected_status?: number;
  label?: string;
}) {
  return {
    type: target.type,
    base_url: target.base_url,
    ...(target.model ? { model: target.model } : {}),
    ...(target.path ? { path: target.path } : {}),
    ...(target.expected_status ? { expected_status: target.expected_status } : {}),
    ...(target.label ? { label: target.label } : {}),
  };
}

// ─── Catálogo público (sin auth) ─────────────────────────────────────────────

router.get('/', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    name: 'ByeBut Bench API',
    version: 'v1',
    description:
      'Benchmarking de endpoints de IA: medí tu endpoint OpenAI-compatible contra una suite fija y versionada y recibí un scorecard verificable (score 0-100 con rubric publicado).',
    authentication:
      'X-Bench-Key header (org-scoped bb_* keys; también acepta X-API-Key o Authorization: Bearer)',
    rate_limiting: 'per-organization + per-key 6 runs/hora en POST /run',
    quota: 'monthly_request_limit per API key → 429 QUOTA_EXCEEDED',
    billing_reference: {
      ...billingReferencePayload(),
      note: 'La quota efectiva la define monthly_request_limit de cada API key.',
    },
    endpoints: [
      { method: 'GET', path: '/', auth: 'public', description: 'Este catálogo' },
      {
        method: 'GET',
        path: '/verify/:run_id',
        auth: 'public',
        description:
          'Verificación pública de un run certificado (commit-reveal): devuelve el run completo + receta para recomputar report_hash y commitment. Solo runs de /certified.',
      },
      {
        method: 'GET',
        path: '/suites',
        auth: 'public',
        description: 'Suites publicadas con prompts completos (transparencia metodológica).',
      },
      {
        method: 'GET',
        path: '/openapi.json',
        auth: 'public',
        description: 'Spec OpenAPI 3.0.3 de la superficie pública.',
      },
      {
        method: 'POST',
        path: '/run',
        auth: 'api_key',
        description:
          'Lanza un run async. Target openai_compatible: {type,base_url,model,api_key?,label?} + suite "smoke"|"standard"|"quality" (+suite_version gt_v1|gt_v2). Target http_endpoint: {type,base_url,path?,expected_status?,label?} + suite "probe". Devuelve 202 + run_id; el resultado se pollea en GET /runs/:id.',
      },
      {
        method: 'GET',
        path: '/runs/:id',
        auth: 'api_key',
        description: 'Estado y resultados de un run (solo runs de tu organización).',
      },
      {
        method: 'GET',
        path: '/runs',
        auth: 'api_key',
        description: 'Lista de runs recientes de tu organización (?limit=, máx 50).',
      },
      {
        method: 'GET',
        path: '/usage',
        auth: 'api_key',
        description: 'Quota y uso mensual de la API key.',
      },
      {
        method: 'POST',
        path: '/certified',
        auth: 'api_key',
        description:
          'Igual que /run pero con informe certificado: los parámetros se comprometen al beacon de entropía antes de ejecutar y el reporte publica un hash verificable (commit-reveal).',
      },
      {
        method: 'POST',
        path: '/certified/:id/reveal',
        auth: 'api_key',
        description:
          'Reveal del certificado: re-computa el commitment contra el beacon y devuelve verified + evidencia.',
      },
      {
        method: 'POST',
        path: '/monitors',
        auth: 'api_key',
        description:
          'Crea un monitor de uptime: re-probea un http_endpoint cada interval_minutes (mín 15, default 60) con la suite probe. alert_webhook_url opcional recibe un POST en cada transición up↔down.',
      },
      {
        method: 'GET',
        path: '/monitors',
        auth: 'api_key',
        description: 'Lista los monitores de uptime de tu organización.',
      },
      {
        method: 'DELETE',
        path: '/monitors/:id',
        auth: 'api_key',
        description: 'Elimina un monitor (org-scoped).',
      },
      {
        method: 'GET',
        path: '/monitors/:id/uptime',
        auth: 'api_key',
        description:
          'Historial de checks del monitor: success_rate, score_median, checks recientes.',
      },
      {
        method: 'GET',
        path: '/verify/:run_id/document',
        auth: 'public',
        description:
          'Certificado HTML imprimible (guardar como PDF) del run certificado — mismo contenido que /verify/:run_id.',
      },
    ],
    honesty: [
      'Las suites "smoke"/"standard" (latency_v1) miden latencia, disponibilidad y throughput de TU endpoint — no miden calidad de las respuestas.',
      'La suite "quality" (gt_v1/gt_v2) mide instruction-following con checks deterministas de ground-truth (exact, contains, JSON válido, regex, máx palabras) — nada de LLM-as-judge. gt_v2 es el corpus rotado anti-Goodhart.',
      'La suite "probe" (http_probe_v1) mide disponibilidad y latencia HTTP de cualquier URL pública — no ejecuta lógica, solo GETs secuenciales.',
      'La api_key que proves para el target viaja solo en el request saliente: nunca se persiste ni se loguea.',
      'Targets deben ser URLs públicas https (guard anti-SSRF); http/privadas solo en entorno de desarrollo.',
      'Los prompts y checks de cada suite son públicos en GET /suites — la metodología es transparente y reproducible.',
    ],
  });
});

// ─── Suites publicadas ───────────────────────────────────────────────────────

router.get('/suites', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    suites: { ...BENCH_SUITES, probe: BENCH_PROBE_SUITE },
    quality_versions: BENCH_QUALITY_VERSIONS,
    note: 'Suites fijas por versión — cualquier resultado es comparable contra otros runs de la misma versión. "probe" no tiene prompts: ejecuta GETs HTTP secuenciales. La suite "quality" rota corpus entre gt_v1 y gt_v2 (anti-Goodhart): seleccionar con suite_version en POST /run|/certified.',
  });
});

// ─── OpenAPI mínima ──────────────────────────────────────────────────────────

router.get('/openapi.json', (_req: Request, res: Response): void => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'ByeBut Bench API',
      version: 'v1',
      description:
        'Benchmarking de endpoints de IA OpenAI-compatible con scorecard verificable. ' +
        'Auth por API key bb_* org-scoped (X-Bench-Key, X-API-Key o Authorization: Bearer).',
    },
    servers: [{ url: '/api/v1/bench' }],
    paths: {
      '/': { get: { summary: 'Catálogo público', security: [] } },
      '/verify/{run_id}': {
        get: {
          summary: 'Verificación pública de run certificado (sin auth)',
          parameters: [{ name: 'run_id', in: 'path', required: true, schema: { type: 'string' } }],
          security: [],
          responses: {
            '200': { description: 'Run certificado completo + receta de verificación' },
            '404': { description: 'No es un run certificado' },
          },
        },
      },
      '/suites': { get: { summary: 'Suites publicadas', security: [] } },
      '/run': {
        post: {
          summary: 'Lanza un run de benchmark (async, 202)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['target'],
                  properties: {
                    target: {
                      description:
                        'Unión por type: openai_compatible {type,base_url,model,api_key?,label?} o http_endpoint {type,base_url,path?,expected_status?,label?}',
                      oneOf: [
                        {
                          type: 'object',
                          required: ['type', 'base_url', 'model'],
                          properties: {
                            type: { type: 'string', enum: ['openai_compatible'] },
                            base_url: {
                              type: 'string',
                              format: 'uri',
                              description: 'URL https pública del endpoint',
                            },
                            model: { type: 'string' },
                            api_key: {
                              type: 'string',
                              description: 'Solo viaja al target — nunca se persiste',
                            },
                            label: { type: 'string' },
                          },
                        },
                        {
                          type: 'object',
                          required: ['type', 'base_url'],
                          properties: {
                            type: { type: 'string', enum: ['http_endpoint'] },
                            base_url: {
                              type: 'string',
                              format: 'uri',
                              description: 'URL https pública a probar',
                            },
                            path: { type: 'string', description: 'Path a GETear (default /)' },
                            expected_status: {
                              type: 'integer',
                              minimum: 100,
                              maximum: 599,
                              default: 200,
                            },
                            label: { type: 'string' },
                          },
                        },
                      ],
                    },
                    suite: {
                      type: 'string',
                      enum: ['smoke', 'standard', 'quality', 'probe'],
                      default: 'standard',
                      description:
                        'probe requiere target http_endpoint; el resto requiere openai_compatible',
                    },
                    suite_version: {
                      type: 'string',
                      enum: ['gt_v1', 'gt_v2'],
                      description:
                        'Solo suite "quality": corpus rotado anti-Goodhart (gt_v1 default).',
                    },
                  },
                },
              },
            },
          },
          responses: {
            '202': { description: 'Run aceptado — pollear GET /runs/{run_id}' },
            '400': { description: 'VALIDATION_ERROR o invalid_target/ssrf_blocked' },
            '401': { description: 'UNAUTHORIZED / INVALID_API_KEY' },
            '429': { description: 'QUOTA_EXCEEDED o TOO_MANY_REQUESTS' },
          },
        },
      },
      '/certified': {
        post: {
          summary: 'Run certificado (commit-reveal al beacon de entropía)',
          description:
            'Mismo body que /run. Devuelve 202 + certificate{commitment_id, committed_at, beacon_pulse_id, reveal}. Al completar, GET /runs/{id} incluye certificate.report_hash.',
          responses: {
            '202': { description: 'Run certificado aceptado' },
            '503': { description: 'BEACON_UNAVAILABLE — el beacon de entropía no respondió' },
          },
        },
      },
      '/certified/{run_id}/reveal': {
        post: {
          summary: 'Reveal del certificado commit-reveal',
          parameters: [{ name: 'run_id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'verified + evidencia del beacon' } },
        },
      },
      '/runs/{run_id}': {
        get: {
          summary: 'Estado y resultados de un run',
          parameters: [{ name: 'run_id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Run' }, '404': { description: 'No encontrado' } },
        },
      },
      '/runs': { get: { summary: 'Runs recientes de la org (?limit=)' } },
      '/usage': { get: { summary: 'Quota y uso mensual de la API key' } },
    },
    components: {
      securitySchemes: {
        benchKey: { type: 'apiKey', in: 'header', name: 'X-Bench-Key' },
        apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
        bearer: { type: 'http', scheme: 'bearer' },
      },
    },
  });
});

// ─── POST /run ───────────────────────────────────────────────────────────────

router.post(
  '/run',
  requireApiKey,
  runRateLimiter,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = BenchRunRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      return;
    }
    const { target, suite, suite_version } = parsed.data;
    const isProbe = target.type === 'http_endpoint';

    try {
      await assertPublicTargetUrl(target.base_url);
    } catch (e) {
      if (e instanceof BenchTargetError) {
        res.status(400).json({ error: e.code, reason: e.message });
        return;
      }
      logger.error('[Bench] SSRF guard error', {
        error: e instanceof Error ? e.message : String(e),
      });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'No se pudo validar el target' });
      return;
    }

    const run_id = randomUUID();
    const organizationId = req.organizationId as string;
    const now = new Date().toISOString();

    const initial: BenchRunRecord = {
      run_id,
      organization_id: organizationId,
      status: 'running',
      suite,
      target: targetDescriptor(target),
      created_at: now,
    };
    try {
      await writeBenchRun(initial);
    } catch (e) {
      logger.error('[Bench] Failed to persist initial run', {
        run_id,
        error: e instanceof Error ? e.message : String(e),
      });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'No se pudo registrar el run' });
      return;
    }

    // Ejecución async: el run puede tardar hasta ~6min (8 items × 45s).
    void (async () => {
      try {
        const result = isProbe
          ? await runProbeSuite({ target: target as any, run_id })
          : await runBenchSuite({
              target: target as any,
              suite: suite as 'smoke' | 'standard' | 'quality',
              suite_version,
              run_id,
            });
        await writeBenchRun({
          ...result,
          organization_id: organizationId,
          status: 'completed',
          created_at: now,
        });
      } catch (e) {
        logger.error('[Bench] Run failed', {
          run_id,
          error: e instanceof Error ? e.message : String(e),
        });
        try {
          await writeBenchRun({
            run_id,
            organization_id: organizationId,
            status: 'failed',
            suite,
            target: targetDescriptor(target),
            error: e instanceof Error ? e.message : String(e),
            created_at: now,
          });
        } catch (writeErr) {
          logger.error('[Bench] Failed to persist failed run', {
            run_id,
            error: writeErr instanceof Error ? writeErr.message : String(writeErr),
          });
        }
      }
    })();

    res.status(202).json({
      run_id,
      status: 'queued',
      poll: `/api/v1/bench/runs/${run_id}`,
    });
  }
);

// ─── POST /certified ─────────────────────────────────────────────────────────
// Igual que /run pero con certificado commit-reveal: los parámetros se
// comprometen al beacon de entropía ANTES de ejecutar el run y al
// completar se publica report_hash. Esquema 'commit-reveal-v1'.

router.post(
  '/certified',
  requireApiKey,
  runRateLimiter,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = BenchRunRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      return;
    }
    const { target, suite, suite_version } = parsed.data;
    const isProbe = target.type === 'http_endpoint';

    try {
      await assertPublicTargetUrl(target.base_url);
    } catch (e) {
      if (e instanceof BenchTargetError) {
        res.status(400).json({ error: e.code, reason: e.message });
        return;
      }
      logger.error('[Bench] SSRF guard error', {
        error: e instanceof Error ? e.message : String(e),
      });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'No se pudo validar el target' });
      return;
    }

    const run_id = randomUUID();
    const organizationId = req.organizationId as string;
    const now = new Date().toISOString();
    const targetDesc = targetDescriptor(target);
    const paramsHash = computeBenchParamsHash(targetDesc, suite, suite_version);

    // Commit ANTES de ejecutar: si el beacon no responde, no hay run
    // certificado — es la propiedad que el certificado promete.
    let commit: Awaited<ReturnType<typeof commitToBeacon>>;
    try {
      commit = await commitToBeacon(
        `bench-cert:${run_id}`,
        benchCertificateSecret(run_id, paramsHash)
      );
    } catch (e) {
      logger.error('[Bench] Beacon commit failed for certified run', {
        run_id,
        error: e instanceof Error ? e.message : String(e),
      });
      res.status(503).json({
        error: 'BEACON_UNAVAILABLE',
        message:
          'El beacon de entropía no respondió — no se puede emitir certificado ahora. Reintentá en unos minutos.',
      });
      return;
    }

    const certificate: BenchRunRecord['certificate'] = {
      scheme: 'commit-reveal-v1',
      commitment_id: commit.commitment_id,
      commitment: commit.commitment,
      beacon_source: commit.beacon.source,
      beacon_pulse_id: commit.beacon.pulse_id,
      beacon_time: commit.beacon.time,
      beacon_output: commit.beacon.output_value,
      committed_at: commit.ts,
      params_hash: paramsHash,
      report_hash: null,
      reveal_endpoint: `/api/v1/bench/certified/${run_id}/reveal`,
    };

    const initial: BenchRunRecord = {
      run_id,
      organization_id: organizationId,
      status: 'running',
      suite,
      target: targetDesc,
      certificate,
      created_at: now,
    };
    try {
      await writeBenchRun(initial);
    } catch (e) {
      logger.error('[Bench] Failed to persist initial certified run', {
        run_id,
        error: e instanceof Error ? e.message : String(e),
      });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'No se pudo registrar el run' });
      return;
    }

    void (async () => {
      try {
        const result = isProbe
          ? await runProbeSuite({ target: target as any, run_id })
          : await runBenchSuite({
              target: target as any,
              suite: suite as 'smoke' | 'standard' | 'quality',
              suite_version,
              run_id,
            });
        const reportHash = computeBenchReportHash({
          score: result.score,
          score_breakdown: result.score_breakdown,
          aggregates: result.aggregates,
          items: result.items,
        });
        await writeBenchRun({
          ...result,
          organization_id: organizationId,
          status: 'completed',
          created_at: now,
          certificate: { ...certificate, report_hash: reportHash },
        });
      } catch (e) {
        logger.error('[Bench] Certified run failed', {
          run_id,
          error: e instanceof Error ? e.message : String(e),
        });
        try {
          await writeBenchRun({
            run_id,
            organization_id: organizationId,
            status: 'failed',
            suite,
            target: targetDesc,
            error: e instanceof Error ? e.message : String(e),
            certificate,
            created_at: now,
          });
        } catch (writeErr) {
          logger.error('[Bench] Failed to persist failed certified run', {
            run_id,
            error: writeErr instanceof Error ? writeErr.message : String(writeErr),
          });
        }
      }
    })();

    res.status(202).json({
      run_id,
      status: 'queued',
      poll: `/api/v1/bench/runs/${run_id}`,
      certificate: {
        scheme: certificate.scheme,
        commitment_id: certificate.commitment_id,
        committed_at: certificate.committed_at,
        beacon_pulse_id: certificate.beacon_pulse_id ?? null,
        reveal: certificate.reveal_endpoint,
      },
    });
  }
);

// ─── POST /certified/:id/reveal ──────────────────────────────────────────────

router.post('/certified/:id/reveal', requireApiKey, (req: Request, res: Response): void => {
  void (async () => {
    const run = await getBenchRun(String(req.params.id));
    if (!run || run.organization_id !== req.organizationId || !run.certificate) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Run certificado no encontrado' });
      return;
    }
    const secret = benchCertificateSecret(run.run_id, run.certificate.params_hash);
    const result = revealCommitment(run.certificate.commitment_id, secret);
    res.json({
      success: true,
      verified: result.verified,
      certificate: run.certificate,
      beacon: result.commitment
        ? {
            source: result.commitment.beacon_source,
            pulse_id: result.commitment.beacon_pulse_id,
            beacon_time: result.commitment.beacon_time,
            ts: result.commitment.ts,
            // revealCommitment persiste un registro revealed:true aparte;
            // el commitment devuelto es el original — el flag útil acá es
            // si la verificación pasó.
            revealed: result.verified,
          }
        : null,
      note: result.verified
        ? 'Commitment verificado contra el beacon: los parámetros estaban fijados antes del run. report_hash = sha256 del reporte publicado (score + breakdown + agregados + items).'
        : 'El secret no re-produce el commitment — certificado inválido.',
    });
  })().catch((e) => {
    logger.error('[Bench] Certified reveal failed', {
      error: e instanceof Error ? e.message : String(e),
    });
    res
      .status(500)
      .json({ error: 'INTERNAL_ERROR', message: 'No se pudo verificar el certificado' });
  });
});

// ─── GET /verify/:run_id — verificación pública (sin auth) ──────────────────
// Solo runs CERTIFICADOS (/certified) son verificables públicamente: el
// org que emite un certificado opta por publicar el resultado completo.
// Los runs /run normales siguen siendo privados de la org.
//
// El payload incluye TODO lo necesario para verificación independiente:
//   - report_hash = sha256(JSON canónico de {score, score_breakdown,
//     aggregates, items}) — recomputar con benchCanonicalJson.
//   - commitment = sha256(`${run_id}:${params_hash}` | beacon_output |
//     `bench-cert:${run_id}`) — recomputar con beacon_output publicado.

router.get('/verify/:run_id', async (req: Request, res: Response): Promise<void> => {
  const run = await getBenchRun(String(req.params.run_id));
  if (!run || !run.certificate) {
    res.status(404).json({
      error: 'NOT_FOUND',
      message:
        'Run certificado no encontrado (solo los runs de POST /certified son verificables públicamente).',
    });
    return;
  }
  const { organization_id: _org, ...publicRun } = run;
  res.json({
    success: true,
    verification: {
      scheme: 'commit-reveal-v1',
      steps: [
        'report_hash = sha256hex(JSON canónico {score, score_breakdown, aggregates, items} con claves ordenadas recursivamente, undefined omitidos)',
        'commitment = sha256hex(`${run_id}:${params_hash}` + "|" + beacon_output + "|" + `bench-cert:${run_id}`)',
        'beacon_output es el output público del pulso NIST/beacon usado en committed_at — verificable contra el beacon mismo',
      ],
      note: 'La api_key del target nunca se persiste: este documento es seguro de compartir.',
    },
    run: publicRun,
  });
});

// ─── GET /verify/:run_id/document — certificado HTML imprimible (público) ────
// Documento autocontenido (CSS inline, sin JS externo) listo para
// "Guardar como PDF" desde el browser. Mismos datos que /verify/:run_id.
// Todo dato del run se escapa — target.label y model son input del cliente.

function escapeHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

router.get('/verify/:run_id/document', async (req: Request, res: Response): Promise<void> => {
  const run = await getBenchRun(String(req.params.run_id));
  if (!run || !run.certificate) {
    res.status(404).type('html').send('<h1>Certificado no encontrado</h1>');
    return;
  }
  const cert = run.certificate;
  const agg = run.aggregates;
  const lat = agg?.latency_ms;
  const targetDesc = run.target
    ? [run.target.type, run.target.base_url, run.target.model, run.target.path]
        .filter(Boolean)
        .join(' · ')
    : '';
  const breakdownRows = Object.entries(run.score_breakdown ?? {})
    .map(
      ([k, v]) =>
        `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v?.weight)}</td><td>${escapeHtml(v?.score)}</td><td>${escapeHtml(v?.detail)}</td></tr>`
    )
    .join('');
  const itemsRows = (run.items ?? [])
    .map(
      (it) =>
        `<tr><td>${escapeHtml(it.id)}</td><td>${escapeHtml(it.category)}</td><td>${it.latency_ms ?? ''}</td><td>${it.http_status ?? ''}</td><td>${it.ok ? 'ok' : 'fail'}</td><td>${escapeHtml(it.error ?? '')}</td></tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>ByeBut Bench — Certificado ${escapeHtml(run.run_id)}</title>
<style>
  body{font-family:ui-monospace,Menlo,Consolas,monospace;max-width:820px;margin:40px auto;padding:0 24px;color:#111;line-height:1.5}
  h1{font-size:22px;border-bottom:3px solid #7c3aed;padding-bottom:8px}
  h2{font-size:15px;margin-top:28px;color:#4c1d95}
  table{border-collapse:collapse;width:100%;font-size:12px;margin-top:8px}
  th,td{border:1px solid #ccc;padding:5px 8px;text-align:left;vertical-align:top}
  th{background:#f3f0ff}
  .score{font-size:52px;font-weight:800;color:#6d28d9}
  .muted{color:#666;font-size:12px}
  .hash{word-break:break-all;font-size:11px;background:#f6f6f6;padding:6px 8px;border:1px solid #e5e5e5}
  .badge{display:inline-block;background:#ede9fe;color:#5b21b6;padding:2px 10px;border-radius:10px;font-size:12px;font-weight:700}
  @media print{body{margin:10px}}
</style></head><body>
<h1>ByeBut Bench — Informe certificado</h1>
<p class="muted">Run <strong>${escapeHtml(run.run_id)}</strong> · suite <strong>${escapeHtml(run.suite)}</strong> (${escapeHtml(run.suite_version)}) · estado <span class="badge">${escapeHtml(run.status)}</span> · emitido ${escapeHtml(run.created_at)}</p>
<p><strong>Target:</strong> ${escapeHtml(targetDesc)}</p>
<p class="score">${run.score ?? '—'}<span style="font-size:16px;color:#666">/100</span></p>
<table><tr><th>Componente</th><th>Peso</th><th>Score</th><th>Detalle</th></tr>${breakdownRows}</table>
<h2>Compromiso (commit-reveal-v1)</h2>
<p class="muted">Los parámetros se comprometieron al beacon de entropía <strong>${escapeHtml(cert.beacon_source)}</strong> antes de ejecutar el run (${escapeHtml(cert.committed_at)}).</p>
<p class="hash"><strong>commitment_id:</strong> ${escapeHtml(cert.commitment_id)}<br>
<strong>commitment:</strong> ${escapeHtml(cert.commitment)}<br>
<strong>params_hash:</strong> ${escapeHtml(cert.params_hash)}<br>
<strong>report_hash:</strong> ${escapeHtml(cert.report_hash ?? 'pendiente')}<br>
<strong>beacon_output:</strong> ${escapeHtml(cert.beacon_output ?? 'no publicado')}</p>
<h2>Agregados</h2>
<p class="muted">items ${agg?.items_ok ?? '?'}/${agg?.items_total ?? '?'} ok · success_rate ${agg?.success_rate ?? '—'} · p50 ${lat?.p50 ?? '—'}ms · p95 ${lat?.p95 ?? '—'}ms · max ${lat?.max ?? '—'}ms · wall ${agg?.wall_ms ?? '—'}ms</p>
<h2>Items (${(run.items ?? []).length})</h2>
<table><tr><th>id</th><th>categoría</th><th>ms</th><th>http</th><th>ok</th><th>error</th></tr>${itemsRows}</table>
<h2>Verificación</h2>
<p class="muted">Verificación pública sin cuenta: <strong>https://api.byebut.com/api/v1/bench/verify/${escapeHtml(run.run_id)}</strong><br>
Página interactiva: <strong>/bench/verify/${escapeHtml(run.run_id)}</strong> (recomputa los hashes en el browser).<br>
report_hash = sha256hex(JSON canónico {score, score_breakdown, aggregates, items}); commitment = sha256hex(run_id:params_hash | beacon_output | bench-cert:run_id).</p>
<p class="muted" style="margin-top:32px;border-top:1px solid #ccc;padding-top:8px">Emitido por ByeBut Bench · la api_key del target nunca se persiste ni se incluye en este documento.</p>
<script>window.onload=function(){/* noop */};</script>
</body></html>`;

  res.type('html').send(html);
});

// ─── GET /runs/:id ───────────────────────────────────────────────────────────

router.get('/runs/:id', requireApiKey, async (req: Request, res: Response): Promise<void> => {
  const run = await getBenchRun(String(req.params.id));
  if (!run || run.organization_id !== req.organizationId) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Run no encontrado' });
    return;
  }
  res.json({ success: true, run });
});

// ─── GET /runs ───────────────────────────────────────────────────────────────

router.get('/runs', requireApiKey, async (req: Request, res: Response): Promise<void> => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '20'), 10) || 20, 1), 50);
  const runs = await listBenchRuns(req.organizationId as string, limit);
  res.json({ success: true, runs });
});

// ─── GET /usage ──────────────────────────────────────────────────────────────

router.get('/usage', requireApiKey, (req: Request, res: Response): void => {
  const validation = (req as any).apiKeyValidation;
  res.json({ success: true, usage: usagePayload(validation ?? {}) });
});

// ─── Monitores de uptime (F2+) ───────────────────────────────────────────────
// Un monitor re-probea un http_endpoint con la suite "probe" cada
// interval_minutes (mín 15). Resultados = runs normales con monitor_id.

const MonitorCreateSchema = z
  .object({
    target: HttpEndpointTargetSchema,
    interval_minutes: z.number().int().min(MIN_INTERVAL_MINUTES).max(1440).optional().default(60),
    label: z.string().max(120).optional(),
    alert_webhook_url: z.string().url().max(2048).optional(),
  })
  .strict();

function monitorPublic(m: {
  monitor_id: string;
  label?: string;
  target: unknown;
  interval_minutes: number;
  enabled: boolean;
  created_at: string;
  next_due_at: string;
  last_run_id?: string;
  last_status?: string;
  last_score?: number | null;
  state?: string;
  consecutive_failures?: number;
  alert_webhook_url?: string;
}) {
  return {
    monitor_id: m.monitor_id,
    label: m.label ?? null,
    target: m.target,
    interval_minutes: m.interval_minutes,
    enabled: m.enabled,
    created_at: m.created_at,
    next_due_at: m.next_due_at,
    last_run_id: m.last_run_id ?? null,
    last_status: m.last_status ?? null,
    last_score: m.last_score ?? null,
    state: m.state ?? 'unknown',
    consecutive_failures: m.consecutive_failures ?? 0,
    alert_webhook_url: m.alert_webhook_url ?? null,
    uptime: `/api/v1/bench/monitors/${m.monitor_id}/uptime`,
  };
}

router.post('/monitors', requireApiKey, async (req: Request, res: Response): Promise<void> => {
  const parsed = MonitorCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    return;
  }
  const { target, interval_minutes, label, alert_webhook_url } = parsed.data;

  try {
    await assertPublicTargetUrl(target.base_url);
    // El webhook también es un target saliente: mismo SSRF guard.
    if (alert_webhook_url) await assertPublicTargetUrl(alert_webhook_url);
  } catch (e) {
    if (e instanceof BenchTargetError) {
      res.status(400).json({ error: e.code, reason: e.message });
      return;
    }
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'No se pudo validar el target' });
    return;
  }

  const organizationId = req.organizationId as string;
  if ((await countOrgMonitors(organizationId)) >= MAX_MONITORS_PER_ORG) {
    res.status(429).json({
      error: 'TOO_MANY_MONITORS',
      message: `Máximo ${MAX_MONITORS_PER_ORG} monitores por organización.`,
    });
    return;
  }

  const now = new Date().toISOString();
  const monitor = {
    monitor_id: randomUUID(),
    organization_id: organizationId,
    label,
    target,
    interval_minutes,
    enabled: true,
    created_at: now,
    next_due_at: now, // primer probe en el próximo tick (≤60s)
    alert_webhook_url,
  };
  try {
    await writeMonitor(monitor);
  } catch (e) {
    logger.error('[Bench] Failed to persist monitor', {
      error: e instanceof Error ? e.message : String(e),
    });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'No se pudo crear el monitor' });
    return;
  }
  res.status(201).json({ success: true, monitor: monitorPublic(monitor) });
});

router.get('/monitors', requireApiKey, async (req: Request, res: Response): Promise<void> => {
  const monitors = await listMonitors(req.organizationId as string);
  res.json({ success: true, monitors: monitors.map(monitorPublic) });
});

router.delete(
  '/monitors/:id',
  requireApiKey,
  async (req: Request, res: Response): Promise<void> => {
    const m = await getMonitor(String(req.params.id));
    if (!m || m.organization_id !== req.organizationId) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Monitor no encontrado' });
      return;
    }
    await deleteMonitor(m.monitor_id);
    res.json({ success: true, deleted: m.monitor_id });
  }
);

router.get(
  '/monitors/:id/uptime',
  requireApiKey,
  async (req: Request, res: Response): Promise<void> => {
    const m = await getMonitor(String(req.params.id));
    if (!m || m.organization_id !== req.organizationId) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Monitor no encontrado' });
      return;
    }
    const history = await listRunsByMonitor(req.organizationId as string, m.monitor_id, 100);
    res.json({
      success: true,
      monitor: monitorPublic(m),
      uptime: history[0] ?? null,
      history: history.slice(1),
    });
  }
);

// Scheduler de monitores: tick cada 60s dentro del proceso Express.
// unref() para no mantener vivo el proceso en tests/shutdown.
if (process.env.NODE_ENV !== 'test') {
  startBenchMonitorScheduler();
}

export default router;

/**
 * Motor de Tasación API — proyecciones y evaluación de dominio por API key.
 *
 * Capa de producto B2B sobre rust-prediction-sidecar (:8087). NO es un mock:
 * cada request ejecuta el motor real de predicciones (ensemble multi-backend
 * con pesos Hedge aprendidos por dominio×dimensión) y devuelve las respuestas
 * del sidecar, incluyendo `status: "no_backends"` honesto en cold-start.
 *
 * Naming público: "Motor de Tasación" / "Tasación" / "Proyección".
 * Nunca exponer "predictor", "sidecar" ni "swarm" al cliente (ver
 * docs/TASACION_PRODUCT_SPEC.md).
 *
 * Autenticación: API key de organización (tabla api_keys, SHA-256, quota
 * mensual atómica vía RPC consume_api_key_request). Header aceptado, en
 * orden: X-Tasacion-Key → X-API-Key → Authorization: Bearer.
 *
 * Allowlist del sidecar (spec §2 — todo lo demás queda interno):
 *   POST /api/v1/tasacion/forecast → :8087 /api/v1/predictions/unified/predict
 *   GET  /api/v1/tasacion/domains  → :8087 /api/v1/predictions/domain/metrics
 *   POST /api/v1/tasacion/predict  → :8087 /api/v1/predictions/ensemble/predict
 *   GET  /api/v1/tasacion/accuracy → :8087 /api/v1/predictions/learning/metrics
 *
 * Drift spec↔código (verificado 2026-12-01 en domain_predictors.rs):
 *   - La spec describía /forecast con body {domain, series[], horizon}; el
 *     endpoint real unified/predict recibe {scope: PredictionScope,
 *     context: BusinessContext} — son predicciones de negocio (lote
 *     ComprehensivePredictionBatch), NO forecast de series temporales. El
 *     engine no tiene endpoint de series hoy; el schema público refleja el
 *     contrato real y /forecast queda como "evaluación de contexto de negocio".
 *   - Metering: no existe tabla usage_events; el metering real es
 *     api_keys.requests_this_month (quota mensual atómica) +
 *     data_analytics_subscriptions.api_calls_used vía trackAPIUsage
 *     (mismo patrón que mediaForge/publicApi).
 *   - Auth: la spec sugería tasacion_keys o factcheck_keys con scope; se
 *     reusa api_keys (mecanismo existente con quota+metering ya probado).
 *
 * Wake-on-demand: RustSidecarBridge mapea :8087 → rust-prediction-sidecar en
 * el power governor (:8084) — si el engine está asleep, powerEnsure lo
 * despierta antes del request (~1-3ms en caliente, hasta ~30s en frío).
 *
 * Endpoints (montados en /api/v1/tasacion por routes/loader.ts):
 *   GET  /        - catálogo público (sin auth)
 *   POST /forecast- evaluación de contexto de negocio (scope + BusinessContext)
 *   GET  /domains - métricas de dominios disponibles
 *   POST /predict - predict one-shot por dominio + features (ensemble)
 *   GET  /accuracy- accuracy medido por dominio (ventana del learning engine)
 *   GET  /usage   - quota/usage de la API key
 */

import { Router, Request, Response, NextFunction } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { requireAuthDevBypass } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { validateApiKey } from '../services/apiKeys.js';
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
import { DATA_PRICING } from '../config/pricing.js';
import {
  BusinessValuationInputSchema,
  buildBrokerAISuite,
  computeBusinessValuation,
} from '../services/businessValuation.js';
import logger from '../services/logger.js';

const router = Router();

// Sidecar de predicciones. Mismo default que predictions-rust.ts /
// factcheckKeys.ts: RUST_PREDICTION_SIDECAR_URL o http://127.0.0.1:8087.
// El bridge inyecta x-sidecar-key (SIDECAR_API_KEY) y hace wake-on-demand.
const rustBridge = new RustSidecarBridge(
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087',
  { timeout: 60_000 }
);

// Rate limit por organización (ventana por minuto) — mismo limiter que la
// Public API / MediaForge. Los requests con API key no tienen req.user →
// caen al IP; el límite fino por credencial lo aplica predictRateLimiter.
router.use(organizationRateLimiter);

// ─── Billing bridge (mismo patrón que mediaForge.ts / publicApi.ts) ──────────
// Cada request autenticado cuenta como api_calls_used en la suscripción
// data_analytics activa de la org (service_type 'api' — SKU DATA_PRICING.apiAccess).
// Lookup cacheado 60s; tracking fire-and-forget, nunca bloquea el request.
const apiSubCache = new Map<string, { subscriptionId: string | null; expiresAt: number }>();
const API_SUB_CACHE_TTL_MS = 60_000;

async function trackTasacionUsage(orgId: string, endpoint: string): Promise<void> {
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
    logger.warn('[Tasacion] Failed to track API usage for billing', {
      orgId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ─── API Key middleware (mismo contrato que mediaForge.ts / publicApi.ts) ────

async function requireApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  const apiKey =
    (req.headers['x-tasacion-key'] as string | undefined) ||
    (req.headers['x-api-key'] as string | undefined) ||
    (req.headers['authorization'] as string | undefined)?.replace(/^Bearer\s+/i, '');

  if (!apiKey) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'API key is required. Use X-Tasacion-Key, X-API-Key or Authorization: Bearer.',
    });
    return;
  }

  const validation = await validateApiKey(apiKey);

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

  req.apiKey = apiKey;
  req.apiKeyId = validation.apiKeyId;
  req.organizationId = validation.organizationId;
  req.organization = validation.organization;
  (req as any).apiKeyValidation = validation;

  // Metering billing: no bloquea el request.
  if (validation.organizationId) {
    void trackTasacionUsage(validation.organizationId, req.path);
  }

  next();
}

/**
 * Rate limit fino por API key en los endpoints de cómputo (forecast/predict).
 * Se aplica DESPUÉS de requireApiKey para keyear por apiKeyId (no por IP).
 * 60 requests/minuto por clave — el ensemble tarda ~0.3s en caliente.
 */
const predictRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as Request).apiKeyId || ipKeyGenerator(req as any),
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many prediction requests for this API key. Please slow down.',
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many prediction requests for this API key. Please slow down.',
      retryAfter: 60,
    });
  },
});

// ─── Schemas (contratos reales verificados en rust-prediction-sidecar) ───────

// PredictionScope del unified engine — PascalCase, sin serde rename.
const PredictionScopeSchema = z.enum([
  'CodeOnly',
  'CodeWithKnowledge',
  'DomainSpecific',
  'Comprehensive',
]);

// BusinessSegment — serde rename_all="snake_case".
const BusinessSegmentSchema = z.enum([
  'families',
  'schools',
  'government',
  'healthcare',
  'casino',
  'retail',
  'office',
  'enterprise',
]);

// MarketTier / RevenueModel / RegulatoryFramework — PascalCase.
const MarketTierSchema = z.enum(['SMB', 'MidMarket', 'Enterprise']);
const RevenueModelSchema = z.enum([
  'Subscription',
  'Freemium',
  'UsageBased',
  'EnterpriseLicense',
  'GovernmentContract',
]);
const RegulatoryFrameworkSchema = z.enum([
  'COPPA',
  'GDPRK',
  'HIPAA',
  'PciDss',
  'SOC2',
  'ISO27001',
  'ESG',
]);

const UserBaseMetricsSchema = z
  .object({
    total_users: z.number().int().min(0),
    active_users_30d: z.number().int().min(0),
    churn_rate_pct: z.number().min(0).max(100),
    ltv_usd: z.number().min(0),
    cac_usd: z.number().min(0),
  })
  .strict();

// BusinessContext del sidecar: TODOS los campos requeridos (sin serde
// defaults) — un context parcial sería rechazado upstream con 500.
const BusinessContextSchema = z
  .object({
    segment: BusinessSegmentSchema,
    market_tier: MarketTierSchema,
    regulatory_requirements: z.array(RegulatoryFrameworkSchema).max(7),
    user_base_metrics: UserBaseMetricsSchema,
    revenue_model: RevenueModelSchema,
    current_mrr_usd: z.number().min(0),
    growth_target_pct: z.number().min(0).max(1000),
  })
  .strict();

const ForecastSchema = z
  .object({
    scope: PredictionScopeSchema.optional(),
    context: BusinessContextSchema.optional(),
    // org_id lo consume resolveSessionOrg antes del parse; sin declararlo
    // .strict() lo rechazaba con 400 y rompía ForecastPanel con orgId.
    org_id: z.string().optional(),
  })
  .strict();

// DomainType del ensemble forecaster — 79 variantes PascalCase
// (domain_type.rs). Lista completa: substring validado server-side; el
// enum cerrado evita typos silenciosos que caerían a un error upstream.
const DOMAINS = [
  'Health',
  'Finance',
  'Education',
  'Relationships',
  'WorkCareer',
  'Housing',
  'Transportation',
  'Nutrition',
  'Entertainment',
  'Spirituality',
  'PoliticsCivics',
  'Environment',
  'Sustainability',
  'Technology',
  'Safety',
  'Legal',
  'ArtsCulture',
  'Sports',
  'Travel',
  'Shopping',
  'ESGCompliance',
  'Sociology',
  'Psychology',
  'Psychoanalysis',
  'Neuroscience',
  'Philosophy',
  'Ethics',
  'Epistemology',
  'Logic',
  'Moral',
  'Anthropology',
  'Economics',
  'PoliticalScience',
  'History',
  'Architecture',
  'Design',
  'Linguistics',
  'Semantics',
  'Geometry',
  'CognitiveScience',
  'CivilEngineering',
  'MechanicalEngineering',
  'ElectricalEngineering',
  'ElectronicEngineering',
  'ChemicalEngineering',
  'MaterialsEngineering',
  'AerospaceEngineering',
  'NavalEngineering',
  'BiomedicalEngineering',
  'NuclearEngineering',
  'SoftwareEngineering',
  'SystemsEngineering',
  'IndustrialEngineering',
  'EnvironmentalEngineering',
  'PetroleumGasEngineering',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Geography',
  'Astronomy',
  'AncientTechnology',
  'CurrentTechnology',
  'EnergySystems',
  'ReverseEngineering',
  'VirtualAugmentedReality',
  'Robotics',
  'CrossDisciplinaryInnovation',
  'CryptoHealth',
  'Monetization',
] as const;

const PredictSchema = z
  .object({
    domain: z.enum(DOMAINS),
    // EnsemblePredictRequest.features: HashMap<String, f64>.
    features: z.record(z.string().max(64), z.number()).refine((f) => Object.keys(f).length <= 100, {
      message: 'features accepts at most 100 entries',
    }),
    // Option<DateTime<Utc>> — ISO 8601; si falta, el sidecar usa Utc::now().
    timestamp: z.string().datetime({ offset: true }).optional(),
    // org_id lo consume resolveSessionOrg antes del parse (ver ForecastSchema).
    org_id: z.string().optional(),
  })
  .strict();

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Primer día del mes UTC siguiente — reset del ciclo de quota. */
function nextMonthStartISO(date = new Date()): string {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString();
}

/**
 * DATA_PRICING es Record<string, DataPricingConfig> → bajo noUncheckedIndexedAccess
 * `apiAccess` es opcional para el typecheck aunque el SKU exista en runtime.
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

// ─── Sanitización caja-negra ────────────────────────────────────────────────
// Doctrina de producto: el cliente recibe el RESULTADO preciso y verificable,
// nunca el CÓMO. Se eliminan del payload público los campos que revelan
// tecnología interna: members/method_id (votos por backend), weights_used
// (pesos Hedge por dim), methodology (fórmula), predictor_name, sources_used.
// Todo lo demás — valores por dimensión, confidence calibrada, intervalos,
// accuracy medido — pasa intacto.

const INTERNAL_KEYS = new Set([
  'members',
  'ensemble_members',
  'method_id',
  'methodology',
  'weights_used',
  'sources_used',
  'predictor_name',
  'log_weights',
  'dim_log_weights',
  'update_counts',
  'dim_update_counts',
  'formula',
  'formula_reference',
  'input_parameters',
  'is_proven',
  'method',
]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function stripInternalKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripInternalKeys);
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (INTERNAL_KEYS.has(key)) continue;
    out[key] = stripInternalKeys(v);
  }
  return out;
}

/**
 * Sanitiza la respuesta de /predict. Además del strip genérico, traduce el
 * status interno `no_backends` a `no_data` — "backend" es jerga del motor,
 * el cliente solo necesita saber que no hay mediciones suficientes.
 */
function sanitizePrediction(upstream: unknown): unknown {
  const clean = stripInternalKeys(upstream);
  if (isPlainObject(clean) && clean.status === 'no_backends') {
    clean.status = 'no_data';
    clean.note =
      'Todavía no hay mediciones suficientes para este dominio. Probá con otro dominio o más adelante.';
  }
  return clean;
}

function handleEngineError(res: Response, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  logger.error('[Tasacion] Engine error', { error: message });

  if (error instanceof z.ZodError) {
    res.status(400).json({ error: 'VALIDATION_ERROR', issues: error.issues });
    return;
  }

  if (
    error instanceof SidecarUnavailableError ||
    error instanceof SidecarTimeoutError ||
    error instanceof CircuitBreakerOpenError
  ) {
    // Fail-open honesto (spec §3): engine caído → 503, nunca mock silencioso.
    res.status(503).json({
      error: 'engine_unavailable',
      message:
        'El motor de tasación está en cold start o no disponible. Reintentá en unos segundos.',
    });
    return;
  }

  if (error instanceof SidecarDegradedError) {
    res.status(502).json({ error: 'engine_degraded', message });
    return;
  }

  // Errores 4xx del sidecar llegan como Error genérico "Rust sidecar error: NNN"
  // (rustBridge.handleError) — los propagamos con su status real.
  const upstreamStatus = /^Rust sidecar error: (\d{3})$/.exec(message);
  if (upstreamStatus) {
    res.status(Number(upstreamStatus[1])).json({
      error: 'engine_rejected',
      upstream_status: Number(upstreamStatus[1]),
    });
    return;
  }

  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Tasación falló' });
}

// ─── Catálogo público (sin auth) ─────────────────────────────────────────────

router.get('/', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    name: 'Motor de Tasación API',
    version: 'v1',
    description:
      'Estimaciones de negocio y proyecciones por dominio con precisión medida. Consultas de contexto de negocio y estimaciones one-shot devueltas con confianza calibrada.',
    authentication:
      'X-Tasacion-Key header (org-scoped bb_* keys; también acepta X-API-Key o Authorization: Bearer)',
    rate_limiting: 'per-organization + per-key 60/min en endpoints de cómputo',
    quota: 'monthly_request_limit per API key → 429 QUOTA_EXCEEDED',
    billing_reference: {
      ...billingReferencePayload(),
      note: 'La quota efectiva la define monthly_request_limit de cada API key.',
    },
    endpoints: [
      { method: 'GET', path: '/', auth: 'public', description: 'Este catálogo' },
      {
        method: 'POST',
        path: '/forecast',
        auth: 'api_key',
        description:
          'Evaluación de contexto de negocio. Body: {scope?, context?}. Devuelve un lote de estimaciones con confianza calibrada.',
      },
      {
        method: 'GET',
        path: '/domains',
        auth: 'api_key',
        description: 'Métricas de cobertura del servicio por dominio.',
      },
      {
        method: 'POST',
        path: '/predict',
        auth: 'api_key',
        description:
          'Estimación one-shot por dominio. Body: {domain, features{}, timestamp?}. Devuelve valores por dimensión con confianza calibrada.',
      },
      {
        method: 'GET',
        path: '/accuracy',
        auth: 'api_key',
        description: 'Accuracy medido por dominio (learning engine). Ventana del historial.',
      },
      {
        method: 'GET',
        path: '/usage',
        auth: 'api_key',
        description: 'Quota y uso mensual de la API key.',
      },
    ],
    honesty: [
      '/forecast evalúa contexto de negocio (BusinessContext completo), no series temporales — el motor no expone forecast de series hoy.',
      'En cold-start del engine la primera respuesta puede tardar (wake-on-demand ~30s máx); respuestas subsiguientes ~0.3s.',
      'Si todavía no hay mediciones suficientes para un dominio, /predict devuelve status:"no_data" — señal honesta, no error.',
    ],
  });
});

/**
 * GET /api/v1/tasacion/openapi.json — spec OpenAPI 3.0 de la API pública.
 * Sin auth (mismo criterio que el catálogo GET /). Cubre la superficie
 * documentada en /developers; los endpoints /session/* (JWT dashboard)
 * quedan fuera del contrato público.
 */
router.get('/openapi.json', (_req: Request, res: Response): void => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Motor de Tasación API',
      version: 'v1',
      description:
        'Estimaciones de dominio y evaluación de contexto de negocio con precisión medida. ' +
        'API REST JSON; auth por API key bb_* org-scoped (X-Tasacion-Key, X-API-Key o ' +
        'Authorization: Bearer). Quota mensual por clave → 429 QUOTA_EXCEEDED.',
      contact: { url: 'https://byebut.com/tasacion' },
    },
    servers: [{ url: 'https://api.byebut.com/api/v1/tasacion' }],
    security: [{ TasacionKey: [] }, { ApiKey: [] }, { Bearer: [] }],
    paths: {
      '/': {
        get: {
          summary: 'Catálogo público de la API',
          security: [],
          responses: { '200': { description: 'Catálogo JSON de endpoints y límites' } },
        },
      },
      '/demo/options': {
        get: {
          summary: 'Opciones del demo público',
          security: [],
          responses: { '200': { description: 'Opciones disponibles para /demo/forecast' } },
        },
      },
      '/demo/forecast': {
        post: {
          summary: 'Demo de evaluación de contexto (sin API key)',
          security: [],
          description: 'Rate limit: 15 requests/hora por IP.',
          responses: {
            '200': { description: 'Evaluación demo' },
            '429': { description: 'TOO_MANY_REQUESTS' },
          },
        },
      },
      '/forecast': {
        post: {
          summary: 'Evaluación de contexto de negocio',
          description:
            'Body: {scope?, context?} con BusinessContext completo. Devuelve un lote de ' +
            'estimaciones con confianza calibrada. NO es forecast de series temporales.',
          responses: {
            '200': { description: 'Lote de estimaciones' },
            '400': { description: 'VALIDATION_ERROR' },
            '401': { description: 'UNAUTHORIZED / INVALID_API_KEY' },
            '429': { description: 'QUOTA_EXCEEDED / TOO_MANY_REQUESTS' },
          },
        },
      },
      '/domains': {
        get: {
          summary: 'Métricas de cobertura por dominio',
          responses: {
            '200': { description: 'Métricas por dominio' },
            '401': { description: 'UNAUTHORIZED / INVALID_API_KEY' },
          },
        },
      },
      '/predict': {
        post: {
          summary: 'Evaluación one-shot por dominio',
          description:
            'Body: {domain: DomainType, features: {name: number}, timestamp?: ISO8601}. ' +
            'Devuelve {members, fused} con valores por dimensión y confianza calibrada. ' +
            'status:"no_data" = dominio sin outcomes suficientes (honesto).',
          responses: {
            '200': { description: 'Predicción fusionada + usage' },
            '400': { description: 'VALIDATION_ERROR' },
            '401': { description: 'UNAUTHORIZED / INVALID_API_KEY' },
            '429': { description: 'QUOTA_EXCEEDED / TOO_MANY_REQUESTS' },
          },
        },
      },
      '/accuracy': {
        get: {
          summary: 'Accuracy medido por dominio (learning engine)',
          responses: {
            '200': { description: 'Métricas de accuracy por dominio' },
            '401': { description: 'UNAUTHORIZED / INVALID_API_KEY' },
          },
        },
      },
      '/usage': {
        get: {
          summary: 'Quota y uso mensual de la API key',
          responses: {
            '200': { description: 'requests_this_month, monthly_request_limit, resets_at' },
            '401': { description: 'UNAUTHORIZED / INVALID_API_KEY' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        TasacionKey: { type: 'apiKey', in: 'header', name: 'X-Tasacion-Key' },
        ApiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
        Bearer: { type: 'http', scheme: 'bearer' },
      },
    },
  });
});

// ─── Sesión JWT (dashboards) ────────────────────────────────────────────────
// Los dashboards (/dashboard/carbon, /enterprise, /tv-fleet) autentican con
// JWT de usuario, no con API key. Estos endpoints se montan ANTES de
// requireApiKey: resuelven la org por membresía (cualquier rol) y miden el
// usage contra la suscripción data_analytics de la org — mismo engine,
// distinta credencial. No consumen quota de api_keys (eso es para clientes
// externos); el rate limit por usuario evita abuso.

type SessionOrg = { id: string; name: string | null; role: string };

/** Orgs donde el usuario es miembro (owner vía organizations + cualquier rol
 *  aceptado vía organization_members). */
async function memberOrgsForUser(userId: string): Promise<SessionOrg[]> {
  const [{ data: owned }, { data: memberships }] = await Promise.all([
    supabaseAdmin
      .from('organizations')
      .select('id, name')
      .or(`owner_id.eq.${userId},owner_user_id.eq.${userId}`),
    supabaseAdmin
      .from('organization_members')
      .select('org_id, role, organizations(id, name)')
      .eq('user_id', userId)
      .not('accepted_at', 'is', null),
  ]);

  const orgs: SessionOrg[] = (owned ?? []).map((o: any) => ({
    id: o.id,
    name: o.name ?? null,
    role: 'owner',
  }));
  const seen = new Set(orgs.map((o) => o.id));
  for (const m of memberships ?? []) {
    const org = (m as any).organizations;
    if (org && !seen.has(org.id)) {
      seen.add(org.id);
      orgs.push({ id: org.id, name: org.name ?? null, role: m.role });
    }
  }
  return orgs;
}

/**
 * Resuelve la org de sesión: `org_id` explícito (debe ser membresía del
 * usuario) o la primera org. null + respuesta ya enviada si no hay acceso.
 */
async function resolveSessionOrg(
  req: AuthenticatedRequest,
  res: Response
): Promise<SessionOrg | null> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }

  const requested =
    typeof req.body?.org_id === 'string'
      ? req.body.org_id
      : typeof req.query?.org_id === 'string'
        ? req.query.org_id
        : null;

  const orgs = await memberOrgsForUser(userId);
  if (requested) {
    const match = orgs.find((o) => o.id === requested);
    if (!match) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'No sos miembro de esa organización',
      });
      return null;
    }
    return match;
  }

  if (orgs.length === 0) {
    res.status(404).json({
      error: 'NO_ORGANIZATION',
      message: 'No pertenecés a ninguna organización con acceso a Tasación.',
    });
    return null;
  }
  return orgs[0] ?? null;
}

/** Rate limit por usuario autenticado en endpoints de cómputo de sesión. */
const sessionPredictLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || ipKeyGenerator(req as any),
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many prediction requests. Please slow down.',
  },
});

/** POST /api/v1/tasacion/session/forecast — JWT, org por membresía. */
router.post(
  '/session/forecast',
  requireAuthDevBypass,
  sessionPredictLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;
      const body = ForecastSchema.parse(req.body ?? {});
      const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
        'POST',
        '/api/v1/predictions/unified/predict',
        body,
        60_000
      );
      void trackTasacionUsage(org.id, req.path);
      res.json({
        success: true,
        forecast: stripInternalKeys(upstream),
        organization: { id: org.id },
      });
    } catch (error) {
      handleEngineError(res, error);
    }
  }
);

/** GET /api/v1/tasacion/session/domains — JWT. */
router.get(
  '/session/domains',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;
      const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
        'GET',
        '/api/v1/predictions/domain/metrics',
        undefined,
        15_000
      );
      res.json({ success: true, domains: stripInternalKeys(upstream) });
    } catch (error) {
      handleEngineError(res, error);
    }
  }
);

/** POST /api/v1/tasacion/session/predict — JWT. */
router.post(
  '/session/predict',
  requireAuthDevBypass,
  sessionPredictLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;
      const body = PredictSchema.parse(req.body);
      const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
        'POST',
        '/api/v1/predictions/ensemble/predict',
        body,
        30_000
      );
      void trackTasacionUsage(org.id, req.path);
      res.json({
        success: true,
        prediction: sanitizePrediction(upstream),
        organization: { id: org.id },
      });
    } catch (error) {
      handleEngineError(res, error);
    }
  }
);

/** GET /api/v1/tasacion/session/accuracy — JWT. */
router.get(
  '/session/accuracy',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;
      const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
        'GET',
        '/api/v1/predictions/learning/metrics',
        undefined,
        15_000
      );
      res.json({ success: true, accuracy: stripInternalKeys(upstream) });
    } catch (error) {
      handleEngineError(res, error);
    }
  }
);

// ─── Demo pública (sin auth, para la landing /tasacion) ─────────────────────
// Anti-abuso en dos capas: rate limit por IP (15 req/hora) + escenarios
// allowlisteados server-side. El cliente NO elige domain/features libres:
// manda {scenario, values} y el server mapea a features canónicos, así no
// se puede usar la demo como proxy abierto del ensemble.

const DEMO_LIMITS = {
  total_users: { min: 10, max: 10_000_000 },
  active_users_30d: { min: 1, max: 10_000_000 },
  churn_rate_pct: { min: 0, max: 100 },
  ltv_usd: { min: 0, max: 1_000_000 },
  cac_usd: { min: 0, max: 1_000_000 },
  current_mrr_usd: { min: 0, max: 100_000_000 },
  growth_target_pct: { min: 0, max: 1000 },
} as const;

const demoLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req as any),
  message: { error: 'DEMO_LIMIT', message: 'Demostración limitada a 15 consultas por hora.' },
  handler: (_req, res) => {
    res.status(429).json({
      error: 'DEMO_LIMIT',
      message: 'Demostración limitada a 15 consultas por hora. Registrate para API completa.',
    });
  },
});

const DemoForecastSchema = z
  .object({
    segment: BusinessSegmentSchema,
    market_tier: MarketTierSchema,
    revenue_model: RevenueModelSchema,
    regulatory_requirements: z.array(RegulatoryFrameworkSchema).max(7).default([]),
    user_base_metrics: z
      .object({
        total_users: z.number(),
        active_users_30d: z.number(),
        churn_rate_pct: z.number(),
        ltv_usd: z.number(),
        cac_usd: z.number(),
      })
      .strict(),
    current_mrr_usd: z.number(),
    growth_target_pct: z.number(),
  })
  .strict();

router.get('/demo/options', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    segments: BusinessSegmentSchema.options,
    market_tiers: MarketTierSchema.options,
    revenue_models: RevenueModelSchema.options,
    regulatory_frameworks: RegulatoryFrameworkSchema.options,
    limits: DEMO_LIMITS,
    defaults: {
      segment: 'retail',
      market_tier: 'SMB',
      revenue_model: 'Subscription',
      regulatory_requirements: [],
      user_base_metrics: {
        total_users: 5000,
        active_users_30d: 3200,
        churn_rate_pct: 4.5,
        ltv_usd: 240,
        cac_usd: 35,
      },
      current_mrr_usd: 12000,
      growth_target_pct: 25,
    },
  });
});

router.post('/demo/forecast', demoLimiter, async (req: Request, res: Response) => {
  try {
    const body = DemoForecastSchema.parse(req.body ?? {});
    // Clamp de métricas numéricas a rangos sanos — la demo no es proxy abierto.
    const m = body.user_base_metrics;
    const context = {
      ...body,
      user_base_metrics: {
        total_users: Math.round(
          Math.min(
            DEMO_LIMITS.total_users.max,
            Math.max(DEMO_LIMITS.total_users.min, m.total_users)
          )
        ),
        active_users_30d: Math.round(
          Math.min(
            DEMO_LIMITS.active_users_30d.max,
            Math.max(DEMO_LIMITS.active_users_30d.min, m.active_users_30d)
          )
        ),
        churn_rate_pct: Math.min(
          DEMO_LIMITS.churn_rate_pct.max,
          Math.max(DEMO_LIMITS.churn_rate_pct.min, m.churn_rate_pct)
        ),
        ltv_usd: Math.min(DEMO_LIMITS.ltv_usd.max, Math.max(DEMO_LIMITS.ltv_usd.min, m.ltv_usd)),
        cac_usd: Math.min(DEMO_LIMITS.cac_usd.max, Math.max(DEMO_LIMITS.cac_usd.min, m.cac_usd)),
      },
      current_mrr_usd: Math.min(
        DEMO_LIMITS.current_mrr_usd.max,
        Math.max(DEMO_LIMITS.current_mrr_usd.min, body.current_mrr_usd)
      ),
      growth_target_pct: Math.min(
        DEMO_LIMITS.growth_target_pct.max,
        Math.max(DEMO_LIMITS.growth_target_pct.min, body.growth_target_pct)
      ),
    };
    const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
      'POST',
      '/api/v1/predictions/unified/predict',
      { scope: 'Comprehensive', context },
      60_000
    );
    res.json({
      success: true,
      forecast: stripInternalKeys(upstream),
    });
  } catch (error) {
    handleEngineError(res, error);
  }
});

// ─── Rutas autenticadas por API key ─────────────────────────────────────────

router.use(requireApiKey);

/**
 * POST /api/v1/tasacion/forecast
 * Body: { scope?: 'CodeOnly'|'CodeWithKnowledge'|'DomainSpecific'|'Comprehensive',
 *         context?: BusinessContext }
 * → :8087 POST /api/v1/predictions/unified/predict → ComprehensivePredictionBatch.
 */
router.post('/forecast', predictRateLimiter, async (req: Request, res: Response) => {
  try {
    const body = ForecastSchema.parse(req.body ?? {});
    const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
      'POST',
      '/api/v1/predictions/unified/predict',
      body,
      60_000
    );
    res.json({
      success: true,
      forecast: stripInternalKeys(upstream),
      usage: usagePayload((req as any).apiKeyValidation ?? {}),
    });
  } catch (error) {
    handleEngineError(res, error);
  }
});

/**
 * GET /api/v1/tasacion/domains
 * → :8087 GET /api/v1/predictions/domain/metrics (métricas por dominio).
 */
router.get('/domains', async (req: Request, res: Response) => {
  try {
    const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
      'GET',
      '/api/v1/predictions/domain/metrics',
      undefined,
      15_000
    );
    res.json({ success: true, domains: stripInternalKeys(upstream) });
  } catch (error) {
    handleEngineError(res, error);
  }
});

/**
 * POST /api/v1/tasacion/predict
 * Body: { domain: DomainType, features: {name: number}, timestamp?: ISO8601 }
 * → :8087 POST /api/v1/predictions/ensemble/predict → {members, fused}.
 * `fused` trae la predicción por dimensión (impact/cost/time_hours + dims
 * extra como lcoe_usd_mwh cuando el dominio las soporta).
 */
router.post('/predict', predictRateLimiter, async (req: Request, res: Response) => {
  try {
    const body = PredictSchema.parse(req.body);
    const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
      'POST',
      '/api/v1/predictions/ensemble/predict',
      body,
      30_000
    );
    res.json({
      success: true,
      prediction: sanitizePrediction(upstream),
      usage: usagePayload((req as any).apiKeyValidation ?? {}),
    });
  } catch (error) {
    handleEngineError(res, error);
  }
});

/**
 * GET /api/v1/tasacion/accuracy
 * → :8087 GET /api/v1/predictions/learning/metrics → {global, by_domain}.
 * Es el endpoint de confianza del producto: accuracy MEDIDO, no declarado.
 */
router.get('/accuracy', async (req: Request, res: Response) => {
  try {
    const upstream = await rustBridge.proxyRequest<Record<string, unknown>>(
      'GET',
      '/api/v1/predictions/learning/metrics',
      undefined,
      15_000
    );
    res.json({ success: true, accuracy: stripInternalKeys(upstream) });
  } catch (error) {
    handleEngineError(res, error);
  }
});

/**
 * POST /api/v1/tasacion/business-valuation
 * Tasación de activos digitales por múltiplos de benchmark (Flippa prior) +
 * k-NN comps z-normalizado + modificadores observables + readiness score.
 * Regla de caja negra: todo output pasa por stripInternalKeys.
 */
router.post('/business-valuation', predictRateLimiter, async (req: Request, res: Response) => {
  try {
    const body = BusinessValuationInputSchema.parse(req.body ?? {});
    const valuation = computeBusinessValuation(body);
    res.json({
      success: true,
      valuation: stripInternalKeys(valuation),
      usage: usagePayload((req as any).apiKeyValidation ?? {}),
    });
  } catch (error) {
    handleEngineError(res, error);
  }
});

/**
 * POST /api/v1/tasacion/broker-suite
 * Suite "BrokerAI propio": P&L normalizado + CIM + Data Room hash-chained
 * anclado al chain.jsonl y sensores S13/S14/S15.
 */
router.post('/broker-suite', predictRateLimiter, async (req: Request, res: Response) => {
  try {
    const body = BusinessValuationInputSchema.parse(req.body ?? {});
    const suite = buildBrokerAISuite(body);
    res.json({
      ...(stripInternalKeys(suite) as Record<string, unknown>),
      usage: usagePayload((req as any).apiKeyValidation ?? {}),
    });
  } catch (error) {
    handleEngineError(res, error);
  }
});

/**
 * GET /api/v1/tasacion/usage
 * Quota mensual de la API key (requestsThisMonth / monthlyRequestLimit).
 * Igual que mediaForge: requireApiKey ya consumió la unidad de este request;
 * releyendo la fila reportamos el estado post-consumo.
 */
router.get('/usage', async (req: Request, res: Response) => {
  try {
    const apiKeyId = req.apiKeyId;
    let row: any = null;
    if (apiKeyId) {
      const { data } = await supabaseAdmin
        .from('api_keys')
        .select('requests_this_month, monthly_request_limit, usage_reset_at, request_count')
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
      billing_reference: billingReferencePayload(),
    });
  } catch (error) {
    logger.error('[Tasacion] usage error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to read usage' });
  }
});

export default router;

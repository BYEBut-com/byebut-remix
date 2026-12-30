/**
 * Prediction Engine Routes - Proxy to rust-prediction-sidecar
 *
 * This file proxies requests to the Rust prediction sidecar (port 8087)
 * for innovation hub and landing page predictions.
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import logger from '../services/logger.js';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { RUST_SIDECAR_URL_CLEAN } from '../config/sidecar.js';

const router = Router();

const RUST_PREDICTION_SIDECAR_URL =
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

/**
 * Helper: Proxy request to Rust sidecar using axios for reliable IPv4 local loopback
 */
async function proxyToSidecar(
  path: string,
  req: Request,
  res: Response,
  method: string = 'GET',
  timeoutMs: number = 10000
) {
  try {
    const url = `${RUST_PREDICTION_SIDECAR_URL}${path}`;
    const response = await axios({
      method: method as any,
      url,
      headers: {
        'Content-Type': 'application/json',
        ...(req.headers.authorization && { Authorization: req.headers.authorization }),
        // API keys de producto (research/factcheck B2B) viajan por x-api-key.
        ...(req.headers['x-api-key'] && { 'x-api-key': req.headers['x-api-key'] as string }),
        // :8087 exige x-sidecar-key en rutas no-health; el secret vive
        // server-side en Express, nunca en el browser.
        ...(process.env.SIDECAR_API_KEY && {
          'x-sidecar-key': process.env.SIDECAR_API_KEY,
        }),
      },
      data: method !== 'GET' ? req.body : undefined,
      timeout: timeoutMs,
    });

    res.status(response.status).json(response.data);
  } catch (error: any) {
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      logger.error('Failed to proxy to rust-prediction-sidecar', { error: error.message, path });
      res.status(502).json({ error: 'Prediction sidecar unavailable' });
    }
  }
}

// ============ PUBLIC & B2B CRYPTO HEALTH ROUTES ============

/**
 * GET /api/v1/predictions/health
 * Health check for prediction sidecar
 */
router.get('/health', async (req: Request, res: Response) => {
  await proxyToSidecar('/health', req, res);
});

/**
 * GET /api/v1/predictions/tech-radar/signals
 * Proxy al sidecar :8087 — el header x-sidecar-key lo agrega proxyToSidecar.
 * Usado por el proxy Next /api/ide/tech-radar (TechRadarPanel del IDE).
 */
router.get('/tech-radar/signals', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/tech-radar/signals', req, res);
});

/**
 * GET /api/v1/predictions/crypto/health-score
 * Get cryptographic health and quantum risk assessment score (Pilar 3: Anti-Burns)
 */
router.get('/crypto/health-score', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/crypto/health-score', req, res);
});

/**
 * GET /api/v1/predictions/crypto/health
 * Health check for crypto health radar
 */
router.get('/crypto/health', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/crypto/health', req, res);
});

/**
 * GET /api/v1/predictions/vai
 * Value Anchor Index 2.0 — score medido (CO₂ Supabase, compute horas
 * del enjambre, soberanía por probes) con provenance + data_quality.
 * Las fuentes live (Supabase/Binance/probes) pueden tardar varios
 * segundos → timeout amplio.
 */
router.get('/vai', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/vai', req, res, 'GET', 30000);
});

/**
 * GET /api/v1/predictions/vai/history?n=90
 * Serie de snapshots VAI persistidos en el sidecar.
 */
router.get('/vai/history', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/vai/history', req, res, 'GET', 15000);
});

// ============ LANDING PAGE (público — visitantes anónimos) ============
// Estas rutas van ANTES de requireAuth: la landing llama sin sesión
// (anonFetch). El sidecar :8087 sigue protegido por x-sidecar-key,
// que solo Express posee — no se expone al browser.

/**
 * POST /api/v1/predictions/landing/recommendations
 * Get landing page recommendations
 */
router.post('/landing/recommendations', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/landing/recommendations', req, res, 'POST');
});

/**
 * POST /api/v1/predictions/landing/personalize
 * Personalize landing content based on user behavior
 */
router.post('/landing/personalize', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/landing/personalize', req, res, 'POST');
});

/**
 * GET /api/v1/predictions/landing/metrics
 * Get landing page metrics
 */
router.get('/landing/metrics', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/landing/metrics', req, res);
});

/**
 * GET /api/v1/predictions/accuracy[?domain=<opcional>]
 * Prueba pública de calibración del oráculo (T1 — MONETIZATION_GAP_MAP).
 *
 * Va ANTES de requireAuth: es la evidencia pública de accuracy que un
 * cliente/inversor puede verificar sin cuenta. Proxea al sidecar
 * `/api/v1/predictions/calibration` (mismo origen que la versión
 * autenticada) y le agrega:
 *  - `ece`: Expected Calibration Error computado desde la curva de
 *    buckets (el sidecar no lo expone — se calcula acá, determinista).
 *  - `methodology` + `disclaimer`: texto honesto sobre qué significan
 *    las métricas y qué NO garantizan (T3).
 *
 * Sin datos → `has_data:false` (nunca inventa métricas).
 */
function computeEce(curve: unknown): number | null {
  if (!Array.isArray(curve) || curve.length === 0) return null;
  let n = 0;
  let acc = 0;
  for (const b of curve) {
    const bucket = b as Record<string, unknown> | null;
    const count = Number(bucket?.count) || 0;
    const meanP = Number(bucket?.mean_predicted);
    const meanY = Number(bucket?.mean_observed);
    if (count <= 0 || !Number.isFinite(meanP) || !Number.isFinite(meanY)) continue;
    n += count;
    acc += count * Math.abs(meanP - meanY);
  }
  return n > 0 ? acc / n : null;
}

router.get('/accuracy', async (req: Request, res: Response) => {
  try {
    const domain = typeof req.query.domain === 'string' ? req.query.domain.trim() : '';
    const qs = domain ? `?domain=${encodeURIComponent(domain)}` : '';
    const sidecarHeaders = {
      'Content-Type': 'application/json',
      ...(process.env.SIDECAR_API_KEY && {
        'x-sidecar-key': process.env.SIDECAR_API_KEY,
      }),
    };
    // Snapshot de calibración (global o ?domain=) + métricas por dominio.
    // En paralelo: si all-domains falla, la calibración igual responde.
    const [calRes, domRes] = await Promise.allSettled([
      axios.get(`${RUST_PREDICTION_SIDECAR_URL}/api/v1/predictions/calibration${qs}`, {
        headers: sidecarHeaders,
        timeout: 10000,
      }),
      domain
        ? Promise.resolve(null)
        : axios.get(`${RUST_PREDICTION_SIDECAR_URL}/api/v1/predictions/metrics/all-domains`, {
            headers: sidecarHeaders,
            timeout: 10000,
          }),
    ]);
    if (calRes.status === 'rejected') throw calRes.reason;
    const data = (calRes.value.data ?? {}) as Record<string, unknown>;

    // Dominios de producto para la tabla pública: se excluyen scopes
    // internos del swarm (agent_perf:*, cualquier "namespace:detail") —
    // la prueba pública es sobre dominios de producto, no telemetría
    // interna de agentes.
    let productDomains: Array<Record<string, unknown>> = [];
    if (domRes.status === 'fulfilled' && domRes.value) {
      const domains = (domRes.value.data?.domains ?? {}) as Record<
        string,
        { avg_accuracy?: number; samples?: number; last_updated?: string }
      >;
      productDomains = Object.entries(domains)
        .filter(([name]) => !name.includes(':'))
        .map(([name, m]) => ({
          domain: name,
          samples: m.samples ?? 0,
          avg_accuracy: m.avg_accuracy ?? null,
          last_updated: m.last_updated ?? null,
        }))
        .sort((a, b) => (b.samples as number) - (a.samples as number));
    }

    res.json({
      engine: 'calibration-suite',
      generated_at: new Date().toISOString(),
      domain: (data.domain as string) ?? (domain || '*'),
      has_data: data.has_data === true,
      samples: data.samples ?? 0,
      brier_score: data.brier_score ?? null,
      ece: computeEce(data.calibration_curve),
      calibration_curve: data.calibration_curve ?? [],
      isotonic: data.isotonic ?? null,
      drift: data.drift ?? null,
      ...(productDomains.length > 0 ? { product_domains: productDomains } : {}),
      methodology:
        'Brier score incremental sobre pares (probabilidad predicha, outcome observado). ' +
        'Curva de calibración en buckets; ECE = Σ (n_b/N)·|p̄_b − ȳ_b|. ' +
        'Drift = Brier de ventana reciente vs histórico. ' +
        'Fuente: prediction_feedback.jsonl (battery) + POST /predictions/feedback live.',
      disclaimer:
        'Las métricas describen el desempeño histórico del modelo sobre outcomes reales ' +
        'registrados en el sistema; no garantizan resultados futuros. Brier: 0 = perfecto, ' +
        '1 = peor que azar. ECE menor es mejor (<0.05 excelente, <0.10 aceptable). ' +
        'Las predicciones no constituyen asesoramiento financiero, legal, médico ni de inversión.',
      source: data.source ?? null,
    });
  } catch (error: any) {
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      logger.error('Failed to proxy calibration accuracy', {
        error: error.message,
      });
      res.status(502).json({ error: 'Prediction sidecar unavailable' });
    }
  }
});

router.use(requireAuth);

// ============ SELF-PLAY (AlphaGo-style training loops) ============
//
// Expone los DOS motores de self-play para la UI del IDE:
//   - v2 (:8087) — probes medidos reales + pipeline de predicción.
//   - v1 (:8080) — self_play_training del monolito (TimingPredictor).
// Ambas rutas son internas → quedan detrás de requireAuth.

/**
 * GET /api/v1/predictions/selfplay/status
 * Estado del motor v2 (:8087): probes configurados, último ciclo, samples.
 */
router.get('/selfplay/status', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/selfplay/status', req, res);
});

/**
 * POST /api/v1/predictions/selfplay/run
 * Dispara un ciclo manual del motor v2.
 */
router.post('/selfplay/run', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/selfplay/run', req, res, 'POST', 30000);
});

/**
 * GET /api/v1/predictions/selfplay/v1
 * Stats + config del motor v1 (:8080 /agent/self-play/*). Upstream
 * distinto al :8087 — proxy dedicado con la misma x-sidecar-key.
 */
router.get('/selfplay/v1', async (req: Request, res: Response) => {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.SIDECAR_API_KEY) headers['x-sidecar-key'] = process.env.SIDECAR_API_KEY;
    const [stats, config] = await Promise.all([
      axios.get(`${RUST_SIDECAR_URL_CLEAN}/api/agent/self-play/stats`, {
        headers,
        timeout: 8000,
      }),
      axios.get(`${RUST_SIDECAR_URL_CLEAN}/api/agent/self-play/config`, {
        headers,
        timeout: 8000,
      }),
    ]);
    res.status(200).json({ stats: stats.data, config: config.data });
  } catch (error: any) {
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      logger.error('Failed to proxy self-play v1 stats', { error: error.message });
      res.status(502).json({ error: 'Self-play v1 sidecar unavailable' });
    }
  }
});

// ============ INNOVATION HUB ============

/**
 * POST /api/v1/predictions/recommendations
 * Get innovation engine recommendations
 */
router.post('/recommendations', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/recommendations', req, res, 'POST');
});

/**
 * POST /api/v1/predictions/feedback
 * Send feedback to prediction engine
 */
router.post('/feedback', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/feedback', req, res, 'POST');
});

/**
 * GET /api/v1/predictions/metrics
 * Get all prediction metrics
 */
router.get('/metrics', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/metrics', req, res);
});

router.get('/metrics/all-domains', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/metrics/all-domains', req, res);
});

/**
 * GET /api/v1/predictions/metrics/domain/:domain
 * Get metrics for a specific domain
 */
router.get('/metrics/domain/:domain', async (req: Request, res: Response) => {
  await proxyToSidecar(`/api/v1/predictions/metrics/domain/${req.params.domain}`, req, res);
});

router.post('/ensemble/predict', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/ensemble/predict', req, res, 'POST');
});

router.get('/ensemble/weights', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/ensemble/weights', req, res);
});

router.get('/ensemble/drift', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/ensemble/drift', req, res);
});

router.get('/ml/status', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/ml/status', req, res);
});

router.get('/calibration/latest', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/calibration/latest', req, res);
});

/**
 * GET /api/v1/predictions/calibration
 * Calibration suite completa (Brier, curva, drift, isotonic) — :8087.
 */
router.get('/calibration', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/calibration', req, res);
});

router.get('/oracles/status', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/oracles/status', req, res);
});

router.post('/oracles/run', requireAdmin, async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/oracles/run', req, res, 'POST', 30000);
});

/**
 * POST /api/v1/predictions/tune
 * Auto-tune prediction thresholds
 */
router.post('/tune', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/tune', req, res, 'POST');
});

/**
 * GET /api/v1/predictions/thresholds
 * Get current prediction thresholds
 */
router.get('/thresholds', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/thresholds', req, res);
});

router.get('/battery', async (req, res) => {
  await proxyToSidecar('/api/v1/battery/quality', req, res);
});

router.get('/domain/:domain', async (req, res) => {
  await proxyToSidecar(
    `/api/v1/predictions/domain/${encodeURIComponent(req.params.domain)}`,
    req,
    res
  );
});

router.post('/calibrate', async (req, res) => {
  await proxyToSidecar('/api/v1/predictions/calibration/anchor', req, res, 'POST');
});

// ============ INNOVATION ENGINES ============

/**
 * POST /api/v1/predictions/diana/scan
 * DIANA: Debt scan
 */
router.post('/diana/scan', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/diana/scan', req, res, 'POST');
});

/**
 * POST /api/v1/predictions/diana/remediate
 * DIANA: Debt remediation
 */
router.post('/diana/remediate', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/diana/remediate', req, res, 'POST');
});

/**
 * GET /api/v1/predictions/diana/metrics
 * DIANA: Metrics
 */
router.get('/diana/metrics', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/diana/metrics', req, res);
});

/**
 * POST /api/v1/predictions/spark/analyze
 * SPARK: Performance analysis
 */
router.post('/spark/analyze', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/spark/analyze', req, res, 'POST');
});

/**
 * GET /api/v1/predictions/spark/health
 * SPARK: Health check
 */
router.get('/spark/health', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/spark/health', req, res);
});

/**
 * POST /api/v1/predictions/omni-test/evaluate
 * OMNI-TEST: Test evaluation
 */
router.post('/omni-test/evaluate', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/omni-test/evaluate', req, res, 'POST');
});

/**
 * GET /api/v1/predictions/omni-test/flaky
 * OMNI-TEST: Flaky test detection
 */
router.get('/omni-test/flaky', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/omni-test/flaky', req, res);
});

/**
 * POST /api/v1/predictions/nexus/route
 * NEXUS: Route optimization
 */
router.post('/nexus/route', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/nexus/route', req, res, 'POST');
});

/**
 * GET /api/v1/predictions/nexus/mesh
 * NEXUS: Mesh topology
 */
router.get('/nexus/mesh', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/nexus/mesh', req, res);
});

/**
 * POST /api/v1/predictions/chronos/orchestrate
 * CHRONOS: Conflict orchestration
 */
router.post('/chronos/orchestrate', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/chronos/orchestrate', req, res, 'POST');
});

/**
 * POST /api/v1/predictions/chronos/conflicts
 * CHRONOS: Conflict detection
 */
router.post('/chronos/conflicts', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/chronos/conflicts', req, res, 'POST');
});

/**
 * POST /api/v1/predictions/guardian/audit
 * GUARDIAN: Security audit
 */
router.post('/guardian/audit', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/guardian/audit', req, res, 'POST');
});

/**
 * POST /api/v1/predictions/guardian/remediate
 * GUARDIAN: Security remediation
 */
router.post('/guardian/remediate', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/guardian/remediate', req, res, 'POST');
});

// ============ PREDICTION VALIDATION (tracking/ensemble/backtest) ============
// Proxy a /api/v1/validation/* del rust-prediction-sidecar (puerto 8087).

router.post('/validation/track', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/validation/track', req, res, 'POST');
});

router.post('/validation/actualize', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/validation/actualize', req, res, 'POST');
});

router.get('/validation/pending', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/validation/pending', req, res);
});

router.get('/validation/metrics', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/validation/metrics', req, res);
});

router.get('/validation/metrics/:name', async (req: Request, res: Response) => {
  await proxyToSidecar(
    `/api/v1/validation/metrics/${encodeURIComponent(String(req.params.name))}`,
    req,
    res
  );
});

router.get('/validation/drift/:name', async (req: Request, res: Response) => {
  await proxyToSidecar(
    `/api/v1/validation/drift/${encodeURIComponent(String(req.params.name))}`,
    req,
    res
  );
});

router.post('/validation/calibrate/:name', async (req: Request, res: Response) => {
  await proxyToSidecar(
    `/api/v1/validation/calibrate/${encodeURIComponent(String(req.params.name))}`,
    req,
    res,
    'POST'
  );
});

router.post('/validation/validate', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/validation/validate', req, res, 'POST');
});

router.post('/validation/ensemble', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/validation/ensemble', req, res, 'POST');
});

router.post('/validation/backtest', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/validation/backtest', req, res, 'POST');
});

router.get('/validation/status', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/validation/status', req, res);
});

// ============ DOMAIN PREDICTORS (migrados desde rust-sidecar legacy) ============

router.post('/timing/record', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/timing/record', req, res, 'POST');
});

router.get('/timing/predict', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/timing/predict', req, res);
});

router.post('/timing/actualize', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/timing/actualize', req, res, 'POST');
});

router.post('/fatigue/ingest', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/fatigue/ingest', req, res, 'POST');
});

router.post('/fatigue/predict', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/fatigue/predict', req, res, 'POST');
});

router.post('/fatigue/actualize', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/fatigue/actualize', req, res, 'POST');
});

router.get('/domain/metrics', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/domain/metrics', req, res);
});

router.post('/segment', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/segment', req, res, 'POST');
});

router.post('/biological/predict', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/biological/predict', req, res, 'POST');
});

router.post('/biological/degradation', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/biological/degradation', req, res, 'POST');
});

router.post('/biological/recovery', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/biological/recovery', req, res, 'POST');
});

router.get('/learning/metrics', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/learning/metrics', req, res);
});

router.post('/learning/calibrate', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/learning/calibrate', req, res, 'POST');
});

router.post('/learning/feedback', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/learning/feedback', req, res, 'POST');
});

// ============ UNIFIED ENGINE (legacy PredictionEngine + Orchestrator) ============

router.post('/unified/predict', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/unified/predict', req, res, 'POST');
});

router.post('/unified/market-research', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/unified/market-research', req, res, 'POST');
});

// ============ STRATEGIC QUERIES (AD-HOC) ============

/**
 * POST /api/v1/predictions/strategic-query
 * Strategic ad-hoc query for high-level strategy analysis
 * This endpoint provides extraordinary efficiency and maximum excellence
 * for strategic decision-making
 */
router.post('/strategic-query', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/strategic-query', req, res, 'POST');
});

// ============ AGENT RESULT SYNTHESIS (IDE panel) ============

/**
 * POST /api/v1/predictions/synthesize
 * Synthesizes structured agent results into natural language via Ollama
 * (byebut-mistral). Used by the IDE agent panel after task execution.
 */
router.post('/synthesize', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/synthesize', req, res, 'POST');
});

// ============ RESEARCH SERVICE (multi-fuente, :8087 web_research) ============
// POST /api/v1/predictions/research/query — investigación web multi-fuente.
// Body: {query, interpret?, learn?, mode?, repo?, sources?, depth?}
// Auth de producto: BYEBUT_RESEARCH_API_KEYS en el sidecar (Bearer/x-api-key).
// El sidecar limita el request síncrono a 90s; 5s extra permiten devolver
// su 504 explícito sin que Axios corte la conexión primero.
router.post('/research/query', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/research/query', req, res, 'POST', 95000);
});

// GET /api/v1/predictions/research/sources — catálogo de proveedores + stats.
router.get('/research/sources', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/research/sources', req, res);
});

// GET /api/v1/predictions/research/usage — consumo por API key.
router.get('/research/usage', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/research/usage', req, res);
});

// ============ FRONTEND CONTRACT (usePredictions / InnovationHubPanel) ============
// El frontend consume /engines, /analyze, /{engine}/analyze y /{engine}/health.
// El sidecar (:8087) ya implementa todos los paths; acá solo faltaba el proxy.

const PREDICTION_ENGINES = ['diana', 'spark', 'omni_test', 'nexus', 'chronos', 'guardian'] as const;

// GET /api/v1/predictions/engines — catálogo de engines con health REAL.
// Sondea /api/v1/predictions/{engine}/health del sidecar :8087 en paralelo
// (timeout corto) y cachea el resultado ~30s para no spamear el sidecar
// (el frontend refetchea cada 5s vía usePredictions).
const ENGINES_HEALTH_TTL_MS = 30_000;
const ENGINES_PROBE_TIMEOUT_MS = 1_500;
let enginesHealthCache: { at: number; payload: unknown } | null = null;

async function probeEngineHealth(engine: string): Promise<{
  status: 'online' | 'offline' | 'unknown';
  latency_ms?: number;
}> {
  const started = Date.now();
  try {
    const response = await axios.get(
      `${RUST_PREDICTION_SIDECAR_URL}/api/v1/predictions/${engine}/health`,
      {
        timeout: ENGINES_PROBE_TIMEOUT_MS,
        headers: {
          ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
        },
        validateStatus: () => true,
      }
    );
    const latency = Date.now() - started;
    // 200 = engine responde; 404 = endpoint no existe en este sidecar → unknown
    // (no sabemos si el engine está vivo, solo que no hay health expuesto).
    if (response.status === 200) {
      return { status: 'online', latency_ms: latency };
    }
    if (response.status === 404) {
      return { status: 'unknown', latency_ms: latency };
    }
    return { status: 'offline', latency_ms: latency };
  } catch {
    return { status: 'offline' };
  }
}

router.get('/engines', async (_req: Request, res: Response) => {
  try {
    if (enginesHealthCache && Date.now() - enginesHealthCache.at < ENGINES_HEALTH_TTL_MS) {
      res.json(enginesHealthCache.payload);
      return;
    }

    const checked_at = new Date().toISOString();
    const results = await Promise.all(
      PREDICTION_ENGINES.map(async (id) => {
        const health = await probeEngineHealth(id);
        return {
          id,
          engine_id: id,
          name: id.replace('_', '-'),
          status: health.status,
          ...(health.latency_ms !== undefined && { latency_ms: health.latency_ms }),
        };
      })
    );

    const payload = {
      engines: results,
      total_engines: results.length,
      checked_at,
      // Si TODOS los engines dan offline, probablemente el sidecar entero
      // está caído — se expone para que la UI pueda distinguirlo.
      sidecar_reachable: results.some((e) => e.status !== 'offline'),
    };
    enginesHealthCache = { at: Date.now(), payload };
    res.json(payload);
  } catch (error: any) {
    logger.error('Failed to build engines health', { error: error.message });
    res.status(502).json({ error: 'Prediction sidecar unavailable' });
  }
});

// ============ DASHBOARD STATE (persistencia real en :8087) ============
// POST /api/v1/predictions/state/save — guarda snapshot (jsonl en sidecar)
router.post('/state/save', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/state/save', req, res, 'POST');
});

// GET /api/v1/predictions/state/load — último snapshot persistido (o vacío honesto)
router.get('/state/load', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/state/load', req, res);
});

// POST /api/v1/predictions/state/sync — merge shallow + persist
router.post('/state/sync', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/state/sync', req, res, 'POST');
});

// ============ NICHE PROBE (scraping on-demand + forecast verificable) ============
// Scope propio /api/v1/niche/* en el sidecar :8087. `assess` fetchea la
// fuente en vivo (timeout interno 12s) y extrae una serie numérica —
// timeout amplio para devolver el 200 honesto con status propio.
// Body: {connector_id?|url?|niche?, param?, metric?, unit?, domain?,
//        horizon_days?, learn?}
router.post('/niche/assess', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/niche/assess', req, res, 'POST', 25000);
});

// GET /api/v1/predictions/niche/connectors — catálogo de nichos curados.
router.get('/niche/connectors', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/niche/connectors', req, res);
});

// GET /api/v1/predictions/niche/pending — pendientes del modo learn.
router.get('/niche/pending', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/niche/pending', req, res);
});

// GET /api/v1/predictions/niche/status — salud del probe.
router.get('/niche/status', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/niche/status', req, res);
});

// POST /api/v1/predictions/analyze — análisis genérico.
router.post('/analyze', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/analyze', req, res, 'POST');
});

// POST /api/v1/predictions/code-analysis/analyze — engine de análisis de código.
router.post('/code-analysis/analyze', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/predictions/code-analysis/analyze', req, res, 'POST');
});

// Genéricos por engine — se registran AL FINAL para que las rutas específicas
// de arriba (/spark/analyze, /omni-test/*, etc.) sigan ganando por orden.
// `omni-test` (guión) se traduce a `omni_test` (underscore, nombre en sidecar).
const normalizeEngine = (raw: string | string[] | undefined) => {
  const engine = Array.isArray(raw) ? raw[0] : raw;
  const name = engine === 'omni-test' ? 'omni_test' : engine;
  return name ?? '';
};

router.post('/:engine/analyze', async (req: Request, res: Response) => {
  const engine = normalizeEngine(req.params.engine);
  if (!PREDICTION_ENGINES.includes(engine as any)) {
    res.status(404).json({ error: 'Unknown prediction engine' });
    return;
  }
  await proxyToSidecar(`/api/v1/predictions/${engine}/analyze`, req, res, 'POST');
  return;
});

router.get('/:engine/health', async (req: Request, res: Response) => {
  const engine = normalizeEngine(req.params.engine);
  if (!PREDICTION_ENGINES.includes(engine as any)) {
    res.status(404).json({ error: 'Unknown prediction engine' });
    return;
  }
  await proxyToSidecar(`/api/v1/predictions/${engine}/health`, req, res);
  return;
});

export default router;

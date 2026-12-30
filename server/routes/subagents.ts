/**
 * Subagents Proxy Route
 *
 * Proxies requests to Rust subagents API through Express server.
 * This allows the frontend to call subagents without exposing the Rust sidecar directly.
 */

import * as express from 'express';
import { SmartBriefSchema, compileSmartBriefData } from './smartBrief.js';
import { randomUUID } from 'node:crypto';
import axios, { AxiosError } from 'axios';
import * as path from 'path';
import { requireAdmin } from '../middleware/adminAuth.js';
import { getActiveAutonomousSidecarUrl } from '../services/activeSidecar.js';
import { requireAdmin as requireAdminRole } from '../middleware/auth.js';
import { agentVcHeaders } from '../services/agentVc.js';
import { sidecarSignatureHeaders } from '../services/sidecarAuth.js';
import { consumeGlyph, issueGlyph, verifyGlyph } from '../services/glyphService.js';
import { getExecutorMetrics, getSubagentMetricsSnapshot } from '../services/subagentMetrics.js';

const router = express.Router();

// Controles de agentes = internos (IDE / Control Center). TODO el surface —
// GETs incluidos — exige rol admin/owner: los GETs filtran URLs internas de
// sidecars, PIDs de procesos y paths de scripts. En desarrollo, requireAdmin
// (auth.ts) bypasea el rol; en producción verifica admin/super_admin/owner.
// NOTA: el router entero ya va montado detrás de extractJWT()+authenticateUser()
// en loader.ts.
router.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return requireAdminRole(req, res, next);
  }
  return requireAdmin(req, res, next);
});

const normalizeSidecarUrl = (value?: string): string | undefined => {
  if (!value || !value.trim()) return undefined;
  return value.trim().replace(/\/$/, '');
};

const SUBAGENT_SIDECAR_URLS = Array.from(
  new Set(
    [
      normalizeSidecarUrl(process.env.RUST_AUTONOMOUS_SIDECAR_URL),
      'http://127.0.0.1:8084',
      'http://localhost:8084',
      // Fase 2: Scalability - Soporte para múltiples instancias
      normalizeSidecarUrl(process.env.RUST_AUTONOMOUS_SIDECAR_URL_2),
      normalizeSidecarUrl(process.env.RUST_AUTONOMOUS_SIDECAR_URL_3),
    ].filter((value): value is string => Boolean(value))
  )
);

// Fase 2: Scalability - Health tracking para load balancing
interface SidecarHealth {
  url: string;
  healthy: boolean;
  lastCheck: number;
  consecutiveFailures: number;
}

const sidecarHealthMap = new Map<string, SidecarHealth>();

// Inicializar health tracking
SUBAGENT_SIDECAR_URLS.forEach((url) => {
  sidecarHealthMap.set(url, {
    url,
    healthy: true,
    lastCheck: Date.now(),
    consecutiveFailures: 0,
  });
});

// Health check de sidecars
async function checkSidecarHealth(url: string): Promise<boolean> {
  try {
    const response = await axios.get(`${url}/health`, { timeout: 2000 });
    return response.status === 200;
  } catch {
    return false;
  }
}

// ── Blue-green traffic switch ──────────────────────────────────────────
// rebuild-sidecar.mjs escribe .local-runtime/subagent-active.json al
// promover un candidato. La resolución vive en services/activeSidecar.ts
// (compartida con autonomous-rust.ts y demás consumidores del slot).
const getActiveSidecarUrl = getActiveAutonomousSidecarUrl;

function ensureSidecarHealth(url: string) {
  if (!sidecarHealthMap.has(url)) {
    sidecarHealthMap.set(url, {
      url,
      healthy: true,
      lastCheck: Date.now(),
      consecutiveFailures: 0,
    });
  }
}

// Actualizar health status
async function updateSidecarHealth() {
  for (const [url, health] of sidecarHealthMap.entries()) {
    const isHealthy = await checkSidecarHealth(url);
    health.healthy = isHealthy;
    health.lastCheck = Date.now();

    if (isHealthy) {
      health.consecutiveFailures = 0;
    } else {
      health.consecutiveFailures++;
    }
  }
}

// Ejecutar health checks cada 30 segundos
const healthCheckTimer = setInterval(updateSidecarHealth, 30000);
healthCheckTimer.unref();

const getSubagentClient = () => {
  const client = axios.create({
    timeout: 30000,
    headers: {
      // El sidecar exige x-sidecar-key en /api/v1/subagents/* y /api/v1/power/*.
      // Se inyecta server-side; nunca viaja desde el browser.
      ...(process.env.SIDECAR_API_KEY && {
        'x-sidecar-key': process.env.SIDECAR_API_KEY,
      }),
      // AgentCredential VC para el gate agent_vc (:8084, scope subagents:execute).
      ...agentVcHeaders(),
    },
  });
  // Firma HMAC por request (anti-TOFU): x-sidecar-ts/x-sidecar-sig los
  // verifican los guards Rust; obligatorios con SIDECAR_REQUIRE_HMAC=1.
  client.interceptors.request.use((config) => {
    const sig = sidecarSignatureHeaders(config.method, config.url);
    for (const [k, v] of Object.entries(sig)) {
      config.headers[k] = v;
    }
    return config;
  });
  return client;
};

async function proxySubagentRequest<T = any>(
  method: 'get' | 'post',
  path: string,
  body?: unknown
): Promise<{ status: number; data: T }> {
  const client = getSubagentClient();
  let lastError: unknown = null;

  // Fase 2: Scalability - Load balancing inteligente con health checks
  // Blue-green: si hay ruta activa en .local-runtime/subagent-active.json,
  // ese URL va primero — el switch es instantáneo y el rollback es flip.
  const activeUrl = getActiveSidecarUrl();
  if (activeUrl) ensureSidecarHealth(activeUrl);
  const healthySidecars = Array.from(sidecarHealthMap.values())
    .filter((h) => h.healthy || h.consecutiveFailures < 3) // Permitir 3 fallos consecutivos antes de marcar como unhealthy
    .sort((a, b) => {
      if (activeUrl) {
        // El activo va primero SOLO si no está fallando: si tiene fallos
        // consecutivos (slot muerto tras un deploy abortado), se lo manda
        // al final para no pagar un timeout en cada request.
        const aActive = a.url === activeUrl;
        const bActive = b.url === activeUrl;
        if (aActive !== bActive) {
          const aBad = aActive && a.consecutiveFailures > 0;
          const bBad = bActive && b.consecutiveFailures > 0;
          if (aBad !== bBad) return aBad ? 1 : -1;
          return aActive ? -1 : 1;
        }
      }
      return a.consecutiveFailures - b.consecutiveFailures; // Priorizar sidecars con menos fallos
    });

  let lastResponse: { status: number; data: T } | null = null;

  for (const sidecar of healthySidecars) {
    try {
      const response = await client.request<T>({
        method,
        url: `${sidecar.url}${path}`,
        data: body,
      });
      sidecar.consecutiveFailures = 0;
      return {
        status: response.status,
        data: response.data,
      };
    } catch (error) {
      lastError = error;
      const axiosError = error as AxiosError<T>;
      if (axiosError.response) {
        const status = axiosError.response.status;
        // 4xx = error del request: reintentar en otro sidecar no cambia nada.
        if (status < 500) {
          return {
            status,
            data: axiosError.response.data,
          };
        }
        // 5xx: el sidecar está degradado — cuenta como fallo de health.
        sidecar.consecutiveFailures++;
        lastResponse = { status, data: axiosError.response.data };
        // Failover solo en GET (idempotente): en POST un 5xx puede significar
        // que la tarea ya se ejecutó parcialmente — reintentarla en otra
        // réplica duplicaría el trabajo. Se preserva el status downstream.
        if (method !== 'get') {
          return lastResponse;
        }
        continue;
      }
      // Error de transporte (sin response): failover en ambos métodos,
      // mismo criterio que ya existía.
      sidecar.consecutiveFailures++;
    }
  }

  // Todos los sidecars fallaron: si alguno respondió 5xx, devolver la última
  // respuesta real en vez de un 502 genérico (preserva status y body).
  if (lastResponse) {
    return lastResponse;
  }

  throw lastError ?? new Error('Failed to reach any configured subagent sidecar');
}

function respondSidecarUnavailable(res: express.Response, operation: string, error: unknown): void {
  console.error(`Subagent ${operation} error:`, error);
  res.status(502).json({
    success: false,
    error:
      error instanceof Error
        ? error.message
        : `Failed to ${operation} because the subagent sidecar is unavailable.`,
    error_code: 'SUBAGENT_SIDECAR_UNAVAILABLE',
  });
}

function respondNotImplemented(res: express.Response, message: string, errorCode: string): void {
  res.status(501).json({
    success: false,
    error: message,
    error_code: errorCode,
  });
}

/**
 * POST /api/v1/subagents/execute
 * Proxy to Rust subagent execution endpoint
 */
router.post('/execute', async (req, res) => {
  try {
    // Guard de payload: el body se reenvía crudo al sidecar. Solo admin llega
    // acá (router.use), pero un body gigante o con tipos rotos puede tumbar
    // al agente. Cap de tamaño y strings acotados.
    const raw = JSON.stringify(req.body ?? {});
    if (raw.length > 100_000) {
      return res.status(413).json({ error: 'payload_too_large', max_bytes: 100_000 });
    }
    const agentName = req.body?.agent_name;
    const taskType = req.body?.task_type;
    if (agentName !== undefined && (typeof agentName !== 'string' || agentName.length > 100)) {
      return res.status(400).json({ error: 'invalid_agent_name' });
    }
    if (taskType !== undefined && (typeof taskType !== 'string' || taskType.length > 100)) {
      return res.status(400).json({ error: 'invalid_task_type' });
    }
    if (req.body?.brief !== undefined) {
      const parsedBrief = SmartBriefSchema.safeParse(req.body.brief);
      if (!parsedBrief.success) {
        return res
          .status(400)
          .json({ error: 'invalid_smart_brief', details: parsedBrief.error.flatten() });
      }
      const compiledBrief = compileSmartBriefData(parsedBrief.data);
      req.body.parameters = { ...(req.body.parameters ?? {}), smart_brief: compiledBrief };
      if (typeof req.body.description === 'string') {
        req.body.description = `${req.body.description}\n\n[SmartBrief]: ${compiledBrief.effectivePromptContext}`;
      }
    }
    // BYEGlyph: si el caller presenta parameters.glyph, es una credencial
    // single-use que autoriza ESTA ejecución. Se verifica y quema antes de
    // proxear — un glyph ya consumido no puede re-ejecutar la tarea.
    // GLYPH_AUTO_ISSUE (default on): si no hay glyph, Express emite uno
    // delegation por ejecución y lo quema igual — toda corrida swarm queda
    // con credencial + audit trail. 'off' desactiva la auto-emisión.
    // Si la emisión falla, se prosigue sin glyph (fail-open: agentVc sigue
    // siendo el gate real — el glyph es credencial de auditoría).
    let autoIssuedGlyphId: string | undefined;
    let delegationGlyph = req.body?.parameters?.glyph;
    if (delegationGlyph === undefined && process.env.GLYPH_AUTO_ISSUE !== 'off') {
      try {
        const issued = await issueGlyph({
          kind: 'delegation',
          scope: 'subagents:execute',
          summary: `delegación swarm: ${String(req.body?.agent_name || '?')} / ${String(req.body?.task_type || 'execute')}`,
          payload: {
            agent_name: req.body?.agent_name ?? null,
            task_type: req.body?.task_type ?? null,
            task_id: req.body?.task_id ?? null,
            // nonce: el id del glyph es hash determinístico de los claims —
            // sin nonce, dos ejecuciones idénticas en el mismo segundo
            // producirían el mismo glyph y la segunda moriría en el burn.
            nonce: randomUUID(),
          },
          ttlSeconds: 15 * 60,
        });
        if (!req.body.parameters || typeof req.body.parameters !== 'object') {
          req.body.parameters = {};
        }
        req.body.parameters.glyph = issued.glyph;
        delegationGlyph = issued.glyph;
        autoIssuedGlyphId = issued.claims.id;
      } catch (e) {
        console.warn('[Glyph] auto-issue failed, continuing without glyph:', e);
      }
    }
    if (delegationGlyph !== undefined) {
      if (typeof delegationGlyph !== 'string' || !delegationGlyph.startsWith('BYG1.')) {
        return res.status(400).json({ error: 'invalid_glyph' });
      }
      const glyphCheck = await verifyGlyph(delegationGlyph);
      if (!glyphCheck.usable || !glyphCheck.claims) {
        return res.status(403).json({
          error: 'glyph_rejected',
          reason: glyphCheck.reason ?? 'invalid',
        });
      }
      if (
        glyphCheck.claims.kind !== 'delegation' ||
        glyphCheck.claims.scope !== 'subagents:execute'
      ) {
        return res.status(403).json({ error: 'glyph_scope_mismatch' });
      }
      const burn = await consumeGlyph(
        delegationGlyph,
        `subagents:${String(req.body?.agent_name || 'unknown')}`
      );
      if (!burn.consumed) {
        return res.status(409).json({ error: 'glyph_already_consumed' });
      }
    }
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    // Trazabilidad: si el glyph fue auto-emitido, el caller puede auditar
    // la credencial que autorizó esta ejecución (GET /api/v1/glyphs/:id).
    const withGlyphId = (data: unknown) =>
      autoIssuedGlyphId && data && typeof data === 'object'
        ? { ...(data as object), delegation_glyph_id: autoIssuedGlyphId }
        : data;
    const universalFactcheck = process.env.BYEBUT_FACTCHECK_UNIVERSAL !== 'off';
    const llmGeneratingAgent = [
      'CodeGenerationAgent',
      'PlanningAgent',
      'WorkspaceWriterAgent',
      'DocumentWriterAgent',
      'PredictionsAgent',
      'ImprovementDiscoveryAgent',
      'DebtTrackerAgent',
      'SemanticReviewAgent',
      'AssetGeneratorAgent',
      'PluginBuilderAgent',
    ].includes(String(req.body?.agent_name || ''));
    if (response.status === 200 && universalFactcheck && llmGeneratingAgent) {
      try {
        const verification = await proxySubagentRequest('post', '/api/v1/autonomous/execute', {
          task_id: `postgen-factcheck-${Date.now()}`,
          agent_name: 'DocsVerifierAgent',
          task_type: 'doc_verify',
          parameters: {
            claims: [JSON.stringify(response.data).slice(0, 4000)],
            mode: 'fast',
            max_claims: 5,
          },
          required_capability: 'factcheck',
          background: false,
        });
        res.status(response.status).json(
          withGlyphId({
            ...(response.data as object),
            factcheck_universal:
              verification.status === 200
                ? verification.data
                : {
                    success: false,
                    error_code: 'FACTCHECK_UNAVAILABLE',
                    status: verification.status,
                  },
          })
        );
        return;
      } catch (error) {
        res.status(response.status).json(
          withGlyphId({
            ...(response.data as object),
            factcheck_universal: {
              success: false,
              error_code: 'FACTCHECK_UNAVAILABLE',
              error: error instanceof Error ? error.message : 'Factcheck universal falló',
            },
          })
        );
        return;
      }
    }
    return res.status(response.status).json(withGlyphId(response.data));
  } catch (error: unknown) {
    return respondSidecarUnavailable(res, 'execute', error);
  }
});

// ---------- Innovation Engine Proxy Endpoints (Option A) ----------
// These endpoints forward directly to the autonomous sidecar's execute endpoint.
// They enable quick integration of the 5 engines without IDE involvement.

/**
 * POST /api/v1/subagents/spark/analyze
 * Proxy to Rust sidecar for Spark engine analysis.
 */
router.post('/spark/analyze', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'spark analyze', error);
  }
});

/**
 * POST /api/v1/subagents/omni-test/analyze
 * Proxy to Rust sidecar for Omni‑Test engine analysis.
 */
router.post('/omni-test/analyze', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'omni‑test analyze', error);
  }
});

/**
 * POST /api/v1/subagents/nexus/route
 * Proxy to Rust sidecar for Nexus routing engine.
 */
router.post('/nexus/route', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'nexus route', error);
  }
});

/**
 * POST /api/v1/subagents/chronos/optimize
 * Proxy to Rust sidecar for Chronos optimization engine.
 */
router.post('/chronos/optimize', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'chronos optimize', error);
  }
});

/**
 * POST /api/v1/subagents/guardian/audit
 * Proxy to Rust sidecar for Guardian security audit engine.
 */
router.post('/guardian/audit', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'guardian audit', error);
  }
});

/**
 * POST /api/v1/subagents/task
 * Legacy task-submission alias to the Rust agent execution endpoint.
 */
router.post('/task', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'submit task', error);
  }
});

/**
 * POST /api/v1/subagents/pipeline
 * Proxy to Rust autonomous pipeline execution endpoint (code_quality_loop, auto_repair_loop, cicd_loop)
 */
router.post('/pipeline', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/pipeline', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'execute pipeline', error);
  }
});

/**
 * GET /api/v1/subagents/learning/metrics
 * Proxy to Rust autonomous sidecar active learning metrics
 */
router.get('/learning/metrics', async (req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/api/v1/autonomous/learning/metrics');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get learning metrics', error);
  }
});

/**
 * POST /api/v1/subagents/suggest
 * Proxy to Rust autonomous agent suggestion endpoint based on task_type performance
 */
router.post('/suggest', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/suggest', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'suggest agent', error);
  }
});

/**
 * POST /api/v1/subagents/feedback
 * Proxy al endpoint dedicado de feedback (rag_feedback.jsonl) — el hook
 * useFeedbackLoop antes pegaba a /execute con required_capability
 * 'feedback_collection' que no existe en el registry del :8084 y el
 * submit moría en 404 (auditoría 2026-12-20).
 */
router.post('/feedback', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/subagents/feedback', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'submit feedback', error);
  }
});

/**
 * GET /api/v1/subagents/metrics
 * Métricas de ejecución del swarm agregadas desde agent_bins.json
 * (libro de contable del sidecar) + cola del improvement-loop.
 * Shape compatible con parseSubagentMetrics del IDE (MetricsDashboard).
 */
router.get('/metrics', async (_req, res) => {
  try {
    const snapshot = await getSubagentMetricsSnapshot();
    res.json(snapshot);
  } catch (error) {
    respondSidecarUnavailable(res, 'get subagent metrics', error);
  }
});

/**
 * GET /api/v1/subagents/list
 * Proxy to Rust subagent list endpoint
 */
router.get('/list', async (req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/api/v1/autonomous/agents');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'list agents', error);
  }
});

/**
 * GET /api/v1/subagents/health
 * Proxy to Rust subagent health endpoint
 */
router.get('/health', async (req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/health');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get health', error);
  }
});

router.get('/duo/pairs', async (req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/api/v1/subagents/duo/pairs');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get duo pairs', error);
  }
});

router.post('/duo', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/subagents/duo', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'execute duo', error);
  }
});

router.post('/workflow', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/subagents/workflow', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'execute workflow', error);
  }
});

router.get('/tasks/:taskId', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'get',
      `/api/v1/subagents/tasks/${encodeURIComponent(req.params.taskId)}`
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'poll task', error);
  }
});

// Containment — la Coordenada del enjambre (halt global + budgets +
// Retumbar). Estado compartido entre instancias blue/green vía
// .agents/data/swarm_containment.json; el sidecar valida confirm+by
// en reset y audita todo en containment_audit.jsonl.
router.get('/containment/status', async (req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/api/v1/subagents/containment/status');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get containment status', error);
  }
});

router.post('/containment/trip', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'post',
      '/api/v1/subagents/containment/trip',
      req.body
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'trip containment', error);
  }
});

router.post('/containment/reset', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'post',
      '/api/v1/subagents/containment/reset',
      req.body
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'reset containment', error);
  }
});

router.get('/containment/audit', async (req, res) => {
  try {
    const limit = typeof req.query.limit === 'string' ? req.query.limit : '100';
    const response = await proxySubagentRequest(
      'get',
      `/api/v1/subagents/containment/audit?limit=${encodeURIComponent(limit)}`
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get containment audit', error);
  }
});

router.get('/nervio/handoff', async (req, res) => {
  try {
    const monolithUrl =
      normalizeSidecarUrl(process.env.RUST_SIDECAR_URL) || 'http://127.0.0.1:8080';
    const response = await axios.get(`${monolithUrl}/api/swarm/nervio/handoff`, {
      timeout: 10000,
      headers: {
        ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
        ...sidecarSignatureHeaders('get', '/api/swarm/nervio/handoff'),
      },
    });
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get nervio handoff', error);
  }
});

/**
 * POST /api/v1/subagents/route
 * Legacy routing alias to the Rust agent execution endpoint.
 */
router.post('/route', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'route task', error);
  }
});

/**
 * POST /api/v1/subagents/executor/run-all-roadmaps
 * Legacy executor alias to the Rust agent execution endpoint.
 */
router.post('/executor/run-all-roadmaps', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'run roadmaps', error);
  }
});

/**
 * GET /api/v1/subagents/executor/metrics
 * Vista agregada del executor: totales, peores agentes por fallos y los más
 * lentos por latencia promedio (fuente: agent_bins.json, ver services/subagentMetrics).
 */
router.get('/executor/metrics', async (_req, res) => {
  try {
    res.json(await getExecutorMetrics());
  } catch (error) {
    respondSidecarUnavailable(res, 'get executor metrics', error);
  }
});

/**
 * POST /api/v1/subagents/tasks/:taskId/cancel
 * Proxy a rust-autonomous-sidecar (:8084)
 */
router.post('/tasks/:taskId/cancel', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'post',
      `/api/v1/subagents/tasks/${encodeURIComponent(req.params.taskId)}/cancel`
    );
    res.status(response.status).json(response.data);
  } catch (error) {
    respondSidecarUnavailable(res, 'cancel task', error);
  }
});

/**
 * GET /api/v1/subagents/state
 * Task state is unavailable until task execution is implemented.
 */
router.get('/state', (_req, res) => {
  respondNotImplemented(
    res,
    'Autonomous task state is not implemented by the Rust sidecar.',
    'AUTONOMOUS_STATE_NOT_IMPLEMENTED'
  );
});

// ────────────────────────────────────────────────────────────────────────────
// FRENTE A: Continuous Agent Supervisor controls
// ────────────────────────────────────────────────────────────────────────────

import { spawn, ChildProcess } from 'child_process';

let supervisorProcess: ChildProcess | null = null;
let supervisorStartedAt: string | null = null;
let supervisorShell: string | null = null;

/**
 * Spawns the PowerShell daemon trying `pwsh` (PS7) first and falling back to
 * `powershell` (Windows PowerShell 5.1). Responds 500 only if both fail.
 * The 'spawn' event confirms the binary exists; 'error' before that means
 * the shell is missing — without a listener it would crash the process.
 */
function launchSupervisor(
  res: express.Response,
  intervalSeconds: number,
  scriptPath: string,
  shell: string,
  isFallback: boolean
): void {
  const proc = spawn(shell, ['-File', scriptPath, '-IntervalSeconds', String(intervalSeconds)], {
    detached: false,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let settled = false;

  proc.on('error', (err) => {
    if (!settled) {
      settled = true;
      console.error(`[Supervisor] spawn via ${shell} failed:`, err.message);
      if (!isFallback) {
        launchSupervisor(res, intervalSeconds, scriptPath, 'powershell', true);
      } else {
        res.status(500).json({
          success: false,
          error: `No se pudo iniciar el supervisor: ${err.message}`,
        });
      }
      return;
    }
    console.error('[Supervisor] process error:', err.message);
    supervisorProcess = null;
    supervisorStartedAt = null;
    supervisorShell = null;
  });

  proc.on('spawn', () => {
    if (settled) return;
    settled = true;
    supervisorProcess = proc;
    supervisorShell = shell;
    supervisorStartedAt = new Date().toISOString();

    proc.on('exit', (code) => {
      console.log(`[Supervisor] Process exited with code ${code}`);
      supervisorProcess = null;
      supervisorStartedAt = null;
      supervisorShell = null;
    });
    proc.stderr?.on('data', (chunk) => {
      console.error('[Supervisor:stderr]', String(chunk).trimEnd());
    });

    res.status(200).json({
      success: true,
      message: 'Continuous agent supervisor started',
      pid: proc.pid,
      started_at: supervisorStartedAt,
      interval_seconds: intervalSeconds,
      shell,
    });
  });
}

/**
 * POST /api/v1/subagents/supervisor/start
 * Starts the continuous agent supervisor PowerShell daemon.
 * Body (optional): { interval_seconds?: number }
 */
router.post('/supervisor/start', (req, res) => {
  if (supervisorProcess && !supervisorProcess.killed) {
    res.status(409).json({
      success: false,
      error: 'Supervisor already running',
      pid: supervisorProcess.pid,
      started_at: supervisorStartedAt,
    });
    return;
  }

  const intervalSeconds: number = Number(req.body?.interval_seconds ?? 300);
  const scriptPath = path.resolve(process.cwd(), 'scripts/setup/continuous-agent-supervisor.ps1');

  launchSupervisor(res, intervalSeconds, scriptPath, 'pwsh', false);
});

/**
 * POST /api/v1/subagents/supervisor/stop
 * Stops the running supervisor daemon.
 */
router.post('/supervisor/stop', (_req, res) => {
  if (!supervisorProcess || supervisorProcess.killed) {
    return res.status(404).json({ success: false, error: 'No supervisor is running' });
  }
  supervisorProcess.kill('SIGTERM');
  return res
    .status(200)
    .json({ success: true, message: 'Supervisor stopped', pid: supervisorProcess.pid });
});

/**
 * GET /api/v1/subagents/supervisor/status
 * Returns supervisor running state and uptime.
 */
router.get('/supervisor/status', (_req, res) => {
  const running = !!supervisorProcess && !supervisorProcess.killed;
  res.status(200).json({
    running,
    pid: running ? supervisorProcess!.pid : null,
    shell: running ? supervisorShell : null,
    started_at: supervisorStartedAt,
    uptime_seconds:
      running && supervisorStartedAt
        ? Math.round((Date.now() - new Date(supervisorStartedAt).getTime()) / 1000)
        : null,
  });
});

/**
 * GET /api/v1/subagents/verdict
 * Veredicto unificado del sistema (green|yellow|red): agrega smoke +
 * maintenance + power governor + aprobaciones pendientes. Distingue
 * servicios dormidos (asleep) de caídos (down).
 */
router.get('/verdict', async (req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/api/v1/subagents/verdict');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get verdict', error);
  }
});

/**
 * GET /api/v1/subagents/power/status
 * Tabla energética del Power Governor: estado por servicio
 * (active/standby/asleep/waking), contadores y segundos ahorrados.
 * `?probe=1` agrega health check real por servicio.
 */
router.get('/power/status', async (req, res) => {
  try {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const response = await proxySubagentRequest('get', `/api/v1/power/status${qs}`);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get power status', error);
  }
});

/**
 * POST /api/v1/subagents/power/ensure
 * Wake-on-demand idempotente: despierta un servicio dormido y espera
 * su /health. Body: { service: string }.
 */
router.post('/power/ensure', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/power/ensure', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'ensure power', error);
  }
});

/**
 * POST /api/v1/subagents/power/sleep
 * Sleep manual de un servicio dormible. Gateado por repair_policy en el
 * sidecar (process_control → aprobación humana salvo bypass dev).
 * Body: { service: string, reason?: string, approval_id?: string }.
 */
router.post('/power/sleep', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/power/sleep', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'sleep power', error);
  }
});

/**
 * GET /api/v1/subagents/load-balancer/status
 * Fase 2: Scalability - Retorna el estado del load balancing de sidecars
 */
router.get('/load-balancer/status', (_req, res) => {
  const sidecars = Array.from(sidecarHealthMap.values()).map((h) => ({
    url: h.url,
    healthy: h.healthy,
    consecutiveFailures: h.consecutiveFailures,
    lastCheck: new Date(h.lastCheck).toISOString(),
  }));

  res.status(200).json({
    totalSidecars: sidecars.length,
    healthySidecars: sidecars.filter((s) => s.healthy).length,
    activeUrl: getActiveSidecarUrl() ?? null,
    sidecars,
  });
});

// ─── Evolution Ledger — gobernanza de auto-mejora (:8084) ───────────────
// Proxy de src/subagents/evolution/mod.rs. Las propuestas se crean,
// debaten (duo real) y deciden (humano) acá; el ledger nunca aplica
// cambios solo. Ver docs/EVOLUTION_LEDGER.md.

/** GET /api/v1/subagents/evolution/status */
router.get('/evolution/status', async (_req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/api/v1/subagents/evolution/status');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get evolution status', error);
  }
});

/** GET /api/v1/subagents/evolution/proposals?status= */
router.get('/evolution/proposals', async (req, res) => {
  try {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const response = await proxySubagentRequest(
      'get',
      `/api/v1/subagents/evolution/proposals${qs}`
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'list evolution proposals', error);
  }
});

/** POST /api/v1/subagents/evolution/proposals — crear propuesta. */
router.post('/evolution/proposals', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'post',
      '/api/v1/subagents/evolution/proposals',
      req.body
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'create evolution proposal', error);
  }
});

/** GET /api/v1/subagents/evolution/proposals/:id */
router.get('/evolution/proposals/:id', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'get',
      `/api/v1/subagents/evolution/proposals/${encodeURIComponent(req.params.id)}`
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get evolution proposal', error);
  }
});

/**
 * POST /api/v1/subagents/evolution/proposals/:id/debate
 * Corre el dúo proposer↔verifier real sobre la propuesta (caro: N
 * agentes × rondas LLM). Deja la propuesta en awaiting_approval.
 */
router.post('/evolution/proposals/:id/debate', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'post',
      `/api/v1/subagents/evolution/proposals/${encodeURIComponent(req.params.id)}/debate`,
      req.body
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'debate evolution proposal', error);
  }
});

/**
 * POST /api/v1/subagents/evolution/proposals/:id/decision
 * Decisión humana: { decision: approve|reject|applied|rollback, note?, actor? }.
 */
router.post('/evolution/proposals/:id/decision', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'post',
      `/api/v1/subagents/evolution/proposals/${encodeURIComponent(req.params.id)}/decision`,
      req.body
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'decide evolution proposal', error);
  }
});

/**
 * Harness Kernel — Ticket FSM (sin LLM).
 * Proxy interno hacia rust-autonomous-sidecar /api/v1/tickets*
 */
router.get('/tickets', async (_req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/api/v1/tickets');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'list harness tickets', error);
  }
});

router.post('/tickets', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/tickets', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'create harness ticket', error);
  }
});

router.get('/tickets/:id', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'get',
      `/api/v1/tickets/${encodeURIComponent(req.params.id)}`
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get harness ticket', error);
  }
});

router.post('/tickets/:id/approve', async (req, res) => {
  try {
    const response = await proxySubagentRequest(
      'post',
      `/api/v1/tickets/${encodeURIComponent(req.params.id)}/approve`,
      req.body
    );
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'approve harness ticket', error);
  }
});

export default router;

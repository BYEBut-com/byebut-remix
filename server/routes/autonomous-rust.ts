/**
 * Autonomous Sidecar Routes - Proxy to rust-autonomous-sidecar
 *
 * This file proxies requests to the Rust autonomous sidecar (port 8084)
 * for agent execution and task management.
 */

import { Router, Request, Response } from 'express';
import logger from '../services/logger.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { agentVcHeaders } from '../services/agentVc.js';
import { resolveAutonomousSidecarUrl } from '../services/activeSidecar.js';

const router = Router();

// Controles de agentes = internos (IDE / Control Center). Los GETs quedan
// autenticados porque el Pulso del sistema los consume read-only; toda
// mutación (POST/PUT/DELETE — execute, decisions, power, dataset, tasks)
// exige rol admin/owner verificado server-side.
router.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  return requireAdmin(req, res, next);
});

// Blue-green: el slot activo puede ser :9084 tras un rebuild — resolver
// por request vía .local-runtime/subagent-active.json (services/activeSidecar.ts).
// Antes era const estática :8084 → el panel y los executes caían en el
// standby silent y las métricas/ejecuciones no alimentaban el predictor.

// ─── Circuit breaker por upstream ──────────────────────────────────────
// Se abre tras 3 fallos consecutivos (red o 5xx) y deja pasar una prueba
// cada 30s (half-open). Evita que un sidecar caído cuelgue cada request.

const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_RESET_MS = 30_000;

interface CircuitState {
  failures: number;
  openedAt: number | null;
}

const circuits = new Map<string, CircuitState>();

function getCircuit(url: string): CircuitState {
  let c = circuits.get(url);
  if (!c) {
    c = { failures: 0, openedAt: null };
    circuits.set(url, c);
  }
  return c;
}

function isCircuitOpen(url: string): boolean {
  const c = getCircuit(url);
  if (c.openedAt == null) return false;
  if (Date.now() - c.openedAt >= CIRCUIT_RESET_MS) {
    // Half-open: permitir una request de prueba.
    c.openedAt = null;
    c.failures = 0;
    return false;
  }
  return true;
}

function recordCircuitSuccess(url: string) {
  circuits.delete(url);
}

function recordCircuitFailure(url: string) {
  const c = getCircuit(url);
  c.failures += 1;
  if (c.failures >= CIRCUIT_FAILURE_THRESHOLD) {
    c.openedAt = Date.now();
    logger.warn('Circuit breaker OPEN for upstream', { url, failures: c.failures });
  }
}

function circuitOpenResponse(res: Response) {
  res.status(503).json({
    error: 'Upstream sidecar circuit open — reintentando en breve',
    error_code: 'CIRCUIT_OPEN',
    retry_after_ms: CIRCUIT_RESET_MS,
  });
}

/**
 * Helper: Proxy request to Rust sidecar
 */
async function proxyToSidecar(path: string, req: Request, res: Response, method: string = 'GET') {
  const sidecarUrl = resolveAutonomousSidecarUrl();
  const url = `${sidecarUrl}${path}`;
  if (isCircuitOpen(sidecarUrl)) {
    circuitOpenResponse(res);
    return;
  }
  try {
    const options: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
        // SIDECAR_API_KEY se inyecta server-side: el sidecar la exige en
        // rutas protegidas y nunca debe viajar desde el browser.
        ...(process.env.SIDECAR_API_KEY && {
          'x-sidecar-key': process.env.SIDECAR_API_KEY,
        }),
        // AgentCredential VC para el gate agent_vc (:8084, scope subagents:execute).
        ...agentVcHeaders(),
        ...(req.headers.authorization && { Authorization: req.headers.authorization }),
      },
    };

    if (method !== 'GET' && req.body) {
      options.body = JSON.stringify(req.body);
    }

    const response = await fetch(url, options);
    const data = await response.json();

    if (response.status >= 500) {
      recordCircuitFailure(sidecarUrl);
    } else {
      recordCircuitSuccess(sidecarUrl);
    }
    res.status(response.status).json(data);
  } catch (error) {
    recordCircuitFailure(sidecarUrl);
    logger.error('Failed to proxy to rust-autonomous-sidecar', { error, path });
    res.status(502).json({ error: 'Autonomous sidecar unavailable' });
  }
}

// ============ HEALTH ============

/**
 * GET /api/v1/autonomous-rust/health
 * Health check for autonomous sidecar
 */
router.get('/health', async (req: Request, res: Response) => {
  await proxyToSidecar('/health', req, res);
});

/**
 * GET /api/v1/autonomous-rust/list
 * List all registered agents
 */
router.get('/list', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/autonomous/agents', req, res);
});

/**
 * GET /api/v1/autonomous-rust/capacity
 * Métricas observadas del event bus por agente, incluyendo agentes sin muestras.
 * `?repo=<tag>` scopea a un workspace (namespacing multi-repo).
 */
router.get('/capacity', async (req: Request, res: Response) => {
  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  await proxyToSidecar(`/api/v1/subagents/capacity${qs}`, req, res);
});

/**
 * GET /api/v1/autonomous-rust/capacity/export
 * Snapshot JSON del EventStats completo — restaurable tras restart.
 */
router.get('/capacity/export', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/capacity/export', req, res);
});

/**
 * POST /api/v1/autonomous-rust/capacity/restore
 * Restaura el EventStats desde un snapshot de /capacity/export.
 */
router.post('/capacity/restore', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/capacity/restore', req, res, 'POST');
});

/**
 * GET /api/v1/autonomous-rust/contracts
 * Contrato declarativo por agente (agent_contracts.rs): propósito,
 * inputs/outputs, límites, write_scope, fallback + stats vivas del bus.
 * Cada fila de /capacity también embebe `contract`.
 */
router.get('/contracts', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/contracts', req, res);
});

/**
 * POST /api/v1/autonomous-rust/smoke
 * Smoke probes de los agentes delegates_http (agent_contracts::SMOKE_PROBES):
 * ejecución mínima por agente en paralelo con timeout — diagnóstico vivo
 * del wiring agente→sidecar (detecta params no forwardeados, sidecars
 * caídos). Responde {total, passed, failed, results[]}.
 */
router.post('/smoke', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/smoke', req, res, 'POST');
});

/**
 * GET /api/v1/autonomous-rust/smoke/last
 * Último reporte del smoke runner (corrida manual o scheduler
 * BYEBUT_SMOKE_INTERVAL_SECS). 404 si nunca corrió.
 */
router.get('/smoke/last', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/smoke/last', req, res);
});

/**
 * GET /api/v1/autonomous-rust/missions
 * Lista las misiones versionadas en .agents/missions/*.json.
 */
router.get('/missions', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/missions', req, res);
});

/**
 * POST /api/v1/autonomous-rust/mission/:name
 * Ejecuta una misión versionada (mission_deducer): steps explícitos o
 * deducidos desde el goal de la misión. Body opcional:
 * {task_id, background, plan_only, auto_execute, deduce, step_parameters}.
 * `plan_only: true` devuelve la deducción sin ejecutar.
 */
router.post('/mission/:name', async (req: Request, res: Response) => {
  const name = encodeURIComponent(String(req.params.name || ''));
  await proxyToSidecar(`/api/v1/subagents/mission/${name}`, req, res, 'POST');
});

// ============ AGENT EXECUTION ============

/**
 * POST /api/v1/autonomous-rust/execute
 * Execute a task with a specific agent
 */
router.post('/execute', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/autonomous/execute', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/task
 * Submit a task for autonomous execution
 */
router.post('/task', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/autonomous/tasks', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/route
 * Route a task to the appropriate agent
 */
router.post('/route', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/autonomous/execute', req, res, 'POST');
});

// ============ AGENT-SPECIFIC ENDPOINTS ============

/**
 * POST /api/v1/autonomous-rust/agents/debt-tracker/analyze
 * DebtTrackerAgent: Analyze technical debt
 */
router.post('/agents/debt-tracker/analyze', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/autonomous/engine/diana/execute', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/agents/security/audit
 * SecurityAgent: Audit security
 */
router.post('/agents/security/audit', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/autonomous/engine/guardian/execute', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/agents/test/execute
 * TestExecutionAgent: Execute tests
 */
router.post('/agents/test/execute', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/autonomous/engine/omni-test/execute', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/agents/auto-repair/fix
 * AutoRepairAgent: Auto-repair issues
 */
router.post('/agents/auto-repair/fix', async (req: Request, res: Response) => {
  req.body = { agent_name: 'auto-repair', ...req.body };
  await proxyToSidecar('/api/v1/autonomous/execute', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/agents/planning/generate-plan
 * PlanningAgent: Generate strategic plan from high-level goal
 */
router.post('/agents/planning/generate-plan', async (req: Request, res: Response) => {
  req.body = { agent_name: 'planning', ...req.body };
  await proxyToSidecar('/api/v1/autonomous/execute', req, res, 'POST');
});

// ============ INNOVATION ENGINES ============

/**
 * POST /api/v1/autonomous-rust/engine/:engine/execute
 * Engines válidos: diana, spark, omni-test, nexus, chronos, guardian.
 * Mapea al subagente registrado correspondiente en el sidecar Rust.
 */
router.post('/engine/:engine/execute', async (req: Request, res: Response) => {
  await proxyToSidecar(
    `/api/v1/subagents/engine/${encodeURIComponent(String(req.params.engine))}/execute`,
    req,
    res,
    'POST'
  );
});

// ============ ASYNC AGENT TASKS ============
// Fire-and-forget: los agentes LLM tardan minutos en CPU. POST devuelve
// 202 + task_id; el frontend pollea GET /tasks/:taskId (o usa SSE futuro).

/**
 * POST /api/v1/autonomous-rust/tasks
 * Submit agent execution async → 202 {task_id, status:"running"}
 */
router.post('/tasks', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/tasks', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/engine/:engine/tasks
 * Engine async (diana, spark, omni-test, nexus, chronos, guardian)
 */
router.post('/engine/:engine/tasks', async (req: Request, res: Response) => {
  await proxyToSidecar(
    `/api/v1/subagents/engine/${encodeURIComponent(String(req.params.engine))}/tasks`,
    req,
    res,
    'POST'
  );
});

/**
 * GET /api/v1/autonomous-rust/tasks
 * Lista las tareas async recientes (últimas 50)
 */
router.get('/tasks', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/tasks', req, res);
});

/**
 * GET /api/v1/autonomous-rust/tasks/:taskId/stream
 * SSE proxy: reenvía el stream text/event-stream del sidecar sin buffer.
 * Necesita pipe crudo (fetch + ReadableStream), no el proxyToSidecar JSON.
 */
router.get('/tasks/:taskId/stream', async (req: Request, res: Response) => {
  const sidecarUrl = resolveAutonomousSidecarUrl();
  const url = `${sidecarUrl}/api/v1/subagents/tasks/${encodeURIComponent(String(req.params.taskId))}/stream`;
  if (isCircuitOpen(sidecarUrl)) {
    circuitOpenResponse(res);
    return;
  }
  try {
    const upstream = await fetch(url, {
      headers: {
        Accept: 'text/event-stream',
        ...(process.env.SIDECAR_API_KEY && {
          'x-sidecar-key': process.env.SIDECAR_API_KEY,
        }),
      },
    });

    if (!upstream.ok || !upstream.body) {
      if (upstream.status >= 500) recordCircuitFailure(sidecarUrl);
      else recordCircuitSuccess(sidecarUrl);
      const data = await upstream.json().catch(() => ({
        error: `Sidecar respondió ${upstream.status}`,
      }));
      res.status(upstream.status).json(data);
      return;
    }
    recordCircuitSuccess(sidecarUrl);

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    req.on('close', () => {
      reader.cancel().catch(() => {});
    });

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(decoder.decode(value, { stream: true }));
    }
    res.end();
  } catch (error) {
    recordCircuitFailure(sidecarUrl);
    logger.error('Failed to proxy SSE task stream', { error });
    if (!res.headersSent) {
      res.status(502).json({ error: 'Autonomous sidecar unavailable' });
    } else {
      res.end();
    }
  }
});

/**
 * GET /api/v1/autonomous-rust/tasks/:taskId
 * Poll de estado: running | completed | failed + response
 */
router.get('/tasks/:taskId', async (req: Request, res: Response) => {
  await proxyToSidecar(
    `/api/v1/subagents/tasks/${encodeURIComponent(String(req.params.taskId))}`,
    req,
    res
  );
});

/**
 * GET /api/v1/autonomous-rust/health/dependencies
 * Health agregado: Ollama + sidecars + dataset + agentes
 */
router.get('/health/dependencies', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/health/dependencies', req, res);
});

// ============ CANONICAL DATASET / SELF-TRAINING ============
// Proxy al sidecar Rust (:8084). Paths completos /api/v1/subagents/*.

/**
 * GET /api/v1/autonomous-rust/dataset
 * Estado del CanonicalDataset en memoria (examples, self_generated, fingerprint)
 */
router.get('/dataset', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/dataset', req, res);
});

/**
 * GET /api/v1/autonomous-rust/dataset/examples?limit=N
 * Últimos ejemplos self-generated del dataset canónico
 */
router.get('/dataset/examples', async (req: Request, res: Response) => {
  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  await proxyToSidecar(`/api/v1/subagents/dataset/examples${qs}`, req, res);
});

/**
 * POST /api/v1/autonomous-rust/dataset/examples
 * Self-training: persistir un ejemplo SFT validado (no simulado) al dataset canónico
 */
router.post('/dataset/examples', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/dataset/examples', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/reload-dataset
 * Recarga manual del CanonicalDataset en memoria
 */
router.post('/reload-dataset', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/reload-dataset', req, res, 'POST');
});

// ============ REPAIR APPROVALS ============
// Cola de aprobación humana para acciones de reparación de riesgo
// (process_control/destructive). Backed por repair_policy.rs en :8084.

/**
 * GET /api/v1/autonomous-rust/repair-approvals?status=pending|approved|denied|executed
 * Lista approvals de reparación (default: todas)
 */
router.get('/repair-approvals', async (req: Request, res: Response) => {
  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  await proxyToSidecar(`/api/v1/subagents/repair-approvals${qs}`, req, res);
});

/**
 * POST /api/v1/autonomous-rust/repair-approvals/:id/decision
 * Body: { decision: "approve"|"deny", decided_by?: string }
 * Approve → el sidecar re-ejecuta la acción automáticamente.
 */
router.post('/repair-approvals/:id/decision', async (req: Request, res: Response) => {
  await proxyToSidecar(
    `/api/v1/subagents/repair-approvals/${encodeURIComponent(String(req.params.id))}/decision`,
    req,
    res,
    'POST'
  );
});

// ============ GUARDIAN BRIEFING ============
// El "socio" del operador: briefing agregado del estado del sistema
// (approvals, event bus, reportes de agentes, checklist legal/token).
// El sidecar lo persiste en .agents/guardian/briefing-latest.json —
// el GET solo lee ese archivo, no ejecuta nada.

/**
 * GET /api/v1/autonomous-rust/guardian/briefing
 * Último briefing generado por GuardianBriefingAgent.
 */
router.get('/guardian/briefing', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/guardian/briefing', req, res);
});

/**
 * POST /api/v1/autonomous-rust/guardian/refresh
 * Genera un briefing nuevo on-demand (el agente es determinista y
 * rápido — solo lectura, no usa LLM).
 */
router.post('/guardian/refresh', async (req: Request, res: Response) => {
  req.body = {
    ...(req.body && typeof req.body === 'object' ? req.body : {}),
    // Forzar el agente aunque el caller mande otro agent_name.
    agent_name: 'GuardianBriefingAgent',
    task_type: 'guardian_briefing',
  };
  await proxyToSidecar('/api/v1/autonomous/execute', req, res, 'POST');
});

// ============ DUO ENGINE ============
// Par cooperativo proposer↔verifier (subagents/duo en :8084): el proposer
// propone/ejecuta, el verifier lo audita con tools deterministas primero
// (cargo check, tests, RAG) y recién después juzga. Debate acotado por
// max_rounds; toda la traza queda en .agents/data/duo/.

/**
 * POST /api/v1/autonomous-rust/duo
 * Ejecuta un dúo. Body: {task_id?, task_type?, task?, parameters{duo|pair...}}
 * o {pair: "<nombre>", task, ...}. Responde SubagentResult del
 * DuoOrchestrator con rounds[], verdict, converged, trace_path.
 */
router.post('/duo', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/duo', req, res, 'POST');
});

/**
 * GET /api/v1/autonomous-rust/duo/pairs
 * Lista los pares canónicos (DUO_PAIRS en agent_contracts.rs) con proposer,
 * verifiers, task_types y scope de cada lado.
 */
router.get('/duo/pairs', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/duo/pairs', req, res);
});

/**
 * GET /api/v1/autonomous-rust/duo/stats
 * Agregados de convergencia del Duo Engine (approve rate, por par,
 * por origen auto/opt-in) desde .agents/data/duo_traces.jsonl.
 */
router.get('/duo/stats', async (req: Request, res: Response) => {
  await proxyToSidecar('/api/v1/subagents/duo/stats', req, res);
});

/**
 * GET /api/v1/autonomous-rust/duo/trace/:id
 * Traza completa de una corrida de dúo (JSONL en .agents/data/duo/).
 */
router.get('/duo/trace/:id', async (req: Request, res: Response) => {
  await proxyToSidecar(
    `/api/v1/subagents/duo/trace/${encodeURIComponent(String(req.params.id))}`,
    req,
    res
  );
});

/**
 * GET /api/v1/autonomous-rust/duo/certificate/:id
 * Artefacto de auditoría verificable para cliente/producto: resume la traza
 * determinista del debate (proposer, verifiers, rondas, veredicto, objeciones).
 */
router.get('/duo/certificate/:id', async (req: Request, res: Response) => {
  const id = encodeURIComponent(String(req.params.id));
  const baseUrl = resolveAutonomousSidecarUrl();
  try {
    const upstream = await fetch(`${baseUrl}/api/v1/subagents/duo/trace/${id}`);
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        success: false,
        error: `No se pudo obtener la traza del dúo (${upstream.status})`,
      });
    }
    const trace = (await upstream.json()) as Record<string, unknown>;
    const rounds = Array.isArray(trace.rounds) ? trace.rounds : [];
    const certificate = {
      certificate_version: '1.0',
      task_id: trace.task_id ?? req.params.id,
      pair: trace.pair ?? trace.name ?? 'unknown',
      proposer: trace.proposer ?? null,
      verifiers: Array.isArray(trace.verifiers) ? trace.verifiers : [],
      rounds_run: trace.rounds_run ?? rounds.length,
      converged: Boolean(trace.converged),
      final_verdict: trace.final_verdict ?? 'unknown',
      warnings: Array.isArray(trace.warnings) ? trace.warnings : [],
      objections: Array.isArray(trace.objections) ? trace.objections : [],
      issued_at: new Date().toISOString(),
    };
    res.setHeader('X-Duo-Certificate', 'true');
    return res.json({ success: true, certificate });
  } catch (err) {
    return res.status(502).json({
      success: false,
      error: err instanceof Error ? err.message : 'Error consultando el sidecar de dúo',
    });
  }
});

// ============ EXECUTOR ============
// El executor/roadmap engine vive en _attic/ del sidecar (no está en el
// build) y no existen rutas upstream en :8084 — proxear devolvía 404.
// Se responde 501 honesto, misma convención que server/routes/subagents.ts.

const notImplemented = (res: Response, error_code: string, message: string) =>
  res.status(501).json({ success: false, error: message, error_code });

/**
 * POST /api/v1/autonomous-rust/executor/run-all-roadmaps
 */
router.post('/executor/run-all-roadmaps', (_req: Request, res: Response) => {
  notImplemented(
    res,
    'AUTONOMOUS_EXECUTOR_NOT_IMPLEMENTED',
    'Roadmap executor is not implemented by the Rust sidecar (engine in _attic).'
  );
});

/**
 * GET /api/v1/autonomous-rust/executor/metrics
 */
router.get('/executor/metrics', (_req: Request, res: Response) => {
  notImplemented(
    res,
    'SUBAGENT_EXECUTOR_METRICS_NOT_IMPLEMENTED',
    'Executor metrics are not implemented by the Rust sidecar.'
  );
});

/**
 * POST /api/v1/autonomous-rust/executor/:taskId/cancel
 */
router.post('/executor/:taskId/cancel', (req: Request, res: Response) => {
  res.status(501).json({
    success: false,
    task_id: String(req.params.taskId),
    error: 'Autonomous task cancellation is not implemented.',
    error_code: 'AUTONOMOUS_CANCELLATION_NOT_IMPLEMENTED',
  });
});

/**
 * GET /api/v1/autonomous-rust/state
 */
router.get('/state', (_req: Request, res: Response) => {
  notImplemented(
    res,
    'AUTONOMOUS_STATE_NOT_IMPLEMENTED',
    'Autonomous task state is not implemented by the Rust sidecar.'
  );
});

export default router;

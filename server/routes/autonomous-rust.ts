/**
 * Autonomous Sidecar Routes - Proxy to rust-autonomous-sidecar
 *
 * This file proxies requests to the Rust autonomous sidecar (port 8084)
 * for agent execution and task management.
 */

import { Router, Request, Response } from 'express';
import logger from '../services/logger.js';

const router = Router();

const RUST_AUTONOMOUS_SIDECAR_URL =
  process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://localhost:8084';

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
  const url = `${RUST_AUTONOMOUS_SIDECAR_URL}${path}`;
  if (isCircuitOpen(RUST_AUTONOMOUS_SIDECAR_URL)) {
    circuitOpenResponse(res);
    return;
  }
  try {
    const options: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(req.headers.authorization && { Authorization: req.headers.authorization }),
      },
    };

    if (method !== 'GET' && req.body) {
      options.body = JSON.stringify(req.body);
    }

    const response = await fetch(url, options);
    const data = await response.json();

    if (response.status >= 500) {
      recordCircuitFailure(RUST_AUTONOMOUS_SIDECAR_URL);
    } else {
      recordCircuitSuccess(RUST_AUTONOMOUS_SIDECAR_URL);
    }
    res.status(response.status).json(data);
  } catch (error) {
    recordCircuitFailure(RUST_AUTONOMOUS_SIDECAR_URL);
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
  await proxyToSidecar('/list', req, res);
});

// ============ AGENT EXECUTION ============

/**
 * POST /api/v1/autonomous-rust/execute
 * Execute a task with a specific agent
 */
router.post('/execute', async (req: Request, res: Response) => {
  await proxyToSidecar('/execute', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/task
 * Submit a task for autonomous execution
 */
router.post('/task', async (req: Request, res: Response) => {
  await proxyToSidecar('/task', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/route
 * Route a task to the appropriate agent
 */
router.post('/route', async (req: Request, res: Response) => {
  await proxyToSidecar('/route', req, res, 'POST');
});

// ============ AGENT-SPECIFIC ENDPOINTS ============

/**
 * POST /api/v1/autonomous-rust/agents/debt-tracker/analyze
 * DebtTrackerAgent: Analyze technical debt
 */
router.post('/agents/debt-tracker/analyze', async (req: Request, res: Response) => {
  await proxyToSidecar('/agents/debt-tracker/analyze', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/agents/security/audit
 * SecurityAgent: Audit security
 */
router.post('/agents/security/audit', async (req: Request, res: Response) => {
  await proxyToSidecar('/agents/security/audit', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/agents/test/execute
 * TestExecutionAgent: Execute tests
 */
router.post('/agents/test/execute', async (req: Request, res: Response) => {
  await proxyToSidecar('/agents/test/execute', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/agents/auto-repair/fix
 * AutoRepairAgent: Auto-repair issues
 */
router.post('/agents/auto-repair/fix', async (req: Request, res: Response) => {
  await proxyToSidecar('/agents/auto-repair/fix', req, res, 'POST');
});

/**
 * POST /api/v1/autonomous-rust/agents/planning/generate-plan
 * PlanningAgent: Generate strategic plan from high-level goal
 */
router.post('/agents/planning/generate-plan', async (req: Request, res: Response) => {
  await proxyToSidecar('/agents/planning/generate-plan', req, res, 'POST');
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
  const url = `${RUST_AUTONOMOUS_SIDECAR_URL}/api/v1/subagents/tasks/${encodeURIComponent(String(req.params.taskId))}/stream`;
  if (isCircuitOpen(RUST_AUTONOMOUS_SIDECAR_URL)) {
    circuitOpenResponse(res);
    return;
  }
  try {
    const upstream = await fetch(url, {
      headers: { Accept: 'text/event-stream' },
    });

    if (!upstream.ok || !upstream.body) {
      if (upstream.status >= 500) recordCircuitFailure(RUST_AUTONOMOUS_SIDECAR_URL);
      else recordCircuitSuccess(RUST_AUTONOMOUS_SIDECAR_URL);
      const data = await upstream.json().catch(() => ({
        error: `Sidecar respondió ${upstream.status}`,
      }));
      res.status(upstream.status).json(data);
      return;
    }
    recordCircuitSuccess(RUST_AUTONOMOUS_SIDECAR_URL);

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

    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(decoder.decode(value, { stream: true }));
    }
    res.end();
  } catch (error) {
    recordCircuitFailure(RUST_AUTONOMOUS_SIDECAR_URL);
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

// ============ EXECUTOR ============

/**
 * POST /api/v1/autonomous-rust/executor/run-all-roadmaps
 * Execute all roadmaps autonomously
 */
router.post('/executor/run-all-roadmaps', async (req: Request, res: Response) => {
  await proxyToSidecar('/executor/run-all-roadmaps', req, res, 'POST');
});

/**
 * GET /api/v1/autonomous-rust/executor/metrics
 * Get executor metrics
 */
router.get('/executor/metrics', async (req: Request, res: Response) => {
  await proxyToSidecar('/executor/metrics', req, res);
});

/**
 * POST /api/v1/autonomous-rust/executor/:taskId/cancel
 * Cancel a running task
 */
router.post('/executor/:taskId/cancel', async (req: Request, res: Response) => {
  await proxyToSidecar(`/executor/${req.params.taskId}/cancel`, req, res, 'POST');
});

/**
 * GET /api/v1/autonomous-rust/state
 * Get autonomous system state
 */
router.get('/state', async (req: Request, res: Response) => {
  await proxyToSidecar('/state', req, res);
});

export default router;

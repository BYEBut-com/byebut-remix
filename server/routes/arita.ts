/**
 * Arita Routes — orquestador-verificable del ecosistema (spec: docs/ARITA_SPEC.md).
 *
 * Arita no es un sidecar nuevo: es la capa que convierte al stack en un
 * "robot" medible. Expone:
 *
 *   GET  /api/v1/arita/status       — snapshot compuesto (sidecars + scoreboard + swarm)
 *   GET  /api/v1/arita/scoreboard   — último scoreboard.json del bench
 *   GET  /api/v1/arita/runs         — tail del log de ejecuciones (budget vs real)
 *   POST /api/v1/arita/bench        — dispara arita-bench.mjs async (quick|full)
 *   POST /api/v1/arita/goal         — dispatch con health-gate + medición de latencia
 *
 * Auth dual (mismo patrón que compass.ts):
 *   - x-sidecar-key (service) → GETs + POST /goal + POST /bench (scope agente)
 *   - JWT admin → todo
 *
 * Health-gate (principio 2 del spec): antes de delegar al orquestador :8084
 * se probean los sidecars requeridos por el task_type; si uno está caído la
 * ejecución aborta `degraded` en vez de seguir con datos stale.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, appendFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import axios from 'axios';
import { extractJWT, authenticateUser, requireAdmin } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { agentVcHeaders } from '../services/agentVc.js';
import {
  fetchLatestPulse,
  commitToBeacon,
  revealCommitment,
  listCommitments,
} from '../services/entropyBeacon.js';
import logger from '../services/logger.js';

const router = Router();

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ARITA_DATA = join(ROOT, '.agents', 'data', 'arita');
const SCOREBOARD_PATH = join(ARITA_DATA, 'scoreboard.json');
const RUNS_PATH = join(ARITA_DATA, 'runs.jsonl');
const BENCH_SCRIPT = join(ROOT, 'scripts', 'arita-bench.mjs');

const AUTONOMOUS_URL = process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084';
const PREDICTION_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';
const SIDECAR_KEY = process.env.SIDECAR_API_KEY?.trim() || '';

// Sidecars del stack — fuente de verdad de puertos: scripts/setup/dev.mjs
// (SIDECARS). Duplicado acá a propósito: el server no importa .mjs de setup.
// Si dev.mjs cambia un puerto, actualizar esta tabla (drift check: arita:bench
// reporta el mapa real medido, este mapa es el declarativo).
const SIDECAR_PORTS: Record<string, number> = {
  'byebut-sidecar': 8080,
  'rust-ws-server': 8085,
  'rust-media-sidecar': 8083,
  'rust-autonomous-sidecar': 8084,
  'rust-prediction-sidecar': 8087,
  'rust-sidecar-core': 8091,
  'rust-game-dev-sidecar': 8090,
  'rust-dev-core-gateway': 4040,
  'rust-llm-sidecar': 8092,
  'rust-tech-lead-sidecar': 8094,
};

// Dependencias por familia de task_type → sidecars que DEBEN estar vivos.
// Default: solo el orquestador. warn_only: se miden pero no bloquean.
const TASK_DEPS: Array<{ match: RegExp; required: string[]; warn?: string[] }> = [
  {
    match: /viab|predict|forecast|oracle/i,
    required: ['rust-autonomous-sidecar', 'rust-prediction-sidecar'],
  },
  { match: /research|web|fact|check/i, required: ['rust-autonomous-sidecar', 'byebut-sidecar'] },
  {
    match: /media|video|image|audio|stt|tts/i,
    required: ['rust-autonomous-sidecar', 'rust-media-sidecar', 'rust-llm-sidecar'],
  },
  {
    match: /game|unity|godot|asset/i,
    required: ['rust-autonomous-sidecar', 'rust-game-dev-sidecar'],
  },
  { match: /llm|chat|nlp|voice/i, required: ['rust-autonomous-sidecar', 'rust-llm-sidecar'] },
  { match: /.*/, required: ['rust-autonomous-sidecar'], warn: Object.keys(SIDECAR_PORTS) },
];

// Presupuesto default por familia (ms) — override con body.budget_ms.
// Números iniciales del baseline bench 2026-12-19 (agent p95 ≈ 4.4s);
// se calibran solos a medida que runs.jsonl acumula datos.
function defaultBudget(taskType: string): number {
  if (/duo|debate/i.test(taskType)) return 120_000;
  if (/pipeline|workflow|mission/i.test(taskType)) return 180_000;
  if (/generate|code|write|implement/i.test(taskType)) return 120_000;
  return 30_000;
}

// ---------- auth dual (patrón compass.ts) ----------

function isServiceKey(req: Request): boolean {
  const key = req.headers['x-sidecar-key'];
  if (!SIDECAR_KEY || typeof key !== 'string' || key.length === 0) return false;
  const a = createHash('sha256').update(key).digest();
  const b = createHash('sha256').update(SIDECAR_KEY).digest();
  return timingSafeEqual(a, b);
}

function serviceScopeOk(req: Request): boolean {
  if (req.method === 'GET') return true;
  // POST /goal, /bench y /entropy/*: dispatch de tareas, medición y
  // decisiones estocásticas certificadas — scope agente legítimo.
  return (
    req.method === 'POST' &&
    (req.path === '/goal' || req.path === '/bench' || req.path.startsWith('/entropy/'))
  );
}

const extractJWTmw = extractJWT();
const authenticateUserMw = authenticateUser();

function aritaAuth(req: Request, res: Response, next: NextFunction): void {
  if (isServiceKey(req)) {
    if (!serviceScopeOk(req)) {
      res.status(403).json({
        error: 'service key scope: GET + POST /goal + POST /bench + POST /entropy/* only',
      });
      return;
    }
    (req as AuthenticatedRequest).user = {
      id: 'byebut-sidecar',
      email: '',
      aud: 'service',
      role: 'service',
      app_metadata: { role: 'service' },
    };
    next();
    return;
  }
  extractJWTmw(req as AuthenticatedRequest, res, () => {
    authenticateUserMw(req as AuthenticatedRequest, res, (err?: unknown) => {
      if (err) return next(err as Error);
      requireAdmin(req, res, next);
    });
  });
}

router.use(aritaAuth);

// ---------- helpers ----------

function probeHealth(port: number, timeoutMs = 1200): Promise<{ ok: boolean; ms: number }> {
  return new Promise((resolveOk) => {
    const started = Date.now();
    const req = httpRequest(
      { host: '127.0.0.1', port, path: '/live', method: 'GET', timeout: timeoutMs },
      (res) => {
        res.resume();
        resolveOk({ ok: res.statusCode === 200, ms: Date.now() - started });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolveOk({ ok: false, ms: Date.now() - started });
    });
    req.on('error', () => resolveOk({ ok: false, ms: Date.now() - started }));
    req.end();
  });
}

async function healthSnapshot(): Promise<
  Record<string, { port: number; ok: boolean; ms: number }>
> {
  const entries = await Promise.all(
    Object.entries(SIDECAR_PORTS).map(
      async ([name, port]) => [name, { port, ...(await probeHealth(port)) }] as const
    )
  );
  return Object.fromEntries(entries);
}

function readJson(path: string): unknown | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function appendRun(record: Record<string, unknown>): void {
  try {
    if (!existsSync(ARITA_DATA)) mkdirSync(ARITA_DATA, { recursive: true });
    appendFileSync(RUNS_PATH, JSON.stringify(record) + '\n');
  } catch (e) {
    logger.warn('[arita] no se pudo registrar run', { error: String(e) });
  }
}

// ---------- endpoints ----------

/** GET /status — foto compuesta para dashboard/agentes. */
async function fetchOracleCalibration() {
  try {
    const resp = await axios.get(`${PREDICTION_URL}/api/v1/predictions/calibration`, {
      timeout: 2000,
      headers: SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : undefined,
    });
    const d = resp.data || {};
    const curve = Array.isArray(d.calibration_curve) ? d.calibration_curve : [];
    const total = curve.reduce((s: number, b: any) => s + (Number(b.count) || 0), 0);
    const ece =
      total > 0
        ? curve.reduce(
            (s: number, b: any) =>
              s +
              ((Number(b.count) || 0) / total) *
                Math.abs((Number(b.predicted_avg) || 0) - (Number(b.observed_freq) || 0)),
            0
          )
        : null;
    return {
      ok: true,
      brier_score: d.brier_score ?? null,
      ece: ece !== null ? Number(ece.toFixed(4)) : null,
      sample_count: d.sample_count ?? d.total_samples ?? null,
      drift_detected: d.drift_detected ?? null,
    };
  } catch {
    return null;
  }
}

router.get('/status', async (_req: Request, res: Response) => {
  const [health, scoreboard, oracle] = await Promise.all([
    healthSnapshot(),
    Promise.resolve(readJson(SCOREBOARD_PATH)),
    fetchOracleCalibration(),
  ]);
  const up = Object.values(health).filter((h) => h.ok).length;
  res.json({
    arita: 'online',
    timestamp: new Date().toISOString(),
    sidecars: { up, total: Object.keys(health).length, detail: health },
    oracle,
    scoreboard: scoreboard
      ? {
          timestamp: (scoreboard as any).timestamp,
          runs_per_probe: (scoreboard as any).runs_per_probe,
        }
      : null,
    spec: 'docs/ARITA_SPEC.md',
  });
});

/** GET /scoreboard — último resultado del bench (o 404 si nunca corrió). */
router.get('/scoreboard', (_req: Request, res: Response) => {
  const data = readJson(SCOREBOARD_PATH);
  if (!data)
    return res.status(404).json({ error: 'scoreboard no existe — corré npm run arita:bench' });
  res.json(data);
  return;
});

/** GET /runs — últimas N ejecuciones registradas (budget vs real). */
router.get('/runs', (req: Request, res: Response) => {
  const limit = Math.min(parseInt(String(req.query.limit ?? '100'), 10) || 100, 500);
  try {
    if (!existsSync(RUNS_PATH)) return res.json({ runs: [] });
    const lines = readFileSync(RUNS_PATH, 'utf8').trim().split('\n').filter(Boolean);
    const runs = lines
      .slice(-limit)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    res.json({ count: runs.length, runs });
  } catch (e) {
    res.status(500).json({ error: 'runs read failed' });
  }
  return;
});

/**
 * POST /bench — dispara el cronómetro. ?mode=quick para saltear el smoke.
 * Async: responde 202 y el scoreboard.json se actualiza al terminar
 * (~5s quick, ~60-120s full). Última corrida: scoreboard.timestamp.
 */
router.post('/bench', (req: Request, res: Response) => {
  const mode = req.query.mode === 'quick' || (req.body as any)?.quick ? 'quick' : 'full';
  const args = [BENCH_SCRIPT, ...(mode === 'quick' ? ['--quick'] : [])];
  try {
    const child = spawn(process.execPath, args, { cwd: ROOT, detached: true, stdio: 'ignore' });
    child.unref();
    res.status(202).json({
      status: 'bench_started',
      mode,
      pid: child.pid,
      scoreboard: '/api/v1/arita/scoreboard',
    });
  } catch (e) {
    res.status(500).json({ error: 'bench spawn failed', detail: String(e) });
  }
});

/**
 * POST /goal — ejecuta una tarea del swarm con health-gate + medición.
 *
 * Body: { task_type, agent_name?, parameters?, budget_ms?, task_id? }
 * Flujo:
 *   1. Health-gate: sidecars requeridos por la familia del task_type.
 *      Si alguno está down → 503 { degraded: true, down: [...] } y NO se
 *      ejecuta (Arita no sigue peleando sin cabeza).
 *   2. Dispatch a :8084 /api/v1/autonomous/execute con x-sidecar-key.
 *   3. Registra run en runs.jsonl: budget vs actual, health snapshot,
 *      success — la materia prima del "track record" de Arita.
 */
router.post('/goal', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, any>;
  const taskType = typeof body.task_type === 'string' ? body.task_type : null;
  if (!taskType || taskType.length > 100) {
    return res.status(400).json({ error: 'task_type requerido (string ≤100 chars)' });
  }

  // 1. Health-gate
  const depRule = TASK_DEPS.find((r) => r.match.test(taskType)) ?? TASK_DEPS[TASK_DEPS.length - 1]!;
  const health = await healthSnapshot();
  const downRequired = depRule.required.filter((n) => health[n] && !health[n].ok);
  if (downRequired.length) {
    appendRun({
      ts: new Date().toISOString(),
      task_type: taskType,
      agent_name: body.agent_name ?? null,
      status: 'degraded',
      reason: 'health_gate',
      down: downRequired,
      health: Object.fromEntries(Object.entries(health).filter(([, h]) => !h.ok)),
    });
    return res.status(503).json({
      degraded: true,
      error: 'health_gate: sidecars requeridos caídos',
      down: downRequired,
      hint: 'levantar con dev.mjs up o pm2 resurrect; ver docs/ARITA_SPEC.md §2.2',
    });
  }

  const budgetMs =
    typeof body.budget_ms === 'number' && body.budget_ms > 0
      ? Math.min(body.budget_ms, 600_000)
      : defaultBudget(taskType);

  // 2a. Entropy commit opcional: si el caller declara una decisión
  // estocástica (body.entropy_commit = {context, secret}), se ata al pulso
  // del beacon ANTES del dispatch y el commitment_id queda en el run log —
  // después se puede revelar y auditar que la decisión era impredecible.
  let entropyCommitmentId: string | null = null;
  const ec = body.entropy_commit as Record<string, any> | undefined;
  if (
    ec &&
    typeof ec.context === 'string' &&
    typeof ec.secret === 'string' &&
    ec.secret.length >= 16
  ) {
    try {
      const c = await commitToBeacon(ec.context.slice(0, 500), ec.secret);
      entropyCommitmentId = c.commitment_id;
    } catch (e) {
      logger.warn('[arita] entropy_commit falló (beacon caído) — se sigue sin él', {
        error: String(e),
      });
    }
  }

  // 2b. Dispatch al orquestador
  const started = Date.now();
  try {
    const upstream = await axios.post(
      `${AUTONOMOUS_URL}/api/v1/autonomous/execute`,
      {
        task_type: taskType,
        ...(body.agent_name ? { agent_name: body.agent_name } : {}),
        ...(body.task_id ? { task_id: body.task_id } : {}),
        parameters: {
          ...(body.parameters && typeof body.parameters === 'object' ? body.parameters : {}),
          arita_budget_ms: budgetMs,
        },
      },
      {
        timeout: budgetMs + 15_000,
        headers: {
          'Content-Type': 'application/json',
          ...(SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : {}),
          // AgentCredential VC — el gate agent_vc de :8084 exige x-agent-vc
          // en /execute cuando BYEBUT_AGENT_VC_MODE=enforce.
          ...agentVcHeaders(),
        },
      }
    );
    const wallMs = Date.now() - started;
    const ok = upstream.status >= 200 && upstream.status < 300;
    appendRun({
      ts: new Date().toISOString(),
      task_type: taskType,
      agent_name: body.agent_name ?? upstream.data?.agent ?? null,
      status: ok ? 'ok' : 'error',
      http_status: upstream.status,
      wall_ms: wallMs,
      budget_ms: budgetMs,
      over_budget: wallMs > budgetMs,
      degraded_warnings: (depRule.warn ?? []).filter((n) => health[n] && !health[n].ok),
      result_preview: JSON.stringify(upstream.data ?? {}).slice(0, 500),
      ...(entropyCommitmentId ? { entropy_commitment_id: entropyCommitmentId } : {}),
    });
    return res.status(upstream.status).json({
      ...(typeof upstream.data === 'object' && upstream.data
        ? upstream.data
        : { result: upstream.data }),
      arita: {
        wall_ms: wallMs,
        budget_ms: budgetMs,
        over_budget: wallMs > budgetMs,
        degraded_warnings: (depRule.warn ?? []).filter((n) => health[n] && !health[n].ok),
        ...(entropyCommitmentId ? { entropy_commitment_id: entropyCommitmentId } : {}),
      },
    });
  } catch (e: any) {
    const wallMs = Date.now() - started;
    const status = e?.response?.status ?? 502;
    appendRun({
      ts: new Date().toISOString(),
      task_type: taskType,
      agent_name: body.agent_name ?? null,
      status: 'error',
      http_status: status,
      wall_ms: wallMs,
      budget_ms: budgetMs,
      error: String(e?.message ?? e).slice(0, 300),
    });
    return res.status(status).json({
      error: 'arita_goal_failed',
      detail: String(e?.response?.data?.error ?? e?.message ?? e).slice(0, 300),
      arita: { wall_ms: wallMs, budget_ms: budgetMs },
    });
  }
});

// ---------- entropy beacon (azar certificado — spec principio 5) ----------

/** GET /entropy/latest — último pulso del beacon NIST en vivo. */
router.get('/entropy/latest', async (_req: Request, res: Response) => {
  try {
    const pulse = await fetchLatestPulse();
    res.json({ source: pulse.source, fetched_at: new Date().toISOString(), pulse });
  } catch (e) {
    res.status(502).json({ error: 'beacon_unreachable', detail: String(e).slice(0, 200) });
  }
});

/** GET /entropy/commitments — últimos commitments registrados. */
router.get('/entropy/commitments', (req: Request, res: Response) => {
  const limit = Math.min(parseInt(String(req.query.limit ?? '50'), 10) || 50, 200);
  const commitments = listCommitments(limit);
  res.json({ count: commitments.length, commitments });
});

/**
 * POST /entropy/commit — ata una decisión al próximo pulso del beacon.
 * Body: { context: string, secret: string }
 * Devuelve { commitment_id, commitment, beacon } — guardar commitment_id
 * y revelar después con POST /entropy/reveal { commitment_id, secret }.
 */
router.post('/entropy/commit', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, any>;
  const context = typeof body.context === 'string' ? body.context.slice(0, 500) : null;
  const secret = typeof body.secret === 'string' ? body.secret : null;
  if (!context || !secret || secret.length < 16) {
    return res.status(400).json({ error: 'context (≤500) y secret (≥16 chars) requeridos' });
  }
  try {
    const result = await commitToBeacon(context, secret);
    res.status(201).json(result);
  } catch (e) {
    res.status(502).json({ error: 'beacon_unreachable', detail: String(e).slice(0, 200) });
  }
  return;
});

/** POST /entropy/reveal — verifica un commitment revelando el secret. */
router.post('/entropy/reveal', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, any>;
  const commitmentId = typeof body.commitment_id === 'string' ? body.commitment_id : null;
  const secret = typeof body.secret === 'string' ? body.secret : null;
  if (!commitmentId || !secret) {
    return res.status(400).json({ error: 'commitment_id y secret requeridos' });
  }
  const result = revealCommitment(commitmentId, secret);
  if (!result.commitment) return res.status(404).json({ error: 'commitment_not_found' });
  res.json({ verified: result.verified, commitment: result.commitment });
  return;
});

export default router;

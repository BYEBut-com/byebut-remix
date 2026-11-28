/**
 * Speculative Execution Engine — ejecución especulativa REAL sobre el swarm.
 *
 * Qué hace (y qué NO hace, honestamente):
 * - FORK: despacha N candidatos en paralelo a `POST :8084/api/v1/subagents/execute`.
 *   Cada candidato es una ejecución real de agente (no una rama de datos).
 * - MEDICIÓN: wall_time_ms lo mide ESTE proceso (Date.now alrededor del await),
 *   no lo inventa el sidecar. También se conserva execution_time_ms reportado.
 * - COLLAPSE: entre las ramas exitosas elige por `fastest` (min wall_time) o
 *   `best` (confidence desc → wall_time asc). Si ninguna rama tiene éxito,
 *   status = 'all_failed' y no hay ganador — nunca se colapsa a una rama rota.
 * - EFÍMERO: los resultados de las ramas perdedoras se reemplazan por un
 *   preview truncado salvo `keep_loser_outputs: true`. El run completo vive
 *   en memoria (ring de MAX_RUNS) y se pierde al reiniciar el server — igual
 *   que las ramas de un CPU se podan al colapsar la wave function.
 *
 * Diferencia con rust-sidecar/modules/quantum_speculative_engine.rs: aquel
 * módulo guarda estados JSON con métricas estimadas por hash; este ejecuta
 * trabajo real y mide resultados reales.
 */

import axios, { AxiosError } from 'axios';
import crypto from 'crypto';

// ---------------------------------------------------------------------------
// Tipos públicos
// ---------------------------------------------------------------------------

export interface SpeculativeCandidate {
  /** Nombre de la rama (único dentro del run). Default: branch-N. */
  name?: string;
  /** Agente destino en el swarm. Opcional si task_type rutea solo. */
  agent_name?: string;
  /** task_type para routing del orchestrator. Hereda del request si falta. */
  task_type?: string;
  /** Parámetros del agente. Se mergean sobre `parameters` del request. */
  parameters?: Record<string, unknown>;
}

export interface SpeculativeRequest {
  /** task_type base (routing) cuando el candidato no declara el suyo. */
  task_type?: string;
  /** agent_name base cuando el candidato no declara el suyo. */
  agent_name?: string;
  /** Parámetros base; cada candidato los pisa con los suyos. */
  parameters?: Record<string, unknown>;
  /** Estrategias a competir. Mínimo 2 para que haya colapso real. */
  candidates: SpeculativeCandidate[];
  /** Criterio de colapso entre ramas exitosas. Default 'fastest'. */
  collapse?: 'fastest' | 'best';
  /** Timeout por rama en ms. Default 240000 (agentes LLM en CPU son lentos). */
  timeout_ms?: number;
  /** Si true, los perdedores conservan su `result` completo en la respuesta. */
  keep_loser_outputs?: boolean;
}

export interface SpeculativeBranchResult {
  branch_id: string;
  name: string;
  agent_name?: string;
  task_type: string;
  task_id: string;
  /** Reloj del engine (wall time real alrededor del await). */
  wall_time_ms: number;
  /** execution_time_ms reportado por el sidecar, si vino. */
  sidecar_time_ms?: number;
  http_status: number;
  success: boolean;
  /** true si esta rama fue la elegida en el collapse. */
  winner: boolean;
  /** true si la rama fue podada (perdedora). Los perdedores efímeros
   *  tienen `result` reemplazado por `result_preview`. */
  collapsed: boolean;
  result?: unknown;
  result_preview?: string;
  error?: string;
}

export interface SpeculativeRun {
  run_id: string;
  status: 'collapsed' | 'all_failed';
  collapse_mode: 'fastest' | 'best';
  candidates_count: number;
  /** Ganador (null si all_failed). */
  winner?: SpeculativeBranchResult;
  /** Todas las ramas, incluidas las podadas. */
  branches: SpeculativeBranchResult[];
  /** Métricas reales del fan-out. */
  metrics: {
    total_wall_ms: number;
    sum_branch_wall_ms: number;
    /** speedup = suma de tiempos / wall total. >1 significa paralelismo real. */
    measured_speedup: number;
    successful_branches: number;
    failed_branches: number;
  };
  created_at: string;
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function sidecarBaseUrl(): string {
  const url =
    process.env.RUST_AUTONOMOUS_SIDECAR_URL?.trim() ||
    process.env.RUST_AUTONOMOUS_SIDECAR_URL_2?.trim() ||
    'http://127.0.0.1:8084';
  return url.replace(/\/+$/, '');
}

function sidecarHeaders(): Record<string, string> {
  const key = process.env.SIDECAR_API_KEY?.trim();
  return key ? { 'x-sidecar-key': key } : {};
}

const DEFAULT_TIMEOUT_MS = 240_000;
const MAX_RUNS_KEPT = 25;
const RESULT_PREVIEW_BYTES = 2048;

// ---------------------------------------------------------------------------
// Run registry (en memoria — efímero por diseño)
// ---------------------------------------------------------------------------

const runs = new Map<string, SpeculativeRun>();
const runOrder: string[] = [];

function rememberRun(run: SpeculativeRun): void {
  runs.set(run.run_id, run);
  runOrder.push(run.run_id);
  while (runOrder.length > MAX_RUNS_KEPT) {
    const oldest = runOrder.shift();
    if (oldest) runs.delete(oldest);
  }
}

export function getRun(runId: string): SpeculativeRun | undefined {
  return runs.get(runId);
}

export function listRuns(): SpeculativeRun[] {
  return runOrder.map((id) => runs.get(id)).filter((r): r is SpeculativeRun => Boolean(r));
}

// ---------------------------------------------------------------------------
// Helpers de medición y ranking
// ---------------------------------------------------------------------------

function nowMs(): number {
  return Date.now();
}

function truncatePreview(value: unknown): string {
  let text: string;
  try {
    text = typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    text = String(value);
  }
  if (text === undefined) text = 'null';
  return text.length > RESULT_PREVIEW_BYTES
    ? `${text.slice(0, RESULT_PREVIEW_BYTES)}…[truncated]`
    : text;
}

function extractConfidence(result: unknown): number {
  if (result && typeof result === 'object') {
    const r = result as Record<string, unknown>;
    for (const key of ['confidence', 'score', 'quality']) {
      const v = r[key];
      if (typeof v === 'number' && Number.isFinite(v)) return v;
    }
  }
  return 0;
}

function pickWinner(
  branches: SpeculativeBranchResult[],
  mode: 'fastest' | 'best'
): SpeculativeBranchResult | null {
  const successful = branches.filter((b) => b.success);
  if (successful.length === 0) return null;

  const ranked = [...successful].sort((a, b) => {
    if (mode === 'best') {
      const ca = extractConfidence(a.result);
      const cb = extractConfidence(b.result);
      if (cb !== ca) return cb - ca;
    }
    return a.wall_time_ms - b.wall_time_ms;
  });
  return ranked[0] ?? null;
}

// ---------------------------------------------------------------------------
// Ejecución de una rama (un candidato = una ejecución real de agente)
// ---------------------------------------------------------------------------

async function runBranch(
  runId: string,
  index: number,
  candidate: SpeculativeCandidate,
  base: SpeculativeRequest,
  timeoutMs: number
): Promise<SpeculativeBranchResult> {
  const branchId = `branch-${index}`;
  const name = candidate.name ?? branchId;
  const agentName = candidate.agent_name ?? base.agent_name;
  const taskType = candidate.task_type ?? base.task_type ?? 'repo_inspect';
  const taskId = `spec-${runId}-${branchId}`;

  // Merge superficial: los parameters del candidato pisan los del request.
  const parameters = { ...(base.parameters ?? {}), ...(candidate.parameters ?? {}) };

  const body: Record<string, unknown> = {
    task_id: taskId,
    task_type: taskType,
    parameters,
  };
  if (agentName) body.agent_name = agentName;

  const started = nowMs();
  let httpStatus = 0;
  let payload: unknown = null;
  let transportError: string | undefined;

  try {
    const response = await axios.post(`${sidecarBaseUrl()}/api/v1/subagents/execute`, body, {
      timeout: timeoutMs,
      headers: { 'Content-Type': 'application/json', ...sidecarHeaders() },
    });
    httpStatus = response.status;
    payload = response.data;
  } catch (err) {
    if (err instanceof AxiosError && err.response) {
      httpStatus = err.response.status;
      payload = err.response.data;
    } else {
      transportError = err instanceof Error ? err.message : String(err);
    }
  }
  const wallTime = nowMs() - started;

  // Éxito = HTTP 2xx Y el payload no se declara fallido explícitamente.
  const payloadObj =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  const sidecarSaysOk =
    payloadObj !== null &&
    payloadObj.success !== false &&
    (payloadObj.error === undefined || payloadObj.error === null);
  const success = httpStatus >= 200 && httpStatus < 300 && sidecarSaysOk && !transportError;

  const sidecarTime =
    payloadObj && typeof payloadObj.execution_time_ms === 'number'
      ? payloadObj.execution_time_ms
      : undefined;

  const result = payloadObj ? (payloadObj.result ?? payloadObj) : payload;

  return {
    branch_id: branchId,
    name,
    agent_name: agentName,
    task_type: taskType,
    task_id: taskId,
    wall_time_ms: wallTime,
    sidecar_time_ms: sidecarTime,
    http_status: httpStatus,
    success,
    winner: false,
    collapsed: false,
    result,
    error: transportError ?? (success ? undefined : truncatePreview(payload ?? 'no response')),
  };
}

// ---------------------------------------------------------------------------
// API del engine
// ---------------------------------------------------------------------------

export async function executeSpeculative(req: SpeculativeRequest): Promise<SpeculativeRun> {
  if (!Array.isArray(req.candidates) || req.candidates.length < 2) {
    throw new Error('SPECULATIVE_REQUIRES_2_CANDIDATES');
  }
  if (req.candidates.length > 8) {
    throw new Error('SPECULATIVE_MAX_8_CANDIDATES');
  }

  const runId = crypto.randomUUID().slice(0, 8);
  const mode = req.collapse ?? 'fastest';
  const timeoutMs = req.timeout_ms ?? DEFAULT_TIMEOUT_MS;
  const started = nowMs();

  // FORK: todas las ramas arrancan en el mismo tick (paralelo real).
  const branchPromises = req.candidates.map((candidate, i) =>
    runBranch(runId, i, candidate, req, timeoutMs)
  );
  const settled = await Promise.all(branchPromises);
  const totalWall = nowMs() - started;

  const winner = pickWinner(settled, mode);
  const keepLosers = req.keep_loser_outputs === true;

  for (const branch of settled) {
    if (winner && branch.branch_id === winner.branch_id) {
      branch.winner = true;
      branch.collapsed = false;
    } else {
      branch.collapsed = true;
      branch.winner = false;
      if (!keepLosers && branch.result !== undefined) {
        branch.result_preview = truncatePreview(branch.result);
        delete branch.result;
      }
    }
  }

  const successful = settled.filter((b) => b.success).length;
  const sumWall = settled.reduce((acc, b) => acc + b.wall_time_ms, 0);

  const run: SpeculativeRun = {
    run_id: runId,
    status: winner ? 'collapsed' : 'all_failed',
    collapse_mode: mode,
    candidates_count: settled.length,
    winner: winner ?? undefined,
    branches: settled,
    metrics: {
      total_wall_ms: totalWall,
      sum_branch_wall_ms: sumWall,
      // Si las ramas corrieron en paralelo de verdad, sum >> total.
      measured_speedup:
        totalWall > 0 ? Math.round((sumWall / totalWall) * 100) / 100 : 0,
      successful_branches: successful,
      failed_branches: settled.length - successful,
    },
    created_at: new Date().toISOString(),
  };

  rememberRun(run);
  return run;
}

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
 * - EFÍMERO (en memoria): los resultados de las ramas perdedoras se
 *   reemplazan por un preview truncado salvo `keep_loser_outputs: true`.
 * - PERSISTENCIA: cada run final se appenda a
 *   `.agents/data/speculative_runs.jsonl` (últimas 500 líneas) — el
 *   histórico sobrevive reinicios; la memoria sigue siendo solo una
 *   ventana caliente de 25 runs para GET /runs.
 *
 * Diferencia con rust-sidecar/modules/quantum_speculative_engine.rs: aquel
 * módulo guarda estados JSON con métricas estimadas por hash; este ejecuta
 * trabajo real y mide resultados reales.
 */

import axios, { AxiosError } from 'axios';
import crypto from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import { agentVcHeaders } from './agentVc.js';
import { getActiveAutonomousSidecarUrl } from './activeSidecar.js';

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
  /** Criterio de colapso heurístico entre ramas exitosas. Default 'fastest'.
   *  Se usa siempre que judge !== 'llm', y como fallback del LLM-judge. */
  collapse?: 'fastest' | 'best';
  /** Quién elige el ganador entre ramas exitosas.
   *  - 'heuristic' (default): fastest/best por wall_time/confidence.
   *  - 'llm': llama al LLM sidecar (:8092) para que elija la mejor rama.
   *    Si el LLM no responde en timeout o no está configurado, cae al
   *    heurístico y el run queda marcado judge='heuristic_fallback'.
   *  Kill-switch global: BYEBUT_SPECULATIVE_JUDGE=off fuerza heurístico. */
  judge?: 'heuristic' | 'llm';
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
  /** Quién decidió el ganador: 'heuristic' | 'llm' | 'heuristic_fallback'. */
  judge?: 'heuristic' | 'llm' | 'heuristic_fallback';
  /** Detalle del judge cuando no fue el heurístico default (ej. error del LLM). */
  judge_detail?: string;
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
  // Blue-green: el slot activo puede ser :9084 tras un rebuild — el env
  // estático (:8084) apuntaría al standby silent.
  const envUrl = [
    process.env.RUST_AUTONOMOUS_SIDECAR_URL,
    process.env.RUST_AUTONOMOUS_SIDECAR_URL_2,
  ]
    .map((v) => v?.trim())
    .find((v): v is string => Boolean(v));
  const url = getActiveAutonomousSidecarUrl() ?? envUrl ?? 'http://127.0.0.1:8084';
  return url.replace(/\/+$/, '');
}

function sidecarHeaders(): Record<string, string> {
  const key = process.env.SIDECAR_API_KEY?.trim();
  return { ...(key ? { 'x-sidecar-key': key } : {}), ...agentVcHeaders() };
}

const DEFAULT_TIMEOUT_MS = 240_000;
const MAX_RUNS_KEPT = 25;
const RESULT_PREVIEW_BYTES = 2048;

// ---------------------------------------------------------------------------
// Persistencia — .agents/data/speculative_runs.jsonl (append-only)
// ---------------------------------------------------------------------------
//
// Cada run colapsado se appenda como una línea JSON. La memoria (ring de
// MAX_RUNS_KEPT) sigue siendo la vista caliente; el JSONL es el histórico
// durable que sobrevive reinicios del server. Retención: últimas
// MAX_PERSISTED_RUNS líneas — cuando el archivo supera COMPACT_THRESHOLD_BYTES
// se reescribe con la cola (los runs son admin-only y raros, el costo es
// despreciable). Override de path para tests: BYEBUT_SPECULATIVE_RUNS_FILE.

const MAX_PERSISTED_RUNS = 500;
const COMPACT_THRESHOLD_BYTES = 4 * 1024 * 1024;

function repoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, '.agents', 'data'))) return cwd;
  const parent = path.dirname(cwd);
  if (fs.existsSync(path.join(parent, '.agents', 'data'))) return parent;
  return cwd;
}

function runsFilePath(): string {
  const override = process.env.BYEBUT_SPECULATIVE_RUNS_FILE?.trim();
  if (override) return override;
  return path.join(repoRoot(), '.agents', 'data', 'speculative_runs.jsonl');
}

/** Append best-effort: un fallo de disco NUNCA rompe un run ya colapsado. */
function persistRun(run: SpeculativeRun): void {
  try {
    const file = runsFilePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // Compactación perezosa: si el archivo creció demasiado, reescribir
    // solo con las últimas MAX_PERSISTED_RUNS líneas.
    try {
      const size = fs.statSync(file).size;
      if (size > COMPACT_THRESHOLD_BYTES) {
        const lines = fs
          .readFileSync(file, 'utf8')
          .split('\n')
          .filter((l) => l.trim().length > 0);
        const tail = lines.slice(-MAX_PERSISTED_RUNS);
        fs.writeFileSync(file, tail.map((l) => `${l}\n`).join(''));
      }
    } catch {
      /* archivo inexistente o ilegible → append normal */
    }
    fs.appendFileSync(file, `${JSON.stringify(run)}\n`, 'utf8');
  } catch (err) {
    // Sin logger acá para no acoplar el módulo; el run sigue en memoria.
    console.warn('[speculativeExecutor] persistRun failed (non-fatal):', err);
  }
}

function* iterDiskRuns(): Generator<SpeculativeRun> {
  let raw: string;
  try {
    raw = fs.readFileSync(runsFilePath(), 'utf8');
  } catch {
    return;
  }
  const lines = raw.split('\n');
  // Recorrer de más nuevo a más viejo: getRun/find corta en el primer match.
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line || !line.trim()) continue;
    try {
      const parsed = JSON.parse(line) as SpeculativeRun;
      if (parsed && typeof parsed.run_id === 'string') yield parsed;
    } catch {
      /* línea corrupta — se saltea */
    }
  }
}

// ---------------------------------------------------------------------------
// Run registry (memoria caliente + histórico JSONL en disco)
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
  persistRun(run);
}

export function getRun(runId: string): SpeculativeRun | undefined {
  const inMemory = runs.get(runId);
  if (inMemory) return inMemory;
  // Histórico: el ring de memoria solo guarda 25 — el JSONL tiene hasta 500.
  for (const run of iterDiskRuns()) {
    if (run.run_id === runId) return run;
  }
  return undefined;
}

export function listRuns(): SpeculativeRun[] {
  // Merge memoria + disco deduplicado por run_id (memoria gana: es el objeto
  // vivo; el JSONL es una copia serializada del mismo run).
  const merged = new Map<string, SpeculativeRun>();
  for (const run of iterDiskRuns()) merged.set(run.run_id, run);
  for (const id of runOrder) {
    const run = runs.get(id);
    if (run) merged.set(run.run_id, run);
  }
  // Orden de inserción (created_at asc) — mismo contrato que antes.
  return [...merged.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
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
// LLM-judge — elegir el ganador entre ramas exitosas vía rust-llm-sidecar
// ---------------------------------------------------------------------------
//
// Endpoint: POST {BYEBUT_LLM_URL}/api/chat (protocolo Ollama — el sidecar
// :8092 lo expone y rutea a providers remotos Groq/Gemini, ver
// docs/LLM_ROUTING.md). Modelo: BYEBUT_SPECULATIVE_JUDGE_MODEL
// (default gemini-flash-lite-latest — clasificación trivial, el más barato).
// Auth: si BYEBUT_LLM_API_KEY está seteada se manda como x-api-key
// (BYEBUT_LLM_API_KEYS del sidecar habilita auth; sin key configurada allá
// el sidecar acepta anonymous).
// Kill-switch: BYEBUT_SPECULATIVE_JUDGE=off → nunca llama al LLM.
// Timeout: BYEBUT_SPECULATIVE_JUDGE_TIMEOUT_MS (default 15000).

function llmJudgeEnabled(): boolean {
  return process.env.BYEBUT_SPECULATIVE_JUDGE?.trim().toLowerCase() !== 'off';
}

function llmBaseUrl(): string {
  const url =
    process.env.BYEBUT_LLM_URL?.trim() ||
    process.env.BYEBUT_OLLAMA_URL?.trim() ||
    `http://127.0.0.1:${process.env.BYEBUT_LLM_SIDECAR_PORT?.trim() || '8092'}`;
  return url.replace(/\/+$/, '');
}

const JUDGE_TIMEOUT_MS = () => Number(process.env.BYEBUT_SPECULATIVE_JUDGE_TIMEOUT_MS) || 15_000;
const JUDGE_MODEL = () =>
  process.env.BYEBUT_SPECULATIVE_JUDGE_MODEL?.trim() || 'gemini-flash-lite-latest';
const JUDGE_MAX_PREVIEW = 600;

/** Extrae el contenido del mensaje assistant de la respuesta /api/chat. */
function extractChatContent(payload: unknown): string {
  if (payload && typeof payload === 'object') {
    const p = payload as Record<string, unknown>;
    const msg = p.message as Record<string, unknown> | undefined;
    if (msg && typeof msg.content === 'string') return msg.content;
    // Shape OpenAI-compatible por las dudas.
    const choices = p.choices as Array<Record<string, unknown>> | undefined;
    const delta = choices?.[0]?.message as Record<string, unknown> | undefined;
    if (delta && typeof delta.content === 'string') return delta.content;
  }
  return '';
}

/**
 * Pide al LLM que elija el ganador. Devuelve el `name` de la rama elegida.
 * Lanza error si el LLM no responde, devuelve basura o elige una rama que
 * no está entre las exitosas — el caller cae al heurístico.
 */
async function llmPickWinner(
  branches: SpeculativeBranchResult[]
): Promise<{ name: string; raw: string }> {
  const candidates = branches.map((b, i) => ({
    index: i,
    name: b.name,
    agent_name: b.agent_name ?? null,
    task_type: b.task_type,
    wall_time_ms: b.wall_time_ms,
    confidence: extractConfidence(b.result),
    result_preview: truncatePreview(b.result).slice(0, JUDGE_MAX_PREVIEW),
  }));

  const prompt = [
    'Sos un juez de ejecución especulativa. Varias ramas del mismo task corrieron',
    'en paralelo y todas tuvieron éxito. Elegí la MEJOR según corrección,',
    'completitud y calidad del resultado (no solo velocidad).',
    '',
    'Ramas:',
    JSON.stringify(candidates, null, 1),
    '',
    'Respondé SOLO con JSON válido: {"winner": "<name>"} usando el campo name',
    'exacto de la rama elegida. Sin texto adicional.',
  ].join('\n');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = process.env.BYEBUT_LLM_API_KEY?.trim();
  if (apiKey) headers['x-api-key'] = apiKey;

  const response = await axios.post(
    `${llmBaseUrl()}/api/chat`,
    {
      model: JUDGE_MODEL(),
      messages: [{ role: 'user', content: prompt }],
      stream: false,
      task_type: 'classification',
    },
    { timeout: JUDGE_TIMEOUT_MS(), headers }
  );

  const content = extractChatContent(response.data);
  if (!content) throw new Error('LLM judge returned empty content');

  // Parseo tolerante: el modelo puede envolver el JSON en texto o markdown.
  const jsonMatch = content.match(/\{[^{}]*"winner"[^{}]*\}/s);
  let winnerName: string | undefined;
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { winner?: unknown };
      if (typeof parsed.winner === 'string') winnerName = parsed.winner;
    } catch {
      /* sigue al fallback por nombre suelto */
    }
  }
  if (!winnerName) {
    // Último recurso: ¿el content es literalmente el name de una rama?
    const trimmed = content.trim().replace(/^["'`]+|["'`]+$/g, '');
    if (branches.some((b) => b.name === trimmed)) winnerName = trimmed;
  }
  if (!winnerName) {
    throw new Error(`LLM judge output not parseable: ${content.slice(0, 120)}`);
  }

  const chosen = branches.find((b) => b.name === winnerName);
  if (!chosen) {
    throw new Error(`LLM judge chose unknown branch: ${winnerName}`);
  }
  return { name: chosen.name, raw: content.slice(0, 500) };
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

  const successfulBranches = settled.filter((b) => b.success);
  const keepLosers = req.keep_loser_outputs === true;

  // ── COLLAPSE ────────────────────────────────────────────────────────────
  // judge='llm' con >1 éxito → el LLM sidecar elige; cualquier falla del
  // judge (timeout, sin configurar, output inválido) cae al heurístico con
  // judge='heuristic_fallback' — nunca se rompe el run por el juez.
  let judge: SpeculativeRun['judge'] = 'heuristic';
  let judgeDetail: string | undefined;
  let winner: SpeculativeBranchResult | null = null;

  if (req.judge === 'llm' && successfulBranches.length > 1 && llmJudgeEnabled()) {
    try {
      const picked = await llmPickWinner(successfulBranches);
      winner = successfulBranches.find((b) => b.name === picked.name) ?? null;
      judge = 'llm';
      judgeDetail = `llm chose '${picked.name}'`;
    } catch (err) {
      judge = 'heuristic_fallback';
      judgeDetail = `llm judge failed: ${err instanceof Error ? err.message : String(err)}`;
      winner = pickWinner(settled, mode);
    }
  } else {
    if (req.judge === 'llm' && !llmJudgeEnabled()) {
      judgeDetail = 'BYEBUT_SPECULATIVE_JUDGE=off';
    } else if (req.judge === 'llm' && successfulBranches.length <= 1) {
      judgeDetail = 'single successful branch — no judge needed';
    }
    winner = pickWinner(settled, mode);
  }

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
    judge,
    ...(judgeDetail ? { judge_detail: judgeDetail } : {}),
    candidates_count: settled.length,
    winner: winner ?? undefined,
    branches: settled,
    metrics: {
      total_wall_ms: totalWall,
      sum_branch_wall_ms: sumWall,
      // Si las ramas corrieron en paralelo de verdad, sum >> total.
      measured_speedup: totalWall > 0 ? Math.round((sumWall / totalWall) * 100) / 100 : 0,
      successful_branches: successful,
      failed_branches: settled.length - successful,
    },
    created_at: new Date().toISOString(),
  };

  rememberRun(run);
  return run;
}

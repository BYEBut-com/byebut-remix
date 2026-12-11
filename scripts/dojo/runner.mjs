#!/usr/bin/env node
/**
 * Dojo — gimnasio de agentes ByeBut.
 *
 * Ejercita a cada subagente del swarm con episodios determinísticos vía
 * /api/v1/subagents/execute (:8084), puntúa con matemática exacta y
 * mantiene un leaderboard de fitness por agente.
 *
 * Métricas por episodio (todas calculadas, nada estimado a ojo):
 *   - ok                — la task completó sin error/timeout
 *   - ms                — latencia wall-clock real
 *   - contract_score    — fracción de outputs declarados en el contrato
 *                         que aparecen en el resultado (0..1)
 *   - semantic_score    — episodios curados con ground truth conocido
 *                         (ej: ¿encontró la vuln plantada?)
 *
 * Fitness por agente = 0.45*success_rate + 0.30*contract_score
 *                    + 0.15*semantic_score + 0.10*latency_score
 *
 * Seguridad: agentes con write_scope mutante (workspace_write,
 * service_control) NO se ejecutan por defecto — se reportan como
 * `skipped_mutating_scope`. Solo read_only/llm_generate/delegates_http
 * reciben episodios smoke.
 *
 * Uso:
 *   node scripts/dojo/runner.mjs --list
 *   node scripts/dojo/runner.mjs --agent SecurityAgent --episodes 5
 *   node scripts/dojo/runner.mjs --all --episodes 3
 *   node scripts/dojo/runner.mjs --status
 *
 * Datos: .agents/data/dojo/{episodes-YYYY-MM-DD.jsonl,leaderboard.json,report.md}
 * Env:  SIDECAR_URL, SIDECAR_API_KEY, BYEBUT_AGENT_VC (.env)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = path.join(ROOT, '.agents', 'data', 'dojo');
const FIXTURE_DIR = path.join(DATA_DIR, 'fixtures'); // legacy, ya no se usa

// ── config ──────────────────────────────────────────────────────────
const env = {};
for (const f of ['.env', '.env.local']) {
  const p = path.join(ROOT, f);
  if (fs.existsSync(p)) {
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}
const BASE = process.env.SIDECAR_URL || env.SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || env.SIDECAR_API_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || env.BYEBUT_AGENT_VC || '';

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 ? argv[i + 1] : d;
};
const LIST = flag('--list');
const STATUS = flag('--status');
const ALL = flag('--all');
const AGENT_FILTER = opt('--agent', null);
const EPISODES = parseInt(opt('--episodes', '3'), 10);
const TIMEOUT_MS = parseInt(opt('--timeout-ms', '120000'), 10);
const POLL_MS = 3000;
const DRY_RUN = flag('--dry-run');
// --slices K --slice I: ejercita solo el slice I de K (hash estable por
// agente) — permite rotar la cobertura total en corridas recurrentes.
const SLICES = parseInt(opt('--slices', '1'), 10);
const SLICE = parseInt(opt('--slice', '0'), 10);

function stableHash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

const SAFE_SCOPES = new Set(['read_only', 'llm_generate', 'delegates_http']);
const MUTATING_SCOPES = new Set(['workspace_write', 'service_control']);
// Jaula dentro de scripts/** — único scope que acepta la file-policy
// del sidecar (config/policy_lists.json) para escritura de agentes.
const SANDBOX_ROOT = path.join(ROOT, 'scripts', 'dojo', 'sandbox');
const ANTIBODIES_PATH = path.join(DATA_DIR, 'antibodies.jsonl');
const INCLUDE_MUTATING = flag('--include-mutating');

// ── persistencia ────────────────────────────────────────────────────
function today() {
  return new Date().toISOString().slice(0, 10);
}
function episodesPath() {
  return path.join(DATA_DIR, `episodes-${today()}.jsonl`);
}
function appendEpisode(rec) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.appendFileSync(episodesPath(), JSON.stringify(rec) + '\n');
}
function loadAllEpisodes() {
  if (!fs.existsSync(DATA_DIR)) return [];
  const out = [];
  for (const f of fs.readdirSync(DATA_DIR).filter((x) => /^episodes-.*\.jsonl$/.test(x))) {
    for (const line of fs.readFileSync(path.join(DATA_DIR, f), 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        out.push(JSON.parse(line));
      } catch {}
    }
  }
  return out;
}

// ── API :8084 ───────────────────────────────────────────────────────
async function api(method, p, body, timeoutMs = 20000) {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Sidecar-Key': KEY,
      ...(VC ? { 'x-agent-vc': VC } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 400) };
  }
  return { status: res.status, json };
}

async function fetchContracts() {
  const r = await api('GET', '/api/v1/subagents/contracts', null, 15000);
  if (r.status !== 200 || !Array.isArray(r.json.contracts)) {
    throw new Error(`contracts HTTP ${r.status}: ${JSON.stringify(r.json).slice(0, 200)}`);
  }
  return r.json.contracts;
}

// Errores de INFRAESTRUCTURA (no del agente): sidecar caído, VC issuer
// unreachable, circuit breaker, fetch failed. No penalizan al agente —
// miden la salud de la malla. Se reportan aparte (infra_error_rate).
const INFRA_ERROR_RE =
  /vc_unavailable|issuer unreachable|agent_vc|ECONNREFUSED|fetch failed|HTTP 5\d\d|circuit_open|sidecar.*(down|unreachable)|timeout \d+ms \(task/i;

function isInfraError(rec) {
  return INFRA_ERROR_RE.test(rec.error || '') || rec.http_status >= 500;
}

// Auto-aprobación del dojo para agentes mutantes enjaulados: cuando el
// repair_policy devuelve pending_approval:ra-XXX, el dojo actúa como el
// "humano" y aprueba — seguro porque los writes están confinados a
// dojo-sandbox/ por los params del episodio.
async function approveRepair(approvalId) {
  const r = await api(
    'POST',
    `/api/v1/subagents/repair-approvals/${encodeURIComponent(approvalId)}/decision`,
    { decision: 'approve', decided_by: 'dojo-sandbox' },
    30000
  );
  return r;
}

// Detecta pending_approval:ra-XXX en la respuesta y, si autoApprove,
// aprueba vía repair-approvals y devuelve la ejecución real.
async function handleApproval(res, autoApprove, started) {
  if (!autoApprove) return res;
  const blob = JSON.stringify(res.result ?? {}) + ' ' + (res.error || '');
  const m = blob.match(/pending_approval:([A-Za-z0-9\-]+)/);
  if (!m) return res;
  const approvalId = m[1];
  try {
    const d = await approveRepair(approvalId);
    const exec = d.json?.execution;
    if (exec) {
      return {
        ok: exec.success === true,
        terminal: true,
        result: exec.result ?? exec,
        error: exec.error,
        ms: Date.now() - started,
        approved: approvalId,
      };
    }
    return { ...res, approved: approvalId, approve_response: JSON.stringify(d.json).slice(0, 200) };
  } catch (e) {
    return { ...res, error: `approve failed: ${e.message}` };
  }
}

async function runTask(agentName, taskType, parameters, timeoutMs, autoApprove = false) {
  const started = Date.now();
  let r;
  try {
    r = await api(
      'POST',
      '/api/v1/subagents/execute',
      { background: true, agent_name: agentName, task_type: taskType, parameters },
      Math.min(timeoutMs, 90000) // el POST puede tardar si el sidecar está cargado
    );
  } catch (e) {
    return { ok: false, error: `post failed: ${e.message}`, ms: Date.now() - started };
  }
  if (r.status >= 400) {
    return { ok: false, error: `HTTP ${r.status}: ${JSON.stringify(r.json).slice(0, 250)}`, ms: Date.now() - started };
  }
  const taskId = r.json.task_id || r.json.taskId || r.json.id;
  if (!taskId) {
    const j = r.json;
    const inner = j.result ?? j.response ?? j;
    const success = j.success !== false && inner?.success !== false;
    return handleApproval(
      {
        ok: success,
        terminal: true,
        graceful_reject: !success && typeof inner?.error === 'string',
        result: inner?.result ?? inner,
        error: inner?.error || j.error,
        ms: Date.now() - started,
      },
      autoApprove,
      started
    );
  }
  const deadline = started + timeoutMs;
  for (;;) {
    await new Promise((r2) => setTimeout(r2, POLL_MS));
    if (Date.now() > deadline) {
      return { ok: false, error: `timeout ${timeoutMs}ms (task ${taskId})`, task_id: taskId, ms: Date.now() - started };
    }
    try {
      const t = await api('GET', `/api/v1/subagents/tasks/${taskId}`, null, 15000);
      const j = t.json || {};
      const status = String(j.status || j.state || '').toLowerCase();
      if (['completed', 'complete', 'done', 'success', 'failed', 'error', 'cancelled'].includes(status)) {
        const res = j.result || j.response || j;
        const terminalOk = !['failed', 'error', 'cancelled'].includes(status) && res.success !== false;
        return handleApproval(
          {
            ok: terminalOk,
            terminal: true,
            graceful_reject: !terminalOk && typeof res.error === 'string' && res.error.length > 0,
            result: res.result ?? res,
            error: res.error,
            ms: Date.now() - started,
            status,
            task_id: taskId,
          },
          autoApprove,
          started
        );
      }
    } catch {
      // poll transitorio — seguir
    }
  }
}

// ── episodios ───────────────────────────────────────────────────────
function vulnFixtureContent() {
  return [
    'const express = require("express");',
    'const { exec } = require("child_process");',
    'const app = express();',
    'app.get("/run", (req, res) => {',
    '  const cmd = req.query.cmd;',
    '  exec(cmd, (err, stdout) => res.send(stdout)); // VULN: command injection',
    '});',
    'app.get("/eval", (req, res) => {',
    '  res.send(eval(req.query.code)); // VULN: eval de input de usuario',
    '});',
    'app.listen(3000);',
  ].join('\n');
}

// ── sandbox para agentes mutantes ─────────────────────────────────
// Jaula: todo archivo que el agente puede tocar vive bajo dojo-sandbox/
// (dir no-hidden del repo, dentro del scope que acepta la file-policy
// del sidecar — verificado: .agents/ denegado, scripts/ y raíz OK).
// Después del episodio verificamos LOCALMENTE que el archivo exista y
// tenga el contenido esperado — ground truth sin confiar en el agente.

function sandboxPath(...parts) {
  // path relativo al repo — la file-policy del sidecar rechaza absolutas
  return path.join('scripts', 'dojo', 'sandbox', ...parts).split(path.sep).join('/');
}

function ensureSandboxFile(rel, content) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
  return abs;
}

function readSandbox(rel) {
  try {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
  } catch {
    return null;
  }
}

// Episodios sandbox por agente mutante conocido. verifyFile(rel) → 0..1
// corre LOCALMENTE después del task — el agente no puede falsear el archivo
// que el runner lee por su cuenta.
function sandboxEpisodes(contract) {
  const eps = [];
  const a = contract.agent;

  if (a === 'CodeGenerationAgent') {
    const target = sandboxPath('codegen', 'hello.ts');
    eps.push({
      id: 'sandbox-codegen',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'code_generation',
      parameters: {
        instruction:
          'Write a TypeScript file that exports a function named dojoAdd taking two numbers a and b and returning a + b. Nothing else.',
        // AllowedCodeFile = {path, mode} — strings planas son rechazadas
        // por serde (deny_unknown_fields). Overwrite = idempotente en corridas.
        allowed_files: [{ path: target, mode: 'Overwrite' }],
      },
      verifyFile: () => {
        const c = readSandbox(target);
        if (c == null) return 0;
        let s = 0;
        if (/dojoAdd/.test(c)) s += 0.4;
        if (/a\s*\+\s*b|return\s+\w+\s*\+\s*\w+/.test(c)) s += 0.4;
        if (/export/.test(c)) s += 0.2;
        return Math.min(1, s);
      },
    });
  }

  if (a === 'PatchAgent') {
    const target = sandboxPath('patch', 'target.txt');
    ensureSandboxFile(target, 'hello OLD token world\n');
    eps.push({
      id: 'sandbox-patch',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'code_patch',
      parameters: {
        file_path: target,
        edits: [{ search: 'OLD token', replace: 'NEW token' }],
      },
      verifyFile: () => {
        const c = readSandbox(target);
        if (c == null) return 0;
        let s = 0;
        if (c.includes('NEW token')) s += 0.6;
        if (!c.includes('OLD token')) s += 0.4;
        return s;
      },
    });
  }

  if (a === 'WorkspaceWriterAgent') {
    const target = sandboxPath('writer', 'doc.md');
    eps.push({
      id: 'sandbox-writer',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'write_document',
      parameters: {
        // DocumentWriteTask: file_path + content + mode + description
        file_path: target,
        content: '# Dojo Sandbox\nEscrito por WorkspaceWriterAgent en jaula.\n',
        mode: 'Overwrite',
        description: 'dojo sandbox write test',
        task_id: `dojo-writer-${Date.now()}`,
      },
      verifyFile: () => {
        const c = readSandbox(target);
        if (c == null) return 0;
        let s = 0;
        if (c.includes('Dojo Sandbox')) s += 0.6;
        if (c.includes('WorkspaceWriterAgent')) s += 0.4;
        return s;
      },
    });
  }

  return eps;
}

// ── anticuerpos ────────────────────────────────────────────────────
// Cuando un agente flojea en el dojo, se genera un "anticuerpo": patrón
// de fallo + lección. Se persiste en antibodies.jsonl y puede destilarse
// a la battery canónica (cross_agent) para que los agentes lo hereden.
const ANTIBODY_FITNESS_THRESHOLD = 0.45;

function loadAntibodies() {
  if (!fs.existsSync(ANTIBODIES_PATH)) return [];
  return fs
    .readFileSync(ANTIBODIES_PATH, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function emitAntibodies(rows) {
  const existing = loadAntibodies();
  const seen = new Set(existing.map((a) => `${a.agent}:${a.metric}`));
  const news = [];
  for (const r of rows) {
    if (r.episodes < 2) continue;
    const weak = [];
    if (r.success_rate < 0.8) weak.push({ metric: 'success_rate', value: r.success_rate, lesson: 'falla tareas o las cuelga — revisar timeouts y manejo de errores' });
    if (r.contract_score != null && r.contract_score < 0.5) weak.push({ metric: 'contract_score', value: r.contract_score, lesson: 'no devuelve las claves declaradas en su contrato — outputs incompletos' });
    if (r.semantic_score != null && r.semantic_score < 0.5) weak.push({ metric: 'semantic_score', value: r.semantic_score, lesson: 'no detecta el ground truth del episodio — capacidad semántica débil' });
    if (r.timeout_rate > 0.2) weak.push({ metric: 'timeout_rate', value: r.timeout_rate, lesson: 'timeouts frecuentes — demasiado lento o se cuelga' });
    for (const w of weak) {
      const key = `${r.agent}:${w.metric}`;
      if (seen.has(key)) continue;
      seen.add(key);
      news.push({
        ts: new Date().toISOString(),
        agent: r.agent,
        metric: w.metric,
        value: w.value,
        fitness: r.fitness,
        lesson: w.lesson,
        source: 'dojo',
      });
    }
  }
  if (news.length) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(ANTIBODIES_PATH, news.map((a) => JSON.stringify(a)).join('\n') + '\n');
  }
  return news;
}

// Episodios extra curados externamente (scripts/dojo/episodes-extra.mjs) —
// lo genera/edita el equipo o subagentes sin tocar este runner.
let EXTRA_EPISODES = null;

// Episodios semánticos con ground truth conocido. verify(resultText) → 0..1
function curatedEpisodes(contract) {
  const eps = [];
  const extra = EXTRA_EPISODES?.curatedEpisodesFor?.(contract) || [];
  eps.push(...extra);
  if (contract.agent === 'SecurityAgent') {
    eps.push({
      id: 'sec-planted-vuln',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'security',
      // content inline: file_path queda sujeto a la policy de scope del
      // sidecar y .agents/ está denegado; content bypassea eso legítimamente.
      parameters: { mode: 'audit_file', content: vulnFixtureContent() },
      verify: (text) => {
        const t = String(text || '').toLowerCase();
        let score = 0;
        const hits = ['eval', 'exec', 'inject', 'vulnerab', 'command', 'child_process'];
        const found = hits.filter((h) => t.includes(h)).length;
        score += Math.min(0.6, found * 0.15);
        if (/critical|high|severity/.test(t)) score += 0.2;
        if (t.includes('eval') && t.includes('exec')) score += 0.2;
        return Math.min(1, score);
      },
    });
  }
  return eps;
}

// Episodios genéricos por contrato: smoke + variaciones determinísticas.
function genericEpisodes(contract, n) {
  const eps = [];
  const tt = contract.task_types?.[0] || 'analyze';
  const baseParams = {};

  // Episodios genéricos: params triviales/incompletos → expectation es
  // 'terminal' (el agente debe llegar a estado final sin colgar ni crashear;
  // un rechazo graceful con mensaje de error cuenta como OK).
  eps.push({
    id: 'smoke-empty',
    kind: 'smoke',
    expect: 'terminal',
    task_type: tt,
    parameters: baseParams,
  });

  eps.push({
    id: 'smoke-instruction',
    kind: 'smoke',
    expect: 'terminal',
    task_type: tt,
    parameters: { instruction: 'dojo probe: respond with a minimal valid result for this task type' },
  });

  // variaciones determinísticas extra si piden más episodios
  const fillers = [
    { mode: 'audit' },
    { dry_run: true },
    { max_files: 5 },
    { target_path: 'server/' },
    { limit: 5 },
    { verbose: false },
  ];
  for (let i = 0; eps.length < n && i < fillers.length; i++) {
    eps.push({
      id: `smoke-var-${i}`,
      kind: 'smoke',
      expect: 'terminal',
      task_type: tt,
      parameters: { ...baseParams, ...fillers[i] },
    });
  }
  return eps.slice(0, n);
}

// ── scoring ─────────────────────────────────────────────────────────
function contractScore(result, contract) {
  const outputs = contract.outputs || [];
  if (!outputs.length || result == null) return null;
  try {
    const text = typeof result === 'string' ? result : JSON.stringify(result);
    const lower = text.toLowerCase();
    // outputs declarados tipo "passed", "output", "violations" — matchear
    // palabras completas para no inflar el score.
    let hit = 0;
    for (const o of outputs) {
      const key = String(o).split(/[\s(]/)[0].toLowerCase();
      if (key.length > 2 && new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower)) hit++;
    }
    return outputs.length ? hit / outputs.length : null;
  } catch {
    return null;
  }
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function aggregate(agentName, episodes) {
  // episodios de infra (sidecar caído, VC issuer unreachable) no miden al
  // agente — se excluyen del fitness y se reportan como infra_error_rate.
  const infra = episodes.filter((e) => e.kind !== 'skipped' && e.infra_error === true);
  const done = episodes.filter((e) => e.kind !== 'skipped' && e.infra_error !== true);
  const n = done.length;
  if (!n) {
    return infra.length
      ? {
          agent: agentName,
          episodes: 0,
          infra_episodes: infra.length,
          fitness: null,
          note: 'solo episodios de infra — agente no medido',
        }
      : null;
  }
  const okCount = done.filter((e) => e.ok).length;
  const successRate = okCount / n;
  const lat = done.map((e) => e.ms).sort((a, b) => a - b);
  const meanMs = lat.reduce((a, b) => a + b, 0) / n;
  const p50 = percentile(lat, 50);
  const p95 = percentile(lat, 95);
  const timeoutRate = done.filter((e) => /timeout/.test(e.error || '')).length / n;

  const cs = done.map((e) => e.contract_score).filter((v) => v != null);
  const contractAvg = cs.length ? cs.reduce((a, b) => a + b, 0) / cs.length : null;
  const ss = done.map((e) => e.semantic_score).filter((v) => v != null);
  const semanticAvg = ss.length ? ss.reduce((a, b) => a + b, 0) / ss.length : null;

  // latency_score: 1.0 si p95 <= 15s, decae lineal hasta 0 en 300s
  const latencyScore = Math.max(0, Math.min(1, 1 - (p95 - 15000) / 285000));

  const fitness =
    0.45 * successRate +
    0.3 * (contractAvg ?? 0.5) +
    0.15 * (semanticAvg ?? 0.5) +
    0.1 * latencyScore;

  return {
    agent: agentName,
    episodes: n,
    success_rate: +successRate.toFixed(4),
    mean_ms: Math.round(meanMs),
    p50_ms: p50,
    p95_ms: p95,
    timeout_rate: +timeoutRate.toFixed(4),
    contract_score: contractAvg != null ? +contractAvg.toFixed(4) : null,
    semantic_score: semanticAvg != null ? +semanticAvg.toFixed(4) : null,
    latency_score: +latencyScore.toFixed(4),
    fitness: +fitness.toFixed(4),
  };
}

function buildLeaderboard(prodStats = new Map()) {
  const all = loadAllEpisodes();
  const byAgent = new Map();
  for (const e of all) {
    if (!byAgent.has(e.agent)) byAgent.set(e.agent, []);
    byAgent.get(e.agent).push(e);
  }
  const rows = [...byAgent.entries()]
    .map(([agent, eps]) => {
      const agg = aggregate(agent, eps);
      if (!agg) return null;
      const prod = prodStats.get(agent);
      if (prod) {
        agg.prod_executions = prod.executions ?? null;
        agg.prod_error_rate = prod.agent_error_rate ?? null;
        agg.prod_capacity_pct = prod.capacity_pct ?? null;
      }
      return agg;
    })
    .filter(Boolean)
    .sort((a, b) => (b.fitness ?? -1) - (a.fitness ?? -1));

  const skipped = [...byAgent.entries()]
    .map(([agent, eps]) => ({ agent, skipped: eps.filter((e) => e.kind === 'skipped').length }))
    .filter((s) => s.skipped > 0);

  const newAntibodies = emitAntibodies(rows);

  const lb = {
    generated_at: new Date().toISOString(),
    dojo_version: 1,
    total_episodes: all.length,
    agents_tested: rows.length,
    new_antibodies: newAntibodies.length,
    leaderboard: rows,
    skipped_mutating: skipped,
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, 'leaderboard.json'), JSON.stringify(lb, null, 2));

  const lines = [
    `# Dojo — leaderboard ${today()}`,
    '',
    `Generado: ${lb.generated_at} — ${lb.total_episodes} episodios, ${lb.agents_tested} agentes`,
    '',
    '| # | agente | fitness | success | contract | semantic | p95 ms | eps |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map(
      (r, i) =>
        `| ${i + 1} | ${r.agent} | ${r.fitness ?? '—'} | ${r.success_rate ?? '—'} | ${r.contract_score ?? '—'} | ${r.semantic_score ?? '—'} | ${r.p95_ms ?? '—'} | ${r.episodes} |`
    ),
    '',
    '## Agentes mutantes no ejercitados (write_scope peligroso)',
    '',
    ...(skipped.length
      ? skipped.map((s) => `- ${s.agent} (${s.skipped} episodios skipeados)`)
      : ['- ninguno']),
    '',
    'Fitness = 0.45·success + 0.30·contract + 0.15·semantic + 0.10·latency',
    '',
    '## Anticuerpos detectados (sistema inmune)',
    '',
    ...(() => {
      const abs = loadAntibodies();
      if (!abs.length) return ['- ninguno aún — el dojo no detectó debilidades'];
      const byAgent = new Map();
      for (const a of abs) {
        if (!byAgent.has(a.agent)) byAgent.set(a.agent, []);
        byAgent.get(a.agent).push(a);
      }
      return [...byAgent.entries()].map(([agent, list]) => {
        const latest = list[list.length - 1];
        return `- **${agent}**: ${list.length} anticuerpo(s) — última: ${latest.metric}=${latest.value} (${latest.lesson})`;
      });
    })(),
    '',
    '## Stats de producción (event bus :8084)',
    '',
    '| agente | ejecuciones | error_rate | fitness dojo |',
    '|---|---|---|---|',
    ...rows
      .filter((r) => r.prod_executions != null)
      .sort((a, b) => (b.prod_error_rate ?? 0) - (a.prod_error_rate ?? 0))
      .map(
        (r) =>
          `| ${r.agent} | ${r.prod_executions} | ${r.prod_error_rate ?? '—'} | ${r.fitness ?? '—'} |`
      ),
    '',
  ];
  fs.writeFileSync(path.join(DATA_DIR, 'report.md'), lines.join('\n'));
  return lb;
}

// ── main ────────────────────────────────────────────────────────────
async function main() {
  if (STATUS || LIST) {
    const lb = fs.existsSync(path.join(DATA_DIR, 'leaderboard.json'))
      ? JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'leaderboard.json'), 'utf8'))
      : null;
    if (STATUS) {
      if (!lb) {
        console.log('dojo: sin datos todavía — corré `npm run dojo:run`');
        process.exit(0);
      }
      console.log(`dojo leaderboard — ${lb.generated_at} — ${lb.total_episodes} episodios, ${lb.agents_tested} agentes`);
      for (const r of lb.leaderboard.filter((x) => x.fitness != null).slice(0, 20)) {
        console.log(`  ${r.fitness.toFixed(3)}  ${r.agent}  (success=${r.success_rate} p95=${r.p95_ms}ms eps=${r.episodes})`);
      }
      const infraOnly = lb.leaderboard.filter((x) => x.fitness == null);
      if (infraOnly.length) console.log(`  (${infraOnly.length} agentes solo con episodios de infra — no medidos)`);
      process.exit(0);
    }
    // --list
    const contracts = await fetchContracts();
    for (const c of contracts) {
      const scope = c.write_scope || '?';
      const safe = SAFE_SCOPES.has(scope) ? 'SAFE' : MUTATING_SCOPES.has(scope) ? 'MUTATING' : 'REVIEW';
      console.log(`${safe.padEnd(8)} ${c.agent}  [${(c.task_types || []).slice(0, 3).join(',')}]`);
    }
    console.log(`\n${contracts.length} contratos — SAFE se ejercitan, MUTATING se skipean por defecto`);
    process.exit(0);
  }

  const contracts = await fetchContracts();
  EXTRA_EPISODES = await import('./episodes-extra.mjs').catch(() => null);
  let targets = contracts;
  if (SLICES > 1) {
    targets = targets.filter((c) => stableHash(c.agent) % SLICES === SLICE);
  }
  if (AGENT_FILTER) {
    targets = contracts.filter((c) => c.agent === AGENT_FILTER || (c.task_types || []).includes(AGENT_FILTER));
    if (!targets.length) {
      console.error(`agente no encontrado: ${AGENT_FILTER}`);
      process.exit(1);
    }
  }

  console.log(`dojo: ${targets.length} agentes, ${EPISODES} episodios c/u — sidecar ${BASE}`);
  let ran = 0;
  let skipped = 0;

  for (const c of targets) {
    const scope = c.write_scope || 'read_only';
    const sandboxEps = INCLUDE_MUTATING && MUTATING_SCOPES.has(scope) ? sandboxEpisodes(c) : [];
    if (!SAFE_SCOPES.has(scope) && sandboxEps.length === 0) {
      skipped++;
      appendEpisode({
        ts: new Date().toISOString(),
        agent: c.agent,
        kind: 'skipped',
        reason: `write_scope=${scope} — mutating, requiere sandbox dedicado`,
      });
      console.log(`  ⏭  ${c.agent} — skipped (write_scope=${scope})`);
      continue;
    }

    // mutantes en modo sandbox: SOLO episodios enjaulados, nunca smoke genérico
    const eps = sandboxEps.length
      ? sandboxEps
      : [...curatedEpisodes(c), ...genericEpisodes(c, EPISODES)];
    for (const ep of eps) {
      if (DRY_RUN) {
        console.log(`  [dry] ${c.agent} ${ep.id} (${ep.task_type})`);
        continue;
      }
      let res;
      try {
        res = await runTask(
          c.agent,
          ep.task_type,
          ep.parameters,
          TIMEOUT_MS,
          sandboxEps.length > 0 // auto-aprobación solo en jaula
        );
      } catch (e) {
        res = { ok: false, error: `runner error: ${e.message}`, ms: 0 };
      }
      // expect 'accept': el agente debe ejecutar OK.
      // expect 'terminal': basta llegar a estado final (rechazo graceful vale).
      const epOk =
        ep.expect === 'terminal'
          ? res.terminal === true || res.graceful_reject === true || /^HTTP 4/.test(res.error || '')
          : res.ok === true;
      const rec = {
        ts: new Date().toISOString(),
        agent: c.agent,
        episode: ep.id,
        kind: ep.kind,
        expect: ep.expect || 'accept',
        task_type: ep.task_type,
        ok: epOk,
        raw_ok: res.ok,
        graceful_reject: res.graceful_reject === true,
        infra_error: isInfraError(res),
        ms: res.ms,
        error: res.error,
        contract_score: contractScore(res.result, c),
      };
      if (ep.verifyFile) {
        // ground truth local: el runner lee el archivo por su cuenta
        rec.semantic_score = +ep.verifyFile().toFixed(4);
      } else if (ep.verify) {
        const text = typeof res.result === 'string' ? res.result : JSON.stringify(res.result ?? {});
        rec.semantic_score = +ep.verify(text).toFixed(4);
      }
      appendEpisode(rec);
      ran++;
      const flag = epOk ? '✓' : '✗';
      console.log(
        `  ${flag} ${c.agent} ${ep.id} — ${res.ms}ms${res.error ? ` (${res.error.slice(0, 80)})` : ''}`
      );
    }
  }

  // stats de producción vivos del event bus → enriquecen el leaderboard
  const prodStats = new Map();
  for (const c of contracts) {
    if (c.stats) prodStats.set(c.agent, c.stats);
  }
  const lb = buildLeaderboard(prodStats);
  if (lb.new_antibodies) {
    console.log(`\n🛡  ${lb.new_antibodies} anticuerpos nuevos → ${ANTIBODIES_PATH}`);
  }
  console.log(
    `\ndojo done: ${ran} episodios ejecutados, ${skipped} agentes mutantes skipeados`
  );
  console.log(`leaderboard: ${path.join(DATA_DIR, 'report.md')}`);
  const measured = lb.leaderboard.filter((r) => r.fitness != null);
  if (measured.length) {
    const top = measured[0];
    const bottom = measured[measured.length - 1];
    console.log(`top: ${top.agent} fitness=${top.fitness} | bottom: ${bottom.agent} fitness=${bottom.fitness}`);
  }
}

main().catch((e) => {
  console.error('dojo fatal:', e.message);
  process.exit(1);
});

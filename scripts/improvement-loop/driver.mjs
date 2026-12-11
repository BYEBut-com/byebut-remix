#!/usr/bin/env node
/**
 * improvement-loop driver — Mission Control del swarm ByeBut.
 *
 * Loop persistente que rota frentes de trabajo (monitor → simplify →
 * e2e_gap → innovate) ejecutando missions versionadas (.agents/missions)
 * y tasks de agentes (:8084) desde una cola JSONL. Las missions/items
 * MUTANTES (codegen/patch/writer) NUNCA corren solos: van a
 * `pending_human` para implementación verificada por un agente con
 * criterio ( squads Devin ) — LOOP_ALLOW_MUTATING=1 lo overridea.
 *
 * Cola:   .agents/loop/queue.jsonl      (runtime, append/merge)
 * Seed:   .agents/loop/queue.seed.jsonl (semilla inicial, merge 1 vez)
 * Datos:  .agents/data/improvement-loop/{log-YYYY-MM-DD.jsonl,report.md,STOP}
 *
 * Uso:
 *   node scripts/improvement-loop/driver.mjs              # loop infinito
 *   node scripts/improvement-loop/driver.mjs --once       # un tick y sale
 *   node scripts/improvement-loop/driver.mjs --status     # resumen cola
 *   node scripts/improvement-loop/driver.mjs --enqueue <file.jsonl>
 *   node scripts/improvement-loop/driver.mjs --dry-run    # sin side-effects
 *
 * Env: LOOP_TICK_MS (120000), LOOP_ITEM_TIMEOUT_MS (600000),
 *      LOOP_POLL_MS (5000), LOOP_MAX_ATTEMPTS (3),
 *      LOOP_ALLOW_MUTATING (0), SIDECAR_URL, SIDECAR_API_KEY (.env).
 * Kill switch: crear .agents/data/improvement-loop/STOP (o LOOP_STOP=1).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeDelegateVerifyLoop } from '../strategy/delegate-verify-loop.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LOOP_DIR = path.join(ROOT, '.agents', 'loop');
const DATA_DIR = path.join(ROOT, '.agents', 'data', 'improvement-loop');
const QUEUE = path.join(LOOP_DIR, 'queue.jsonl');
const SEED = path.join(LOOP_DIR, 'queue.seed.jsonl');
const STOP_FILE = path.join(DATA_DIR, 'STOP');
const REPORT = path.join(DATA_DIR, 'report.md');
const MISSIONS_DIR = path.join(ROOT, '.agents', 'missions');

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
const TICK_MS = parseInt(process.env.LOOP_TICK_MS || '120000', 10);
const ITEM_TIMEOUT = parseInt(process.env.LOOP_ITEM_TIMEOUT_MS || '600000', 10);
const POLL_MS = parseInt(process.env.LOOP_POLL_MS || '5000', 10);
const MAX_ATTEMPTS = parseInt(process.env.LOOP_MAX_ATTEMPTS || '3', 10);
const ALLOW_MUTATING = process.env.LOOP_ALLOW_MUTATING === '1';
const DRY_RUN = process.argv.includes('--dry-run');
const ONCE = process.argv.includes('--once');
const STATUS = process.argv.includes('--status');

const FRONT_ORDER = ['monitor', 'simplify', 'e2e_gap', 'innovate'];
// write_scope mutante real (verificado en agent_contracts): codegen/patch/
// writer/warning-cleaner escriben código o docs arbitrarios del workspace.
const MUTATING_AGENTS = new Set([
  'CodeGenerationAgent',
  'PatchAgent',
  'WorkspaceWriterAgent',
  'WarningCleanerAgent',
]);
const MUTATING_TASK_TYPES = new Set([
  'code_generation',
  'code_patch',
  'write_document',
  'apply_patch',
  'workspace_write',
  'duo_codegen',
  'debate_codegen',
  'duo_docs',
  'debate_docs',
  'duo_patch',
  'debate_patch',
]);

// ── persistencia ────────────────────────────────────────────────────
function ensureDirs() {
  fs.mkdirSync(LOOP_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
function today() {
  return new Date().toISOString().slice(0, 10);
}
function logPath() {
  return path.join(DATA_DIR, `log-${today()}.jsonl`);
}
function log(entry) {
  const rec = { ts: new Date().toISOString(), ...entry };
  try {
    fs.appendFileSync(logPath(), JSON.stringify(rec) + '\n');
  } catch {}
  if (!DRY_RUN) console.log(`[loop] ${entry.event || 'tick'} ${JSON.stringify(entry).slice(0, 300)}`);
}
function loadQueue() {
  ensureDirs();
  let items = [];
  if (fs.existsSync(QUEUE)) {
    items = fs
      .readFileSync(QUEUE, 'utf8')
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
  // merge semilla: items del seed cuyo id no está en la cola (1 vez por id)
  if (fs.existsSync(SEED)) {
    const have = new Set(items.map((i) => i.id));
    const missing = fs
      .readFileSync(SEED, 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter((i) => i && i.id && !have.has(i.id));
    if (missing.length) {
      items.push(...missing);
      if (!DRY_RUN) saveQueue(items);
      log({ event: 'queue_seed_merged', added: missing.length });
    }
  }
  for (const i of items) {
    if (!i.status) i.status = 'pending';
    if (!i.attempts) i.attempts = 0;
  }
  return items;
}
function saveQueue(items) {
  if (DRY_RUN) return;
  const tmp = QUEUE + '.tmp';
  fs.writeFileSync(tmp, items.map((i) => JSON.stringify(i)).join('\n') + '\n');
  fs.renameSync(tmp, QUEUE);
}

// ── API :8084 ───────────────────────────────────────────────────────
async function api(method, p, body, timeoutMs = 15000) {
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
    json = { raw: text.slice(0, 500) };
  }
  return { status: res.status, json };
}

async function sidecarHealth() {
  try {
    const r = await api('GET', '/health', null, 5000);
    return r.status === 200;
  } catch {
    return false;
  }
}

// POST /execute|/mission en background → poll /tasks/{id}
async function runTracked(kind, payload, timeoutMs) {
  const postPath =
    kind === 'mission' ? `/api/v1/subagents/mission/${payload.ref}` : '/api/v1/subagents/execute';
  const body =
    kind === 'mission'
      ? { background: true, ...(payload.params || {}) }
      : { background: true, ...payload.params };
  const started = Date.now();
  const r = await api('POST', postPath, body, 30000);
  if (r.status >= 400) {
    return { ok: false, error: `HTTP ${r.status}: ${JSON.stringify(r.json).slice(0, 300)}`, ms: Date.now() - started };
  }
  const taskId = r.json.task_id || r.json.taskId || r.json.id;
  if (!taskId) {
    // respuesta síncrona (sin background) — ya tiene result
    return {
      ok: r.json.success !== false,
      result: summarize(r.json.result || r.json),
      ms: Date.now() - started,
    };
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
        const ok = status !== 'failed' && status !== 'error' && status !== 'cancelled' && res.success !== false;
        return { ok, result: summarize(res), task_id: taskId, ms: Date.now() - started, status };
      }
    } catch (e) {
      // poll transitorio — seguir
    }
  }
}

function summarize(v) {
  try {
    const s = JSON.stringify(v);
    return s.length > 600 ? s.slice(0, 597) + '…' : s;
  } catch {
    return String(v).slice(0, 300);
  }
}

// ── detección de mutación ───────────────────────────────────────────
function missionIsMutating(name) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(MISSIONS_DIR, `${name}.json`), 'utf8'));
    if (j.mutating === true) return true;
    for (const s of j.steps || []) {
      if (MUTATING_AGENTS.has(s.agent_name)) return true;
      if (MUTATING_TASK_TYPES.has(s.task_type)) return true;
      const tt = s.task_type || '';
      if (tt.startsWith('duo_') || tt.startsWith('debate_')) {
        // duos mutantes: codegen/docs/patch (proposer escribe)
        if (/codegen|docs|patch/.test(tt)) return true;
      }
    }
    return false;
  } catch {
    return true; // misión inexistente/ilegible → no ejecutar
  }
}
function itemIsMutating(item) {
  if (ALLOW_MUTATING) return false;
  if (item.mutating === true) return true;
  if (item.kind === 'mission') return missionIsMutating(item.ref);
  const p = item.params || {};
  if (MUTATING_AGENTS.has(item.ref) || MUTATING_AGENTS.has(p.agent_name)) return true;
  return MUTATING_TASK_TYPES.has(item.task_type || p.task_type || '');
}

// ── ejecución de items ──────────────────────────────────────────────
async function runProbe(item) {
  // kind=probe: {urls:[...]} http checks y/o {files:[...]} json snapshot
  const out = { checks: [] };
  for (const u of item.urls || []) {
    const t0 = Date.now();
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(item.probe_timeout_ms || 5000) });
      out.checks.push({ url: u, status: r.status, ms: Date.now() - t0 });
    } catch (e) {
      out.checks.push({ url: u, status: 0, ms: Date.now() - t0, error: e.message });
    }
  }
  for (const f of item.files || []) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
      out.checks.push({ file: f, ok: true, summary: pickMetrics(j) });
    } catch (e) {
      out.checks.push({ file: f, ok: false, error: e.message });
    }
  }
  return { ok: out.checks.every((c) => c.status !== 0 && c.ok !== false), result: summarize(out) };
}
function pickMetrics(j) {
  const m = {};
  if (j.squareness != null) m.squareness = j.squareness;
  if (j.status) m.square_status = j.status;
  if (j.fields) m.fields = j.fields.map((f) => ({ s: f.score ?? f.s, st: f.status ?? f.st }));
  if (j.mode) m.compass_mode = j.mode;
  if (j.findings_total != null) m.findings = j.findings_total;
  if (j.executions != null || j.total != null) {
    m.exec = j.executions ?? j.total;
    m.success_rate = j.success_rate;
  }
  return JSON.stringify(m).slice(0, 300);
}
async function runScript(item) {
  const { spawn } = await import('node:child_process');
  // ${VAR} → env del .env / process.env (nunca escribir secrets en la cola)
  const resolveArg = (a) =>
    String(a).replace(/\$\{([A-Z0-9_]+)\}/g, (_, n) => process.env[n] ?? env[n] ?? '');
  const [cmd, ...args] = item.cmd;
  return await new Promise((resolve) => {
    const p = spawn(resolveArg(cmd), args.map(resolveArg), { cwd: ROOT, shell: false, windowsHide: true });
    let out = '';
    const t = setTimeout(() => {
      p.kill('SIGKILL');
      resolve({ ok: false, error: 'script timeout', result: out.slice(-400) });
    }, item.timeout_ms || 60000);
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      clearTimeout(t);
      resolve({ ok: code === 0, result: out.slice(-600), error: code === 0 ? undefined : `exit ${code}` });
    });
    p.on('error', (e) => {
      clearTimeout(t);
      resolve({ ok: false, error: e.message });
    });
  });
}

async function executeItem(item) {
  const timeout = item.timeout_ms || ITEM_TIMEOUT;
  if (itemIsMutating(item)) {
    return { status: 'pending_human', summary: 'mutating scope — requiere implementación verificada (squads Devin)', ms: 0 };
  }
  if (item.kind === 'probe') return await runProbe(item);
  if (item.kind === 'script') return await runScript(item);
  if (item.kind === 'execute') {
    if (item.agent_name === 'CodeGenerationAgent') {
      const parameters = item.parameters || {};
      const entries = Array.isArray(parameters.allowed_files) ? parameters.allowed_files : [];
      const allowedFiles = entries.map((entry) =>
        typeof entry === 'string' ? entry : entry && typeof entry.path === 'string' ? entry.path : null);
      const modes = new Set(entries.map((entry) =>
        typeof entry === 'string' ? 'Overwrite' : (entry?.mode || 'Overwrite')));
      if (typeof parameters.instruction !== 'string'
        || allowedFiles.length === 0
        || allowedFiles.some((file) => !file)
        || modes.size > 1) {
        return {
          ok: false,
          error: 'CodeGenerationAgent requiere instruction, allowed_files y un único modo de escritura',
          ms: 0,
        };
      }
      const started = Date.now();
      const outcome = await executeDelegateVerifyLoop({
        instruction: parameters.instruction,
        allowedFiles,
        evidenceFiles: Array.isArray(parameters.evidence_files) ? parameters.evidence_files : [],
        rounds: 3,
        timeoutMs: timeout,
        taskPrefix: `improvement-loop-${String(item.id || 'codegen').replace(/[^A-Za-z0-9._-]/g, '-')}-${Date.now()}`,
        mode: [...modes][0],
        requiredCapability: item.required_capability || 'local_code_generation',
        parameters: Object.fromEntries(
          Object.entries(parameters).filter(([key]) =>
            !['instruction', 'allowed_files', 'evidence_files'].includes(key)),
        ),
      });
      return {
        ok: outcome.success,
        result: `delegate-verify-loop final_status=${outcome.report.final_status} report=${outcome.reportPath}`,
        error: outcome.success
          ? undefined
          : outcome.report.error || outcome.report.rounds.at(-1)?.errors?.join('; ') || 'delegación verificada fallida',
        ms: Date.now() - started,
      };
    }
    return await runTracked(
      'execute',
      {
        ref: item.agent_name || item.task_type,
        params: {
          agent_name: item.agent_name,
          task_type: item.task_type,
          parameters: item.parameters || {},
        },
      },
      timeout,
    );
  }
  if (item.kind === 'mission') return await runTracked('mission', { ref: item.ref, params: item.params }, timeout);
  return { status: 'failed', error: `kind desconocido: ${item.kind}` };
}

// ── selección ───────────────────────────────────────────────────────
function due(item, now) {
  if (item.status !== 'pending' && item.status !== 'scheduled') return false;
  if (item.not_before && Date.parse(item.not_before) > now) return false;
  return true;
}
function pickNext(items, now) {
  // round-robin por frente: una pasada por FRONT_ORDER por tick
  for (const front of FRONT_ORDER) {
    const it = items.find((i) => i.front === front && due(i, now));
    if (it) return it;
  }
  return items.find((i) => due(i, now));
}

// ── reporte ─────────────────────────────────────────────────────────
function writeReport(items) {
  const byStatus = {};
  const byFront = {};
  for (const i of items) {
    byStatus[i.status] = (byStatus[i.status] || 0) + 1;
    byFront[i.front || '?'] = byFront[i.front || '?'] || [];
    byFront[i.front || '?'].push(i);
  }
  const lines = [
    `# Improvement Loop — reporte ${today()}`,
    '',
    `Generado: ${new Date().toISOString()} — driver :loop`,
    '',
    '## Estado de cola',
    '',
    '| estado | items |',
    '|---|---|',
    ...Object.entries(byStatus).map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '## Por frente',
    '',
  ];
  for (const [f, list] of Object.entries(byFront)) {
    lines.push(`### ${f} (${list.length})`, '');
    for (const i of list.slice(0, 30)) {
      const flag = i.status === 'pending_human' ? ' 🔒' : '';
      lines.push(`- \`${i.id}\` [${i.status}${flag}] ${i.kind}:${i.ref || i.task_type || ''} — ${(i.result_summary || i.error || '').slice(0, 100)}`);
    }
    if (list.length > 30) lines.push(`- … +${list.length - 30} más`);
    lines.push('');
  }
  lines.push('## Log reciente', '', '```');
  try {
    const lp = logPath();
    if (fs.existsSync(lp)) {
      const tail = fs.readFileSync(lp, 'utf8').trim().split('\n').slice(-15);
      lines.push(...tail.map((l) => l.slice(0, 300)));
    }
  } catch {}
  lines.push('```', '');
  if (!DRY_RUN) fs.writeFileSync(REPORT, lines.join('\n'));
}

// ── comandos ────────────────────────────────────────────────────────
if (STATUS) {
  const items = loadQueue();
  const by = {};
  for (const i of items) by[i.status] = (by[i.status] || 0) + 1;
  console.log(`queue: ${items.length} items`, by);
  for (const i of items.filter((x) => x.status === 'pending_human')) {
    console.log(`  🔒 ${i.id} (${i.front}) — mutating`);
  }
  process.exit(0);
}
const enqIdx = process.argv.indexOf('--enqueue');
if (enqIdx >= 0) {
  const f = process.argv[enqIdx + 1];
  ensureDirs();
  const existing = new Set(loadQueue().map((i) => i.id));
  const news = fs
    .readFileSync(f, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .filter((i) => i && i.id && !existing.has(i.id));
  fs.appendFileSync(QUEUE, news.map((i) => JSON.stringify(i)).join('\n') + '\n');
  console.log(`encolados ${news.length} items (${existing.size} ya existían)`);
  process.exit(0);
}

// ── tick principal ──────────────────────────────────────────────────
async function tick() {
  ensureDirs();
  if (fs.existsSync(STOP_FILE) || process.env.LOOP_STOP === '1') {
    log({ event: 'stop_file' });
    return false;
  }
  const healthy = await sidecarHealth();
  if (!healthy) {
    log({ event: 'sidecar_down', base: BASE });
    return true; // seguir vivo, reintentar próximo tick
  }
  const items = loadQueue();
  const now = Date.now();
  const item = pickNext(items, now);
  if (!item) {
    log({ event: 'queue_empty' });
    writeReport(items);
    return true;
  }
  log({ event: 'pick', id: item.id, front: item.front, kind: item.kind, ref: item.ref || item.task_type });
  if (DRY_RUN) {
    console.log(`[dry-run] ejecutaría: ${item.id} (${item.kind}:${item.ref || item.task_type || item.agent_name}) mutating=${itemIsMutating(item)}`);
    return true;
  }
  item.status = 'running';
  item.attempts = (item.attempts || 0) + 1;
  item.started_at = new Date().toISOString();
  saveQueue(items);

  let res;
  try {
    res = await executeItem(item);
  } catch (e) {
    res = { ok: false, error: e.message };
  }
  const ms = res.ms || 0;
  item.finished_at = new Date().toISOString();
  item.last_ms = ms;

  if (res.status === 'pending_human') {
    item.status = 'pending_human';
    item.result_summary = res.summary;
  } else if (res.ok) {
    item.status = 'done';
    item.result_summary = res.result || '';
    item.error = undefined;
    // items recurrentes: recurring_ms rearma el pending
    if (item.recurring_ms) {
      item.not_before = new Date(Date.now() + item.recurring_ms).toISOString();
      item.status = 'scheduled';
      item.result_summary = `[recurrente] ${item.result_summary || ''}`.slice(0, 500);
    }
  } else {
    item.error = res.error || (res.result ? `task failed: ${String(res.result).slice(0, 240)}` : 'unknown');
    if ((item.attempts || 0) >= MAX_ATTEMPTS) {
      item.status = 'failed';
    } else {
      item.status = 'pending';
      const backoff = Math.min(300000, 30000 * 2 ** (item.attempts - 1));
      item.not_before = new Date(Date.now() + backoff).toISOString();
    }
  }
  log({
    event: 'result',
    id: item.id,
    status: item.status,
    ms,
    error: item.error,
    summary: (item.result_summary || '').slice(0, 200),
  });
  saveQueue(items);
  writeReport(loadQueue());
  return true;
}

// ── main ────────────────────────────────────────────────────────────
if (ONCE) {
  const cont = await tick();
  process.exit(cont ? 0 : 0);
} else {
  console.log(`[loop] driver iniciado — tick ${TICK_MS}ms, base ${BASE}, dry_run=${DRY_RUN}`);
  for (;;) {
    const cont = await tick();
    if (!cont) {
      console.log('[loop] STOP detectado — saliendo');
      process.exit(0);
    }
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

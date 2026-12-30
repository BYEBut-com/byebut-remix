#!/usr/bin/env node
// debt-triage.mjs — Puente DebtTrackerAgent/DIANA → improvement-loop.
//
// Cierra el loop de deuda técnica que antes moría en un reporte que nadie
// leía (~127KB por scan, 0 consumidores):
//
//   DebtTrackerAgent (DIANA AST scan, read_only)
//     → top_priorities deduplicadas por fingerprint file:line:debt_type
//     → hallazgos HIGH|CRITICAL nuevos → PlanningAgent (plan de remediación,
//       write_scope llm_generate, NO muta) encolados en .agents/loop/queue.jsonl
//       frente 'simplify' — el driver los ejecuta y el resultado queda en
//       .agents/data/improvement-loop/report.md
//     → auto_patches can_auto_apply → los aplica auto-apply-loop.mjs
//       (scope rust-shared-modules, PatchAgent + cargo check + rollback)
//
// Estado/dedup: .agents/data/debt-triage-state.json (fingerprints vistos).
// Salidas:     .agents/data/debt-triage-latest.json + debt-triage.log.jsonl.
//
// Uso: node scripts/strategy/debt-triage.mjs [--scope <dir>] [--dry-run]
//      --scope rota solo: un scope por día (day-of-year % SCOPES).
//      SCOPES_DEBT_TRIAGE="a,b,c" pisa la rotación.
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { resolveAutonomousSidecarBaseUrl } from '../setup/active-sidecar-url.mjs';
import { submitAndPollTask } from './capability-loop-http.mjs';

const ROOT = process.cwd();
try { process.loadEnvFile('.env'); } catch {}
const BASE = resolveAutonomousSidecarBaseUrl({
  root: ROOT,
  explicitUrl: process.env.BYEBUT_SIDECAR_URL,
  envUrl: process.env.RUST_AUTONOMOUS_SIDECAR_URL,
});
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const MAX_ENQUEUE = parseInt(process.env.DEBT_TRIAGE_MAX_ENQUEUE || '5', 10);
const SEVERITIES = new Set(['HIGH', 'CRITICAL']);
const STATE_DIR = path.join(ROOT, '.agents', 'data');
const STATE_FILE = path.join(STATE_DIR, 'debt-triage-state.json');
const LATEST_FILE = path.join(STATE_DIR, 'debt-triage-latest.json');
const LOG_FILE = path.join(STATE_DIR, 'debt-triage.log.jsonl');
const QUEUE_FILE = path.join(ROOT, '.agents', 'loop', 'queue.jsonl');

// Rotación diaria: cada scope recibe un scan por semana. rust-shared-modules
// queda fuera — auto-apply-loop.mjs ya lo escanea todos los días.
const DEFAULT_SCOPES = [
  'rust-autonomous-sidecar',
  'server',
  'landing-next/src',
  'rust-sidecar-core/src',
  'rust-prediction-sidecar/src',
  'rust-llm-sidecar/src',
  'rust-game-dev-sidecar/src',
  'rust-media-sidecar/src',
];

const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

function pickScope() {
  const si = args.indexOf('--scope');
  if (si >= 0 && args[si + 1]) return args[si + 1];
  const custom = (process.env.SCOPES_DEBT_TRIAGE || '').split(',').map((s) => s.trim()).filter(Boolean);
  const scopes = custom.length ? custom : DEFAULT_SCOPES;
  const day = Math.floor(Date.now() / 86400000);
  return scopes[day % scopes.length];
}

function fingerprint(p) {
  const item = p?.classified?.item || {};
  const raw = `${item.file_path || p?.file_path || '?'}:${item.line_number ?? p?.line_number ?? '?'}:${item.debt_type || '?'}`;
  return createHash('sha1').update(raw).digest('hex').slice(0, 12);
}

function loadState() {
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { fingerprints: {}, scans: [] };
  }
}

function saveState(state) {
  // Cap de memoria: conservar los últimos 8000 fingerprints.
  const fps = Object.entries(state.fingerprints || {});
  if (fps.length > 8000) {
    fps.sort((a, b) => (a[1].last_seen || '').localeCompare(b[1].last_seen || ''));
    state.fingerprints = Object.fromEntries(fps.slice(-8000));
  }
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function log(entry) {
  mkdirSync(STATE_DIR, { recursive: true });
  appendFileSync(LOG_FILE, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n');
}

function queueIds() {
  try {
    return new Set(
      readFileSync(QUEUE_FILE, 'utf8')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => { try { return JSON.parse(l).id; } catch { return null; } })
        .filter(Boolean),
    );
  } catch {
    return new Set();
  }
}

const t0 = Date.now();
const scope = pickScope();
const scopeAbs = path.isAbsolute(scope) ? scope : path.join(ROOT, scope);
console.log(`debt-triage scope=${scope} dry=${DRY}`);

const scan = await submitAndPollTask({
  base: BASE,
  headers: H,
  agentName: 'DebtTrackerAgent',
  taskType: 'debt_scan',
  parameters: { target_path: scopeAbs },
  taskId: `debt-triage-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}-${scope.replace(/[^a-z0-9]+/gi, '-').slice(0, 30)}`,
});

const report = scan.body?.result?.diana_report;
if (!report) {
  console.error('scan falló:', JSON.stringify(scan.body).slice(0, 400));
  log({ event: 'scan_failed', scope, body: JSON.stringify(scan.body).slice(0, 300) });
  process.exitCode = 1;
} else {

const summary = report.summary || {};
const priorities = Array.isArray(report.top_priorities) ? report.top_priorities : [];
const state = loadState();
state.fingerprints = state.fingerprints || {};
const now = new Date().toISOString();

const seen = [];
const fresh = [];
for (const p of priorities) {
  const fp = fingerprint(p);
  const sev = p?.classified?.severity || '';
  const prev = state.fingerprints[fp];
  state.fingerprints[fp] = { last_seen: now, scope, severity: sev };
  const entry = {
    fp,
    severity: sev,
    category: p?.classified?.category || null,
    file: p?.classified?.item?.file_path || null,
    line: p?.classified?.item?.line_number ?? null,
    debt_type: p?.classified?.item?.debt_type || null,
    message: (p?.classified?.item?.message || '').slice(0, 200),
    roi: p?.roi_ratio ?? null,
    rank: p?.priority_rank ?? null,
    is_new: !prev,
  };
  SEVERITIES.has(sev) ? fresh.push(entry) : seen.push(entry);
}
const newActionable = fresh.filter((f) => f.is_new).slice(0, MAX_ENQUEUE);

// Encolar delegación a PlanningAgent (no muta — plan de remediación).
const existing = queueIds();
const enqueued = [];
for (const f of newActionable) {
  const id = `debt-${f.fp}-${scope.replace(/[^a-z0-9]+/gi, '-').slice(0, 24)}`;
  if (existing.has(id)) continue;
  const goal = [
    `Deuda técnica ${f.severity} detectada por DIANA en ${scope}:`,
    `${f.file}:${f.line} — ${f.debt_type} (${f.category || 'n/a'})`,
    f.message ? `Detalle: ${f.message}` : '',
    `ROI estimado: ${f.roi ?? 'n/a'}. Generar plan de remediación priorizado ` +
      `(pasos concretos, archivos a tocar, verificación sugerida). ` +
      `NO ejecutar cambios — solo plan.`,
  ].filter(Boolean).join('\n');
  const item = {
    id,
    front: 'simplify',
    kind: 'execute',
    task_type: 'planning',
    agent_name: 'PlanningAgent',
    parameters: {
      goal,
      source: 'debt-triage',
      debt: { fp: f.fp, severity: f.severity, category: f.category, file: f.file, line: f.line, debt_type: f.debt_type, scope },
    },
    status: 'pending',
    attempts: 0,
    created_at: now,
    note: 'encolado por debt-triage.mjs — Diana encontró esto, PlanningAgent planifica',
  };
  if (!DRY) {
    appendFileSync(QUEUE_FILE, JSON.stringify(item) + '\n');
    existing.add(id);
  }
  enqueued.push(id);
}

state.scans = (state.scans || []).concat([{
  ts: now, scope, scanned: report.total_scanned_items ?? summary.total_items,
  priorities: priorities.length, high_critical: fresh.length,
  new_actionable: newActionable.length, enqueued: enqueued.length,
  auto_patches: report.available_auto_patches ?? 0,
  overall_score: summary.overall_debt_score ?? null,
}]).slice(-100);
if (!DRY) {
  saveState(state);
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(LATEST_FILE, JSON.stringify({
    ts: now, scope, wall_ms: Date.now() - t0,
    summary, top: fresh.slice(0, 20), enqueued,
    auto_patches_available: report.available_auto_patches ?? 0,
  }, null, 2));
}
log({ event: 'scan', scope, scanned: report.total_scanned_items, priorities: priorities.length, fresh: fresh.length, enqueued: enqueued.length, dry: DRY });

console.log(`DIANA: ${report.total_scanned_items} items | score ${summary.overall_debt_score ?? '?'} | priorities ${priorities.length} | HIGH/CRITICAL ${fresh.length} (nuevos ${newActionable.length})`);
console.log(`auto_patches disponibles: ${report.available_auto_patches ?? 0} (los aplica auto-apply-loop en rust-shared-modules)`);
console.log(`encolados a PlanningAgent: ${enqueued.length}${enqueued.length ? ' → ' + enqueued.join(', ') : ''}`);
console.log(`reporte: ${LATEST_FILE}`);
}

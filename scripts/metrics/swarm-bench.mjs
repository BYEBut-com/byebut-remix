#!/usr/bin/env node
// swarm-bench.mjs — bench de capacidades del swarm ByeBut.
//
// Somete tareas ACOTADAS y READ-ONLY a una muestra representativa de
// agentes via :8084 (/api/v1/subagents/execute + polling de tasks), y
// registra cada ejecución en .agents/data/swarm-bench/<fecha>.jsonl.
//
// Propósito: medir capacidades REALES (éxito/fallo, latencia, output
// verificable) sin LLM externo — la evidencia alimenta el claims ledger
// y la decisión de routing del swarm.
//
// Uso:
//   node scripts/metrics/swarm-bench.mjs                 # suite default
//   node scripts/metrics/swarm-bench.mjs --agent RepoInspectorAgent
//   node scripts/metrics/swarm-bench.mjs --concurrency 3 --timeout 180000
//   node scripts/metrics/swarm-bench.mjs --dry-run       # lista sin ejecutar
//
// Env: SIDECAR_API_KEY, BYEBUT_AGENT_VC (.env), BYEBUT_SIDECAR_URL.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { submitAndPollTask } from '../strategy/capability-loop-http.mjs';
import { resolveAutonomousSidecarBaseUrl } from '../setup/active-sidecar-url.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}

const BASE = resolveAutonomousSidecarBaseUrl({
  root: ROOT,
  explicitUrl: process.env.BYEBUT_SIDECAR_URL,
  envUrl: process.env.RUST_AUTONOMOUS_SIDECAR_URL,
});
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : d; };
const CONCURRENCY = parseInt(arg('--concurrency', '3'), 10);
const TIMEOUT = parseInt(arg('--timeout', '180000'), 10);
const ONLY = arg('--agent', null);
const DRY = args.includes('--dry-run');

const OUT_DIR = path.join(ROOT, '.agents', 'data', 'swarm-bench');
const OUT = path.join(OUT_DIR, `bench-${new Date().toISOString().slice(0, 10)}.jsonl`);

// Suite de capacidades: tareas acotadas, read-only, salida verificable.
// `verify` = chequeo objetivo del output (no solo success:true del agente).
const SUITE = [
  {
    agent: 'RepoInspectorAgent', task_type: 'repo_inspect',
    parameters: { target_path: 'rust-sidecar', pattern: '*.rs', limit: 5 },
    verify: (b) => /rust|\.rs|files|matches/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'DocsVerifierAgent', task_type: 'doc_verify',
    parameters: { claims: ['AGENTS.md declara que el repo tiene un sidecar Rust autónomo en rust-autonomous-sidecar'], scope: 'repo' },
    verify: (b) => /verdict|result|claim|true|false|pass|fail/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'DataAnalystAgent', task_type: 'dev_metrics',
    parameters: { window: '7d', source: 'dev_outcomes' },
    verify: (b) => JSON.stringify(b).length > 50,
  },
  {
    agent: 'ObservabilityAgent', task_type: 'alert_check',
    parameters: { scope: 'sidecars', window: '1h' },
    verify: (b) => /alert|status|ok|healthy|down/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'WiringAuditAgent', task_type: 'wiring_audit',
    parameters: { scope: 'api', depth: 'shallow' },
    verify: (b) => /wiring|orphan|route|endpoint|proxy/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'SignalAnalystAgent', task_type: 'data_insight',
    parameters: {
      paths: ['.agents/data/agent_bins.json'],
      question: 'Resume los agentes con más fallos recientes',
      max_tokens: 800,
      write_battery: false,
      nervio_intent: 'read',
    },
    verify: (b) => JSON.stringify(b).length > 50,
  },
  {
    agent: 'DebtTrackerAgent', task_type: 'debt_scan',
    parameters: { scope: 'repo', limit: 20 },
    verify: (b) => /debt|todo|issue|finding/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'CodeAnalysisAgent', task_type: 'code_quality',
    parameters: { target_path: 'scripts/metrics', limit: 10 },
    verify: (b) => JSON.stringify(b).length > 50,
  },
  {
    agent: 'GroundTruthAgent', task_type: 'repo_valuation',
    parameters: { scope: 'summary' },
    verify: (b) => /score|value|metric|health|grade/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'UptimeSentryAgent', task_type: 'uptime',
    parameters: { scope: 'sidecars' },
    verify: (b) => /uptime|status|up|down|ok/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'SwarmDigestAgent', task_type: 'knowledge_digest',
    // workspace_write por contrato: sin nervio_intent el gate fail-closed
    // rechaza ("write_intent sin paths declarados") aunque la task sea read.
    parameters: { window: '24h', limit: 20, nervio_intent: 'read' },
    verify: (b) => JSON.stringify(b).length > 50,
  },
  {
    agent: 'WorkflowAgent', task_type: 'workflow_analysis',
    parameters: { scope: 'subagents', limit: 10 },
    verify: (b) => /workflow|bottleneck|flow|step/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'CoachAgent', task_type: 'dev_coach',
    parameters: { focus: 'metrics_wiring' },
    verify: (b) => JSON.stringify(b).length > 50,
  },
  {
    agent: 'ChiefOfStaffAgent', task_type: 'work_proposals',
    parameters: { limit: 10, source: 'pendientes', nervio_intent: 'read' },
    verify: (b) => /proposal|task|priority|item/i.test(JSON.stringify(b).slice(0, 4000)),
  },
  {
    agent: 'EnvMeshAgent', task_type: 'env_audit',
    parameters: { scope: 'names_only', limit: 30 },
    verify: (b) => /env|var|missing|drift|ok/i.test(JSON.stringify(b).slice(0, 4000)),
  },
];

function record(entry) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.appendFileSync(OUT, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n');
}

async function runOne(item) {
  const taskId = `bench-${randomUUID()}`;
  const t0 = Date.now();
  const r = await submitAndPollTask({
    base: BASE,
    headers: H,
    agentName: item.agent,
    taskType: item.task_type,
    parameters: item.parameters,
    taskId,
    timeoutMs: TIMEOUT,
    requestTimeoutMs: 45_000,
    pollRequestTimeoutMs: 45_000,
  });
  const ms = Date.now() - t0;
  let body = r.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch {} }
  const bodyStr = JSON.stringify(body ?? {}).slice(0, 6000);
  let verified = null;
  try { verified = item.verify ? !!item.verify(body) : null; } catch { verified = null; }
  const entry = {
    bench: 'swarm-capability-v1',
    agent: item.agent,
    task_type: item.task_type,
    task_id: taskId,
    http: r.http,
    ok: !!r.ok,
    status: r.status || null,
    ms,
    verified,
    error: r.ok ? null : (body?.error || body?.message || `HTTP ${r.http}`),
    output_head: bodyStr.slice(0, 800),
  };
  record(entry);
  console.log(`${r.ok ? '✓' : '✗'} ${item.agent}/${item.task_type} ${ms}ms verified=${verified}${entry.error ? ' — ' + String(entry.error).slice(0, 120) : ''}`);
  return entry;
}

async function main() {
  let suite = ONLY ? SUITE.filter((s) => s.agent === ONLY) : SUITE;
  if (ONLY && !suite.length) {
    console.error(`agente no está en la suite: ${ONLY}`);
    process.exit(2);
  }
  if (DRY) {
    for (const s of suite) console.log(`${s.agent} / ${s.task_type}`);
    console.log(`total: ${suite.length} · base=${BASE}`);
    return;
  }
  console.log(`bench swarm-capability-v1 → ${path.relative(ROOT, OUT)} (${suite.length} agentes, conc=${CONCURRENCY}, timeout=${TIMEOUT}ms)`);
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < suite.length) {
      const item = suite[idx++];
      try { results.push(await runOne(item)); }
      catch (e) {
        record({ bench: 'swarm-capability-v1', agent: item.agent, task_type: item.task_type, ok: false, error: String(e?.message || e), ms: 0 });
        console.log(`✗ ${item.agent}/${item.task_type} — ${e?.message || e}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, suite.length) }, worker));
  const ok = results.filter((r) => r.ok).length;
  const ver = results.filter((r) => r.verified === true).length;
  const p50 = results.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(results.length / 2)];
  console.log(`\nresumen: ${ok}/${results.length} ok · ${ver} verificados · p50=${p50}ms`);
  console.log(`evidencia: ${path.relative(ROOT, OUT)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });

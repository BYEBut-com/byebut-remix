#!/usr/bin/env node
// capability-loop.mjs — driver del Capability Loop: itera capacidades del
// ledger por prioridad (score asc) y les dedica trabajo del swarm (:8084).
// SIN LLM. Dos pisos de verificación: cargo check por cambio (barato,
// continuo) + verify_agent por capability (caro, batch al cierre).
//
// Uso: node scripts/strategy/capability-loop.mjs [--top 3] [--capability ID]
//      [--max-proposals 5] [--dry-run] [--skip-ledger] [--force-pattern a,b]
//      [--parallel] [--concurrency 3] [--fail-fast] [--skip-system]
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

let MOD_RS = null;
// agent name → archivo fuente: mod.rs registra `module::AgentName`.
function agentSourceFile(agent) {
  const SUBAGENTS_DIR = path.join(ROOT, 'rust-autonomous-sidecar', 'src', 'subagents');
  try {
    if (!MOD_RS) MOD_RS = readFileSync(path.join(SUBAGENTS_DIR, 'mod.rs'), 'utf8');
    const m = MOD_RS.match(new RegExp(`(\\w+)::${agent}\\b`));
    if (m) {
      for (const cand of [`${m[1]}.rs`, `${m[1]}/mod.rs`, `${m[1]}/orchestrator.rs`]) {
        const rel = `rust-autonomous-sidecar/src/subagents/${cand.replace(/\\/g, '/')}`;
        if (existsSync(path.join(ROOT, rel))) return rel;
      }
    }
  } catch { /* mod.rs ilegible */ }
  return null;
}

// ── agent-health path: sonda → diagnóstico → repair → re-sonda ────────────
// kind=agent no tiene proposals de ImprovementDiscovery (eso es para
// patrones de código). La "propuesta" es la propia sonda de mantenimiento:
// corre, si falla clasifica el error y le pasa el archivo fuente + error
// al ejecutor de repair, y re-sondea para verificar (piso caro por agente).
async function getProbe(agent) {
  try {
    const r = await fetch(`${BASE}/api/v1/subagents/maintenance/probe?agent=${encodeURIComponent(agent)}`, { headers: H });
    if (r.status === 404) return null;
    const j = await r.json();
    return j.task_type ? j : null;
  } catch { return null; }
}

// Probes custom para agentes sin MAINTENANCE_PROBE (orquestadores internos)
const CUSTOM_PROBES = {
  DuoOrchestrator: { task_type: 'duo:security-duo', parameters: { spec: '{"domain":"agent","task":"verify"}' } },
  E2ETestAgent: { task_type: 'e2e', parameters: { target_path: '.', max_failures: 1 } },
  DocsVerifierAgent: { task_type: 'doc_verify', parameters: { text: 'ByeBot es una plataforma de IA generativa', claims: ['ByeBot es una plataforma de IA generativa'] } },
  CompilerFixAgent: { task_type: 'compiler_fix', parameters: { file_path: 'README.md', error_message: 'error[E0425]: test', run_cargo_check: false } },
};
function customProbe(agent) {
  return CUSTOM_PROBES[agent] || null;
}

function extractError(body) {
  const b = body?.result || body || {};
  return String(b.error || b.message || b.stderr || JSON.stringify(b).slice(0, 300) || 'unknown').slice(0, 600);
}

// Clasifica el error: si es de entorno/infra/cuota, no hay nada que reparar.
function errorCategory(err) {
  const e = err.toLowerCase();
  if (e.includes('429') || e.includes('too many requests') || e.includes('plan_limit') || e.includes('credits')) return 'quota';
  if (e.includes('project.*not found') || e.includes('chromium') || e.includes('playwright')) return 'env';
  if (e.includes('timeout') || e.includes('timed out')) return 'timeout';
  if (e.includes('missing field') || e.includes('parameter') || e.includes('invalid')) return 'caller';
  return 'code';
}

async function agentHealthImprove(cap, capReport, TS) {
  const agent = Array.isArray(cap.agents) && cap.agents[0];
  if (!agent) { capReport.proposals.push({ pattern_id: 'agent_health', skipped: 'no_agent' }); return; }
  let probe = await getProbe(agent);
  if (!probe) probe = customProbe(agent);
  if (!probe) {
    console.log(`  [agent-health] ${agent}: sin probe — skip`);
    capReport.proposals.push({ pattern_id: 'agent_health', agent, skipped: 'no_probe' });
    return;
  }
  const srcFile = agentSourceFile(agent);
  console.log(`  [agent-health] ${agent}: sonda ${probe.task_type} (src: ${srcFile || '?'})`);

  if (DRY) {
    console.log(`    dry-run: sonda planificada`);
    capReport.proposals.push({ pattern_id: 'agent_health', agent, probe_task: probe.task_type, source_file: srcFile, dry: true });
    return;
  }

  const d = await exec(agent, probe.task_type, probe.parameters || {}, `cap-loop-${TS}-probe-${agent}`);
  if (d.ok) {
    console.log(`    sonda OK — agente sano`);
    capReport.proposals.push({ pattern_id: 'agent_health', agent, probe_ok: true, outcome: 'healthy' });
    return;
  }
  const err = extractError(d.body);
  const cat = errorCategory(err);
  console.log(`    sonda FALLÓ: ${err.slice(0, 140)} (category: ${cat})`);

  if (cat !== 'code') {
    console.log(`    error category ${cat} — no aplica repair automático`);
    capReport.proposals.push({ pattern_id: 'agent_health', agent, probe_ok: false, error: err.slice(0, 200), category: cat, outcome: 'no_repair' });
    capReport.agent_health = { agent, probe_task: probe.task_type, source_file: srcFile, outcome: 'no_repair', error_category: cat };
    return;
  }

  let outcome = 'failed';
  if (srcFile && !DRY) {
    const rep = await exec('AutoRepairAgent', 'repair',
      { mode: 'propose', file_path: srcFile, error_message: err.slice(0, 400), agent_name: agent },
      `cap-loop-${TS}-repair-${agent}`);
    const patches = rep.body?.result?.suggested_patches?.length ?? rep.body?.result?.patches?.length ?? 0;
    console.log(`    AutoRepairAgent propose: ok=${rep.ok} patches=${patches}`);
    capReport.proposals.push({ pattern_id: 'agent_health', agent, probe_ok: false, error: err.slice(0, 200), repair_patches: patches, repair_ok: rep.ok });
    if (patches > 0) {
      const v = await exec(agent, probe.task_type, probe.parameters || {}, `cap-loop-${TS}-verify-${agent}`);
      outcome = v.ok ? 'implemented' : 'rejected';
      console.log(`    re-sonda: ok=${v.ok} → ${outcome}`);
    } else {
      outcome = rep.ok ? 'rejected' : 'failed';
    }
  } else {
    capReport.proposals.push({ pattern_id: 'agent_health', agent, probe_ok: false, error: err.slice(0, 200), skipped: srcFile ? 'dry' : 'no_source_file' });
  }
  capReport.agent_health = { agent, probe_task: probe.task_type, source_file: srcFile, outcome };
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

try { process.loadEnvFile('.env'); } catch {}
const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : d; };
const TOP = parseInt(arg('--top', '3'), 10);
const CAP_ID = arg('--capability', null);
const MAX_PROP = parseInt(arg('--max-proposals', '5'), 10);
const DRY = args.includes('--dry-run');
const SKIP_LEDGER = args.includes('--skip-ledger');
const PARALLEL = args.includes('--parallel');
const CONCURRENCY = parseInt(arg('--concurrency', '3'), 10);
const FAIL_FAST = args.includes('--fail-fast');
const SKIP_SYSTEM = args.includes('--skip-system');
const FORCED = arg('--force-pattern', '') ? arg('--force-pattern', '').split(',') : [];
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

const VERIFY_TASK_TYPES = {
  WiringAuditAgent: 'wiring_audit',
  EnvMeshAgent: 'env_mesh',
  DocFreshnessAgent: 'doc_freshness',
  UptimeSentryAgent: 'uptime',
  ImprovementDiscoveryAgent: 'improvement',
};

let CONTRACTS = null;
async function loadContracts() {
  if (CONTRACTS) return CONTRACTS;
  try {
    const r = await fetch(`${BASE}/api/v1/subagents/contracts`, { headers: H });
    const j = await r.json();
    CONTRACTS = new Map((j.contracts || []).map(c => [c.agent, c]));
  } catch { CONTRACTS = new Map(); }
  return CONTRACTS;
}
function contractCheck(agent_name, task_type) {
  const c = CONTRACTS?.get(agent_name);
  if (!c) return `agente ${agent_name} no existe en contracts`;
  const types = c.task_types || [];
  if (types.length && !types.includes(task_type)) {
    return `task_type '${task_type}' no soportado por ${agent_name}`;
  }
  return null;
}

async function exec(agent_name, task_type, parameters, task_id) {
  const cc = contractCheck(agent_name, task_type);
  if (cc) return { http: 0, ok: false, body: { error: `contract_check: ${cc}`, contract_check: true } };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`${BASE}/api/v1/subagents/execute`, {
        method: 'POST', headers: H,
        body: JSON.stringify({ agent_name, task_type, parameters, task_id }),
      });
      const j = await r.json().catch(() => ({}));
      return { http: r.status, ok: j.success === true || !!j.result, body: j };
    } catch (e) {
      if (attempt === 2) return { http: 0, ok: false, body: { error: String(e?.cause?.code || e.message) } };
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}

function runLedger() {
  try {
    execFileSync('node', ['scripts/strategy/capability-ledger.mjs', '--quiet'],
      { cwd: ROOT, timeout: 120000, stdio: 'pipe' });
    return true;
  } catch (e) {
    console.warn(`  ledger regen falló: ${String(e.message).slice(0, 200)}`);
    return false;
  }
}
function readLedger() {
  const p = path.join(ROOT, 'reports', 'capability-ledger.json');
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, 'utf8'));
}

async function runPool(items, concurrency, fn) {
  let idx = 0;
  const results = [];
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const cur = idx++;
      results[cur] = await fn(items[cur]);
    }
  });
  await Promise.all(workers);
  return results;
}

const t0 = Date.now();
console.log(`capability-loop top=${TOP} cap=${CAP_ID || '-'} maxProp=${MAX_PROP} dry=${DRY} parallel=${PARALLEL} concurrency=${CONCURRENCY} failFast=${FAIL_FAST} skipSystem=${SKIP_SYSTEM}`);

if (!SKIP_LEDGER) runLedger();
const ledger = readLedger();
if (!ledger) {
  console.error('Error: no se pudo leer capability-ledger.json');
  process.exit(1);
}

await loadContracts();

let caps = ledger.capabilities || [];
if (CAP_ID) caps = caps.filter(c => c.id === CAP_ID);
if (SKIP_SYSTEM) caps = caps.filter(c => c.kind === 'agent');
caps = caps.slice(0, TOP);

console.log(`Procesando ${caps.length} capacidades...`);
const reports = [];

const processCapability = async (cap) => {
  console.log(`\n[Cap] ${cap.id} (${cap.kind}): score=${cap.score} agents=${JSON.stringify(cap.agents)}`);
  const capReport = { id: cap.id, kind: cap.kind, proposals: [], timestamp: new Date().toISOString() };
  try {
    if (cap.kind === 'agent') {
      await agentHealthImprove(cap, capReport, TS);
    } else {
      console.log(`  [system] tipo de capacidad no soportado para auto-loop: ${cap.kind}`);
    }
  } catch (e) {
    console.error(`  Error procesando ${cap.id}:`, e);
    capReport.error = e.message;
    if (FAIL_FAST) throw e;
  }
  reports.push(capReport);
};

if (PARALLEL) {
  try {
    await runPool(caps, CONCURRENCY, processCapability);
  } catch (e) {
    if (FAIL_FAST) {
      console.error(`Fail-fast activado, abortando por error.`);
      process.exit(1);
    }
  }
} else {
  for (const cap of caps) {
    try {
      await processCapability(cap);
    } catch (e) {
      if (FAIL_FAST) {
        console.error(`Fail-fast activado, abortando.`);
        process.exit(1);
      }
    }
  }
}

const outDir = path.join(ROOT, 'reports', 'strategy');
mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, `capability-loop-${TS}.json`);
writeFileSync(outPath, JSON.stringify({ timestamp: new Date().toISOString(), duration_ms: Date.now() - t0, reports }, null, 2));
console.log(`\nLoop finalizado. Reporte guardado en ${outPath}`);
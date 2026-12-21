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
import { classifyExecutionOutcome, improvementWriteScope, matchesCapability, paramsFor } from './proposal-params.mjs';
import { submitAndPollTask } from './capability-loop-http.mjs';
import { withNervioWrite } from '../nervio/emit-intent.mjs';
import { resolveAutonomousSidecarBaseUrl } from '../setup/active-sidecar-url.mjs';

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
  const r = await fetch(`${BASE}/api/v1/subagents/maintenance/probe?agent=${encodeURIComponent(agent)}`, {
    headers: H,
    signal: AbortSignal.timeout(10_000),
  });
  if (r.status === 404) return null;
  const j = await r.json();
  if (!r.ok) throw new Error(`maintenance probe HTTP ${r.status}: ${j.error || 'sin detalle'}`);
  return j.task_type ? j : null;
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
  const detail = typeof b.detail === 'string' ? b.detail : b.detail ? JSON.stringify(b.detail) : '';
  const message = [b.error || b.message, detail, b.stderr].filter(Boolean).join(': ')
    || JSON.stringify(b).slice(0, 300)
    || 'unknown';
  return String(message).slice(0, 600);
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
  // :8084 puede tardar >10s bajo carga (builds, CPU alta) — un retry
  // evita marcar el cron como fallido por un timeout transitorio.
  let r;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      r = await fetch(`${BASE}/api/v1/subagents/contracts`, {
        headers: H,
        signal: AbortSignal.timeout(60_000),
      });
      break;
    } catch (e) {
      if (attempt === 2) throw e;
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
    }
  }
  const j = await r.json();
  if (!r.ok) throw new Error(`contracts HTTP ${r.status}: ${j.error || 'sin detalle'}`);
  const contracts = j.contracts || j.agents;
  if (!Array.isArray(contracts)) throw new Error('contracts devolvió un schema inesperado');
  CONTRACTS = new Map(contracts.map(c => [c.agent || c.name, c]));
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
  const requestParameters = agent_name === 'ImprovementDiscoveryAgent'
    ? improvementWriteScope(parameters)
    : parameters;
  return submitAndPollTask({
    base: BASE,
    headers: H,
    agentName: agent_name,
    taskType: task_type,
    parameters: requestParameters,
    taskId: task_id,
  });
}

function runLedger() {
  try {
    execFileSync('node', ['scripts/strategy/capability-ledger.mjs', '--quiet'],
      { cwd: ROOT, timeout: 120000, stdio: 'pipe', windowsHide: true });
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

function resultFrom(execution) {
  const body = execution.body || {};
  return body.result?.result || body.result || body;
}

function readPatternStats() {
  const statsPath = path.join(ROOT, 'reports', 'improvement-pattern-stats.json');
  if (!existsSync(statsPath)) return {};
  return JSON.parse(readFileSync(statsPath, 'utf8')).patterns || {};
}

async function scanImprovements() {
  const scan = await exec(
    'ImprovementDiscoveryAgent',
    'improvement',
    { mode: 'scan', max_files: 250, max_proposals: Math.max(TOP * MAX_PROP, 10), include_reports: true },
    `cap-loop-${TS}-scan`,
  );
  const result = resultFrom(scan);
  const proposals = result.proposals || result.top_proposals || [];
  if (!Array.isArray(proposals)) throw new Error('ImprovementDiscoveryAgent devolvió proposals con formato inválido');
  return { scan, proposals };
}

async function improveFromProposals(cap, proposals, capReport, patternStats, seenProposals) {
  const matched = proposals.filter(proposal => matchesCapability(cap, proposal)).slice(0, MAX_PROP);
  capReport.discovery = { matched: matched.length, total: proposals.length };
  for (const [index, proposal] of matched.entries()) {
    const patternId = proposal.pattern_id;
    const executor = patternId === 'deprecated_module_referenced'
      ? 'WarningCleanerAgent'
      : (proposal.suggested_executor || 'AutoRepairAgent');
    const stats = patternStats[patternId];
    if (!FORCED.includes(patternId) && stats && (stats.failed || 0) >= 4 && (stats.implemented || 0) === 0) {
      capReport.proposals.push({ proposal: proposal.id, pattern_id: patternId, executor, skipped: 'circuit_open' });
      continue;
    }
    if (proposal.id && seenProposals.has(proposal.id)) {
      capReport.proposals.push({ proposal: proposal.id, pattern_id: patternId, executor, skipped: 'already_processed' });
      continue;
    }
    if (proposal.id) seenProposals.add(proposal.id);

    const mapped = paramsFor(executor, proposal, ROOT);
    if (!mapped) {
      capReport.proposals.push({ proposal: proposal.id, pattern_id: patternId, executor, skipped: 'no_params_mapping' });
      continue;
    }
    if (DRY) {
      capReport.proposals.push({ proposal: proposal.id, pattern_id: patternId, executor, dry: true });
      continue;
    }

    const taskId = `cap-loop-${TS}-${cap.id.replace(/[^a-zA-Z0-9-]/g, '-')}-p${index}`;
    const execution = await exec(mapped.agent, mapped.type, mapped.params, taskId);
    const result = resultFrom(execution);
    // pending_approval del capability gate = propuesta mutante que espera
    // decisión humana (repair-approvals). No es fallo del executor ni del
    // patrón: se reporta deferred y NO se graba en el bandit (record_outcome
    // solo acepta implemented|rejected|failed y 'failed' envenenaría el
    // circuit_open con >=4 fallos).
    const pendingApproval = !execution.ok
      && /pending_approval/.test(JSON.stringify(execution.body || {}));
    const outcome = pendingApproval ? 'pending_human' : classifyExecutionOutcome(execution, result);
    const record = pendingApproval ? { ok: true, skipped: 'pending_human' } : await exec(
      'ImprovementDiscoveryAgent',
      'improvement',
      { mode: 'record_outcome', pattern_id: patternId, outcome },
      `${taskId}-outcome`,
    );
    const report = {
      proposal: proposal.id,
      pattern_id: patternId,
      executor: mapped.agent,
      ok: execution.ok,
      pending_human: pendingApproval || undefined,
      outcome,
      record_ok: record.ok,
      error: execution.ok ? undefined : extractError(execution.body),
      result: {
        files_written: result.files_written || result.changed_files || [],
        suggested_patches: result.suggested_patches?.length || result.patches?.length || 0,
      },
    };
    capReport.proposals.push(report);
    console.log(`  [proposal] ${patternId}: ${mapped.agent} ok=${execution.ok} outcome=${outcome} record=${record.ok}`);
  }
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

if (!SKIP_LEDGER && !runLedger()) {
  console.error('Error: no se pudo generar el ledger inicial');
  process.exit(1);
}
const ledger = readLedger();
if (!ledger) {
  console.error('Error: no se pudo leer capability-ledger.json');
  process.exit(1);
}

try {
  await loadContracts();
} catch (error) {
  console.error(`No se pudo cargar contracts de ${BASE}: ${error.message}`);
  process.exit(1);
}
const discovery = await scanImprovements();
if (!discovery.scan.ok) {
  console.error(`ImprovementDiscoveryAgent scan falló: ${extractError(discovery.scan.body)}`);
  process.exitCode = 1;
}
const patternStats = readPatternStats();
const seenProposals = new Set();

let caps = ledger.capabilities || [];
if (CAP_ID) caps = caps.filter(c => c.id === CAP_ID);
if (SKIP_SYSTEM) caps = caps.filter(c => c.kind === 'agent');
if (!discovery.scan.ok) caps = [];
caps = caps.slice(0, TOP);

console.log(`Procesando ${caps.length} capacidades...`);
const reports = [];

const processCapability = async (cap) => {
  console.log(`\n[Cap] ${cap.id} (${cap.kind}): score=${cap.score} agents=${JSON.stringify(cap.agents)}`);
  const capReport = { id: cap.id, kind: cap.kind, proposals: [], timestamp: new Date().toISOString() };
  try {
    if (!discovery.scan.ok) {
      capReport.discovery_error = extractError(discovery.scan.body);
    } else {
      await improveFromProposals(cap, discovery.proposals, capReport, patternStats, seenProposals);
    }
    if (cap.kind === 'agent') {
      await agentHealthImprove(cap, capReport, TS);
    } else {
      const verifyAgent = cap.improve_with?.verify_agent;
      const verifyType = VERIFY_TASK_TYPES[verifyAgent] || (verifyAgent === 'ImprovementDiscoveryAgent' ? 'improvement' : null);
      if (verifyAgent && verifyType) {
        if (DRY) {
          capReport.verification = { agent: verifyAgent, task_type: verifyType, dry: true };
          console.log(`  [verify] ${verifyAgent}: dry-run, dispatch omitido`);
        } else {
          const verification = await exec(
            verifyAgent,
            verifyType,
            cap.improve_with.verify_params || {},
            `cap-loop-${TS}-verify-${cap.id.replace(/[^a-zA-Z0-9-]/g, '-')}`,
          );
          capReport.verification = {
            agent: verifyAgent,
            task_type: verifyType,
            ok: verification.ok,
            error: verification.ok ? undefined : extractError(verification.body),
          };
          console.log(`  [verify] ${verifyAgent}: ok=${verification.ok}`);
        }
      }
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

if (!SKIP_LEDGER && !runLedger()) {
  console.error('Error: falló la regeneración del ledger post-loop');
  for (const report of reports) report.ledger_refresh_error = true;
}
const afterLedger = readLedger();
for (const report of reports) {
  const before = ledger.capabilities.find(cap => cap.id === report.id)?.score;
  const after = afterLedger?.capabilities?.find(cap => cap.id === report.id)?.score;
  report.score_delta = Number.isFinite(before) && Number.isFinite(after)
    ? { before, after, delta: Math.round((after - before) * 100) / 100 }
    : null;
}

const outPath = path.join(ROOT, 'reports', 'strategy', `capability-loop-${TS}.json`);
await withNervioWrite({
  task: `capability-loop-${TS}-report`,
  paths: [path.relative(ROOT, outPath)],
  note: 'Persistir resultados y delta de capabilities',
  write: async () => {
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify({
      timestamp: new Date().toISOString(),
      duration_ms: Date.now() - t0,
      scan: { ok: discovery.scan.ok, total_proposals: discovery.proposals.length },
      score_deltas: reports.map(({ id, score_delta }) => ({ id, score_delta })),
      reports,
    }, null, 2));
  },
});
console.log(`\nLoop finalizado. Reporte guardado en ${outPath}`);
if (
  !discovery.scan.ok
  || reports.some(report => report.error || report.verification?.ok === false
    || report.proposals.some(proposal => !proposal.pending_human
      && ((proposal.ok === false) || proposal.record_ok === false)))
) {
  process.exitCode = 1;
}
#!/usr/bin/env node
// RAG↔OUTCOME correlator — joins knowledge injections (rag_usage.jsonl,
// written by canonical_rag::format_few_shot_for) with agent outcomes
// (prediction_feedback.jsonl agentperf:* records) by caller + time window.
//
// Methodology (declared, approximate — correlation ≠ causation):
//   For each outcome record at time T from agent A, knowledge records
//   injected by caller==A within [T-WINDOW, T] are "exposures" of that
//   outcome. caller=="unknown" events count as weak attribution only.
//
// Usage:
//   node scripts/agent-observer/rag_correlation.mjs            # report stdout
//   node scripts/agent-observer/rag_correlation.mjs --json out.json
//   node scripts/agent-observer/rag_correlation.mjs --prune   # dry-run poda
//   node scripts/agent-observer/rag_correlation.mjs --prune --apply
//
// Poda (conservadora, reversible): un knowledge id entra a cuarentena solo
// si outcomes >= PRUNE_MIN_OUTCOMES (default 5) Y success_rate < 0.30
// Y mean_accuracy < 0.45. Los records se MUEVEN a
// .agents/training/quarantine/rag_pruned_{fecha}.jsonl — nunca se borran.
// Solo ids con dedup_key real (los "auto:*" de docs no se pueden mapear
// a líneas JSONL → se reportan pero no se tocan).
//
// Env: RAG_CORR_WINDOW_MS (default 1800000 = 30min),
//      RAG_CORR_MIN_OUTCOMES (default 3 — ids con menos outcomes no rankean),
//      PRUNE_MIN_OUTCOMES (default 5), PRUNE_MAX_SUCCESS (default 0.30),
//      PRUNE_MAX_ACCURACY (default 0.45).

import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// --bg: re-spawn detached and return immediately so lifecycle hooks never
// block on the ~55MB feedback scan. Defaults write rag_correlation_latest.json.
if (process.argv.includes('--bg')) {
  const self = fileURLToPath(import.meta.url);
  const child = spawn(process.execPath, [self], {
    detached: true, stdio: 'ignore', cwd: ROOT, windowsHide: true,
  });
  child.unref();
  process.exit(0);
}
const USAGE_FILE = join(ROOT, '.agents', 'training', 'rag_usage.jsonl');
const FEEDBACK_FILE = join(ROOT, '.agents', 'training', 'canonical', 'self_generated', 'prediction_feedback.jsonl');
const OUT_DEFAULT = join(ROOT, '.agents', 'data', 'rag_correlation_latest.json');

const WINDOW_MS = parseInt(process.env.RAG_CORR_WINDOW_MS || '1800000', 10);
const MIN_OUTCOMES = parseInt(process.env.RAG_CORR_MIN_OUTCOMES || '3', 10);
const jsonIdx = process.argv.indexOf('--json');
const OUT_FILE = jsonIdx >= 0 ? process.argv[jsonIdx + 1] : OUT_DEFAULT;
const PRUNE = process.argv.includes('--prune');
const PRUNE_APPLY = process.argv.includes('--apply');
const PRUNE_MIN_OUTCOMES = parseInt(process.env.PRUNE_MIN_OUTCOMES || '5', 10);
const PRUNE_MAX_SUCCESS = parseFloat(process.env.PRUNE_MAX_SUCCESS || '0.30');
const PRUNE_MAX_ACCURACY = parseFloat(process.env.PRUNE_MAX_ACCURACY || '0.45');
const SELF_GEN = join(ROOT, '.agents', 'training', 'canonical', 'self_generated');
const QUARANTINE_DIR = join(ROOT, '.agents', 'training', 'quarantine');

function* jsonl(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try { yield JSON.parse(t); } catch { /* skip */ }
  }
}

// ── 1. Load usage events ──────────────────────────────────────────────
const usage = [];
for (const u of jsonl(USAGE_FILE)) {
  if (typeof u.ts !== 'number' || !u.id) continue;
  usage.push({
    ts: u.ts,
    id: String(u.id),
    domain: String(u.domain || ''),
    source_file: String(u.source_file || ''),
    caller: String(u.caller || 'unknown'),
    query_head: String(u.query_head || '').slice(0, 120),
  });
}
usage.sort((a, b) => a.ts - b.ts);

// ── 2. Load outcome events (agentperf + cualquier feedback con outcome) ──
const outcomes = [];
for (const f of jsonl(FEEDBACK_FILE)) {
  const eo = f?.expected_output;
  if (!eo || (eo.was_successful == null && eo.feedback_accuracy == null)) continue;
  const recorded = f?.metadata?.recorded_at;
  const t = recorded ? Date.parse(recorded) : NaN;
  if (!Number.isFinite(t)) continue;
  const dedup = String(f?.metadata?.dedup_key || '');
  // agentperf:{Agent}:{task_type}:{uuid} → agent = segundo segmento
  const agent = dedup.startsWith('agentperf:')
    ? dedup.split(':')[1] || 'unknown'
    : String(f?.metadata?.agent || f?.input?.agent || 'unknown');
  outcomes.push({
    ts: t,
    agent,
    domain: String(f?.metadata?.domain || f?.domain || ''),
    success: eo.was_successful == null ? null : !!eo.was_successful,
    accuracy: typeof eo.feedback_accuracy === 'number' ? eo.feedback_accuracy : null,
  });
}
outcomes.sort((a, b) => a.ts - b.ts);

// ── 3. Join: outcome ← usage del mismo caller en ventana previa ────────
// Normalización de namespace: rag_usage caller puede venir como
// "auto:ContextBrokerAgent" (inyección automática) mientras el outcome
// agentperf parsea "ContextBrokerAgent". Se strippea el prefijo "auto:"
// en AMBOS lados para que matcheen.
const normalizeAgent = (name) => String(name || 'unknown').replace(/^auto:/, '');

const byCaller = new Map();
for (const u of usage) {
  const key = normalizeAgent(u.caller);
  if (!byCaller.has(key)) byCaller.set(key, []);
  byCaller.get(key).push(u);
}

const kid = new Map(); // id → aggregate
function agg(id, domain, source_file, caller) {
  if (!kid.has(id)) {
    kid.set(id, {
      id, domain, source_file, callers: new Set(),
      exposures: 0, strong_exposures: 0,
      outcomes: 0, acc_sum: 0, acc_n: 0, succ_n: 0, fail_n: 0,
    });
  }
  const a = kid.get(id);
  a.exposures += 1;
  a.callers.add(caller);
  return a;
}

// exposures = inyecciones REALES (una por evento usage), no por outcome.
for (const u of usage) {
  const a = agg(u.id, u.domain, u.source_file, u.caller);
  if (u.caller !== 'unknown') a.strong_exposures += 1;
}

// Aplica UN outcome a un knowledge id una sola vez (antes se sumaba por
// cada usage event en ventana → un id inyectado 50 veces + 1 outcome
// contaba outcomes=50).
function applyOutcome(a, o) {
  a.outcomes += 1;
  if (o.accuracy != null) { a.acc_sum += o.accuracy; a.acc_n += 1; }
  if (o.success === true) a.succ_n += 1;
  else if (o.success === false) a.fail_n += 1;
}

let matchedOutcomes = 0;
for (const o of outcomes) {
  const lo = o.ts - WINDOW_MS;
  const agentKey = normalizeAgent(o.agent);
  const candidates = byCaller.get(agentKey) || [];
  // Set de knowledge ids expuestos en la ventana — dedup por id.
  const hitIds = new Set();
  for (const u of candidates) {
    if (u.ts < lo) continue;
    if (u.ts > o.ts) break;
    hitIds.add(u.id);
  }
  for (const id of hitIds) {
    const a = kid.get(id);
    if (a) applyOutcome(a, o);
  }
  // Weak attribution: solo si el agente no tiene caller propio registrado
  // o no hubo match fuerte — eventos "unknown" dentro de la ventana.
  if (hitIds.size === 0) {
    const unk = byCaller.get('unknown') || [];
    const unkIds = new Set();
    for (const u of unk) {
      if (u.ts < lo) continue;
      if (u.ts > o.ts) break;
      unkIds.add(u.id);
    }
    for (const id of unkIds) {
      const a = kid.get(id);
      if (a) applyOutcome(a, o);
    }
  } else {
    matchedOutcomes += 1;
  }
}

// ── 4. Aggregate + rank ───────────────────────────────────────────────
const knowledge = [...kid.values()]
  .map((a) => ({
    id: a.id,
    domain: a.domain,
    source_file: a.source_file,
    callers: [...a.callers],
    exposures: a.exposures,
    strong_exposures: a.strong_exposures,
    outcomes: a.outcomes,
    mean_accuracy: a.acc_n ? +(a.acc_sum / a.acc_n).toFixed(4) : null,
    success_rate: (a.succ_n + a.fail_n) ? +(a.succ_n / (a.succ_n + a.fail_n)).toFixed(4) : null,
  }))
  .sort((a, b) => b.outcomes - a.outcomes || b.exposures - a.exposures);

const byDomain = new Map();
for (const k of knowledge) {
  const d = k.domain || '(none)';
  if (!byDomain.has(d)) byDomain.set(d, { domain: d, ids: 0, exposures: 0, outcomes: 0, acc: [] });
  const e = byDomain.get(d);
  e.ids += 1; e.exposures += k.exposures; e.outcomes += k.outcomes;
  if (k.mean_accuracy != null) e.acc.push(k.mean_accuracy);
}
const domains = [...byDomain.values()]
  .map((d) => ({
    ...d,
    acc: undefined,
    mean_accuracy: d.acc.length ? +(d.acc.reduce((s, x) => s + x, 0) / d.acc.length).toFixed(4) : null,
  }))
  .sort((a, b) => b.outcomes - a.outcomes);

const ranked = knowledge.filter((k) => k.outcomes >= MIN_OUTCOMES);
const report = {
  generated_at: new Date().toISOString(),
  methodology: `caller-match + window=${WINDOW_MS}ms; weak=unknown-caller; corr≠causation`,
  window_ms: WINDOW_MS,
  min_outcomes: MIN_OUTCOMES,
  totals: {
    usage_events: usage.length,
    outcome_events: outcomes.length,
    outcomes_with_match: matchedOutcomes,
    knowledge_ids: knowledge.length,
    ranked_ids: ranked.length,
  },
  top_knowledge: ranked.slice(0, 25),
  bottom_knowledge: ranked.length > 25 ? ranked.slice(-10) : [],
  by_domain: domains,
};

mkdirSync(dirname(OUT_FILE), { recursive: true });
writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));

// ── 6. Poda conservadora (cuarentena reversible) ──────────────────────
let pruneSummary = null;
if (PRUNE) {
  const bad = knowledge.filter((k) => {
    if (k.id.startsWith('auto:') || k.outcomes < PRUNE_MIN_OUTCOMES) return false;
    const hasMetric = k.success_rate != null || k.mean_accuracy != null;
    const succBad = k.success_rate == null || k.success_rate < PRUNE_MAX_SUCCESS;
    const accBad = k.mean_accuracy == null || k.mean_accuracy < PRUNE_MAX_ACCURACY;
    return hasMetric && succBad && accBad;
  });

  // Índice file_name → paths reales (self_generated es recursivo).
  const fileIndex = new Map();
  (function walk(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.jsonl')) {
        if (!fileIndex.has(e.name)) fileIndex.set(e.name, []);
        fileIndex.get(e.name).push(p);
      }
    }
  })(SELF_GEN);

  const badIds = new Set(bad.map((k) => k.id));
  const pruned = []; // {file, removed, kept}
  const quarantined = [];
  for (const k of bad) {
    const paths = fileIndex.get(k.source_file) || [];
    for (const path of paths) {
      const lines = readFileSync(path, 'utf8').split('\n');
      const kept = [];
      let removed = 0;
      for (const line of lines) {
        const t = line.trim();
        if (!t) { kept.push(line); continue; }
        let hit = false;
        try {
          const v = JSON.parse(t);
          hit = v?.metadata?.dedup_key === k.id || v?.task_id === k.id;
        } catch { /* keep malformed */ }
        if (hit) {
          removed++;
          quarantined.push(JSON.stringify({
            pruned_at: new Date().toISOString(),
            reason: 'rag_correlation_bad_outcomes',
            stats: { outcomes: k.outcomes, success_rate: k.success_rate, mean_accuracy: k.mean_accuracy },
            record: t,
          }));
        } else {
          kept.push(line);
        }
      }
      if (removed > 0) pruned.push({ file: path, removed, kept_lines: kept.length });
      if (PRUNE_APPLY && removed > 0) {
        writeFileSync(path, kept.join('\n'));
      }
    }
  }
  if (quarantined.length && PRUNE_APPLY) {
    mkdirSync(QUARANTINE_DIR, { recursive: true });
    const qfile = join(QUARANTINE_DIR, `rag_pruned_${new Date().toISOString().slice(0, 10)}.jsonl`);
    appendFileSync(qfile, quarantined.join('\n') + '\n');
  }
  pruneSummary = {
    mode: PRUNE_APPLY ? 'apply' : 'dry-run',
    thresholds: { min_outcomes: PRUNE_MIN_OUTCOMES, max_success: PRUNE_MAX_SUCCESS, max_accuracy: PRUNE_MAX_ACCURACY },
    bad_ids: bad.length,
    bad_id_list: bad.map((k) => ({ id: k.id, outcomes: k.outcomes, success_rate: k.success_rate, mean_accuracy: k.mean_accuracy })),
    files_touched: pruned,
    records_moved_to_quarantine: quarantined.length,
  };
  report.prune = pruneSummary;
  writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));
}

// ── 5. stdout report ──────────────────────────────────────────────────
console.log(`rag_correlation — ${report.totals.usage_events} inyecciones, ` +
  `${report.totals.outcome_events} outcomes, ${matchedOutcomes} con match, ` +
  `${report.totals.ranked_ids} knowledge rankeados (>=${MIN_OUTCOMES} outcomes)`);
console.log(`window=${WINDOW_MS}ms  →  ${OUT_FILE}`);
console.log('\nTOP knowledge (más outcomes asociados):');
for (const k of ranked.slice(0, 10)) {
  console.log(`  ${String(k.outcomes).padStart(4)} out | acc=${k.mean_accuracy ?? '-'} | ${k.domain} | ${k.id.slice(0, 60)}`);
}
if (domains.length) {
  console.log('\nPor dominio:');
  for (const d of domains.slice(0, 10)) {
    console.log(`  ${String(d.outcomes).padStart(5)} out | ids=${d.ids} | acc=${d.mean_accuracy ?? '-'} | ${d.domain}`);
  }
}
if (pruneSummary) {
  console.log(`\nPRUNE (${pruneSummary.mode}): ${pruneSummary.bad_ids} ids malos, ` +
    `${pruneSummary.records_moved_to_quarantine} records ${PRUNE_APPLY ? 'movidos a cuarentena' : 'candidatos (dry-run)'}`);
  for (const b of pruneSummary.bad_id_list.slice(0, 10)) {
    console.log(`  ${b.outcomes} out | succ=${b.success_rate ?? '-'} | acc=${b.mean_accuracy ?? '-'} | ${b.id.slice(0, 70)}`);
  }
  if (!PRUNE_APPLY && pruneSummary.bad_ids > 0) {
    console.log('  → re-correr con --apply para mover a cuarentena');
  }
}

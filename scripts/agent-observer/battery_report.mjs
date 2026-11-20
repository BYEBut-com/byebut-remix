#!/usr/bin/env node
// SCRIBE battery report — fine-tune readiness snapshot from disk.
// No sidecar needed: reads .agents/training/canonical/self_generated/*.jsonl
// plus the Devin event stream counters.
//
// Usage: node scripts/agent-observer/battery_report.mjs [--target 2000]

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CANON = join(ROOT, '.agents', 'training', 'canonical', 'self_generated');
const STREAM = join(ROOT, '.agents', 'data', 'event_stream');
const args = process.argv.slice(2);
const tIdx = args.indexOf('--target');
const TARGET = tIdx >= 0 ? parseInt(args[tIdx + 1], 10) : 2000;
const FINE_TUNE_CONF = 0.7;

function countRecords(file) {
  // One record per line; count lines containing "task_id" (canonical schema).
  let n = 0;
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line.includes('"task_id"')) n++;
    }
  } catch { /* missing file */ }
  return n;
}

function firstDate(file) {
  try {
    const first = readFileSync(file, 'utf8').split('\n').find((l) => l.trim());
    const m = first?.match(/"recorded_at":"([^"]+)"/) || first?.match(/"date":"([^"]+)"/);
    return m ? m[1].slice(0, 10) : null;
  } catch { return null; }
}

function lastDate(file) {
  try {
    const lines = readFileSync(file, 'utf8').trimEnd().split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = lines[i].match(/"recorded_at":"([^"]+)"/) || lines[i].match(/"date":"([^"]+)"/);
      if (m) return m[1].slice(0, 10);
    }
  } catch { /* ignore */ }
  return null;
}

// Confidence-aware fine-tune estimate for battery_inbox (agent executions):
// count records with confidence >= FINE_TUNE_CONF that don't look like noise.
function eligibleEstimate(file) {
  let eligible = 0, total = 0;
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.includes('"task_id"')) continue;
      total++;
      const m = line.match(/"confidence":([0-9.]+)/);
      if (m && parseFloat(m[1]) >= FINE_TUNE_CONF) eligible++;
    }
  } catch { /* missing */ }
  return { total, eligible };
}

console.log('=== ByeBut Battery Report (fine-tune readiness) ===\n');

let grandTotal = 0;
if (existsSync(CANON)) {
  for (const f of readdirSync(CANON).filter((x) => x.endsWith('.jsonl')).sort()) {
    const p = join(CANON, f);
    const n = countRecords(p);
    grandTotal += n;
    const from = firstDate(p), to = lastDate(p);
    const span = from && to ? `  (${from} → ${to})` : '';
    console.log(`  ${f.padEnd(34)} ${String(n).padStart(7)} records${span}`);
  }
}
console.log(`\n  TOTAL self_generated: ${grandTotal} records\n`);

// Provenance tiers — mirrors battery.rs::provenance_tier.
function provenanceTier(rec, isFeedbackFile) {
  const src = String(rec.source || '');
  const ver = rec.metadata?.verification || '';
  const dom = String(rec.domain || '');
  if (isFeedbackFile || src.includes('feedback') || src.includes('verified')) return 'verified';
  if (ver === 'llm_inferred' || src.includes('llm')) return 'llm_distilled';
  if (ver === 'self_reported' || dom.startsWith('agent:') || src.startsWith('agent:')) return 'agent_reported';
  return 'other';
}
{
  const tiers = {};
  if (!existsSync(CANON)) { console.log('  (sin self_generated)\n'); }
  for (const f of existsSync(CANON) ? readdirSync(CANON).filter((x) => x.endsWith('.jsonl')) : []) {
    const isFb = f.includes('feedback');
    for (const line of readFileSync(join(CANON, f), 'utf8').split('\n')) {
      if (!line.includes('"task_id"')) continue;
      try {
        const t = provenanceTier(JSON.parse(line), isFb);
        tiers[t] = (tiers[t] || 0) + 1;
      } catch { /* skip malformed */ }
    }
  }
  console.log('--- Provenance tiers ---');
  for (const [t, n] of Object.entries(tiers).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${t.padEnd(16)} ${n}`);
  }
  console.log('');
}

// Devin session pipeline counters
if (existsSync(STREAM)) {
  let events = 0, sessions = new Set(), turns = new Set();
  for (const f of readdirSync(STREAM).filter((x) => x.startsWith('events-') && x.endsWith('.jsonl'))) {
    for (const line of readFileSync(join(STREAM, f), 'utf8').split('\n')) {
      if (!line.includes('"hook_event_name"')) continue;
      events++;
      try {
        const r = JSON.parse(line);
        if (r.session_id) sessions.add(r.session_id);
        if (r.prompt_id) turns.add(`${r.session_id}:${r.prompt_id}`);
      } catch { /* skip */ }
    }
  }
  console.log('--- Devin session observer ---');
  console.log(`  events capturados:   ${events}`);
  console.log(`  sesiones únicas:     ${sessions.size}`);
  console.log(`  turnos (prompt_id):  ${turns.size}`);
}

// Feedback loop
const fbFile = join(CANON, 'prediction_feedback.jsonl');
if (existsSync(fbFile)) {
  const devinTurns = readFileSync(fbFile, 'utf8').split('\n').filter((l) => l.includes('devin-turn-')).length;
  const total = countRecords(fbFile);
  console.log(`\n--- prediction_feedback.jsonl ---`);
  console.log(`  total records:       ${total} (${devinTurns} desde sesiones Devin)`);
}

// Fine-tune estimate
const inbox = eligibleEstimate(join(CANON, 'battery_inbox.jsonl'));
const learnings = existsSync(join(CANON, 'session_learnings.jsonl'))
  ? countRecords(join(CANON, 'session_learnings.jsonl')) : 0;
const eligible = inbox.eligible + learnings + countRecords(fbFile);
console.log(`\n--- Fine-tune estimate ---`);
console.log(`  battery_inbox:       ${inbox.total} records, ~${inbox.eligible} con conf>=${FINE_TUNE_CONF}`);
console.log(`  session_learnings:   ${learnings} records (distill SCRIBE)`);
console.log(`  prediction_feedback: ${countRecords(fbFile)} records (ground truth)`);
console.log(`  ESTIMADO ELEGIBLE:   ~${eligible} / target ${TARGET} (${((eligible / TARGET) * 100).toFixed(1)}%)`);
console.log(`\n  Caveat: battery_inbox incluye ruido de agentes (outputs "No tests found");`);
console.log(`  el quality gate real es GET :8087/api/v1/battery/quality (verified_ratio).`);

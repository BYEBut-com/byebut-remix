#!/usr/bin/env node
// SCRIBE status — health snapshot of the whole observer pipeline.
// Read-only: reports lag, backlog, sizes and staleness so a broken
// drain/verify/distill is visible at a glance.
//
// Usage: node scripts/agent-observer/status.mjs [--json]
// Never fails: exit 0.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = join(ROOT, '.agents', 'data');
const STREAM = join(DATA, 'event_stream');
const CANON = join(ROOT, '.agents', 'training', 'canonical', 'self_generated');
const TRAINING = join(ROOT, '.agents', 'training');
const AS_JSON = process.argv.includes('--json');

const STATES = {
  distill: '.distill_state.json',
  verify: '.verify_state.json',
  spec_harvest: '.spec_harvest_state.json',
};
const LOCK_TTL = { '.distill.lock': 30 * 60e3, '.verify.lock': 30 * 60e3, '.spec_harvest.lock': 15 * 60e3 };

const mb = (n) => (n / 1048576).toFixed(1) + 'MB';
const ageMin = (ts) => Math.round((Date.now() - ts) / 60000);

function safeJson(p, fb = null) {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fb; }
}

function* jsonl(path, maxLines = Infinity) {
  if (!existsSync(path)) return;
  let n = 0;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (n++ >= maxLines) return;
    const t = line.trim();
    if (!t) continue;
    try { yield JSON.parse(t); } catch { /* skip */ }
  }
}

const out = { generated_at: new Date().toISOString() };

// ── 1. Event stream: files, backlog por pipeline, lag ─────────────────
const stream = { dir: STREAM, files: [], total_bytes: 0, pending: {}, last_event_ts: null };
if (existsSync(STREAM)) {
  const watermarks = {};
  for (const [name, sf] of Object.entries(STATES)) {
    watermarks[name] = safeJson(join(STREAM, sf), { files: {} })?.files || {};
  }
  for (const f of readdirSync(STREAM).sort()) {
    if (!f.startsWith('events-') || !f.endsWith('.jsonl')) continue;
    const p = join(STREAM, f);
    const st = statSync(p);
    stream.total_bytes += st.size;
    // line count + last ts (tail-read: solo últimos ~64KB para ts)
    let lines = 0, lastTs = null;
    const raw = readFileSync(p, 'utf8');
    const arr = raw.split('\n');
    for (const line of arr) {
      if (!line.trim()) continue;
      lines++;
      const t = line.trim();
      // cheap ts extract without full parse
      const m = t.match(/"ts":"([^"]+)"/);
      if (m) lastTs = m[1];
    }
    const pending = {};
    for (const [name, wm] of Object.entries(watermarks)) {
      pending[name] = Math.max(0, lines - (wm[f] || 0));
      stream.pending[name] = (stream.pending[name] || 0) + pending[name];
    }
    stream.files.push({ file: f, lines, bytes: st.size, pending, last_ts: lastTs });
    if (lastTs && (!stream.last_event_ts || lastTs > stream.last_event_ts)) stream.last_event_ts = lastTs;
  }
  // archives .jsonl.gz
  stream.archives = readdirSync(STREAM).filter((f) => f.endsWith('.jsonl.gz'))
    .map((f) => ({ file: f, bytes: statSync(join(STREAM, f)).size }));
}
out.event_stream = stream;

// ── 2. Locks (stale = pipeline wedged) ─────────────────────────────────
out.locks = {};
for (const [lk, ttl] of Object.entries(LOCK_TTL)) {
  const p = join(STREAM, lk);
  if (existsSync(p)) {
    const age = Date.now() - statSync(p).mtimeMs;
    out.locks[lk] = { age_min: ageMin(Date.now() - age), stale: age > ttl };
  }
}

// ── 3. Battery canónica ────────────────────────────────────────────────
const canon = { files: [], total_bytes: 0, total_records: 0 };
if (existsSync(CANON)) {
  for (const e of readdirSync(CANON, { withFileTypes: true })) {
    if (!e.isFile() || !e.name.endsWith('.jsonl')) continue;
    const p = join(CANON, e.name);
    const st = statSync(p);
    let n = 0;
    for (const _ of jsonl(p)) n++;
    canon.files.push({ file: e.name, records: n, bytes: st.size });
    canon.total_bytes += st.size;
    canon.total_records += n;
  }
  canon.files.sort((a, b) => b.bytes - a.bytes);
}
out.battery = canon;

// ── 4. rag_usage ───────────────────────────────────────────────────────
const usagePath = join(TRAINING, 'rag_usage.jsonl');
const usage = { path: usagePath, records: 0, last_ts: null, callers: {} };
if (existsSync(usagePath)) {
  for (const u of jsonl(usagePath)) {
    usage.records++;
    const c = u.caller || 'unknown';
    usage.callers[c] = (usage.callers[c] || 0) + 1;
    if (typeof u.ts === 'number' && (!usage.last_ts || u.ts > usage.last_ts)) usage.last_ts = u.ts;
  }
}
out.rag_usage = usage;

// ── 5. spec candidates + triage ─────────────────────────────────────────
const specPath = join(DATA, 'spec_candidates.jsonl');
const specs = { records: 0, last_detected: null, by_status: {} };
if (existsSync(specPath)) {
  for (const s of jsonl(specPath)) {
    specs.records++;
    specs.by_status[s.status || 'candidate'] = (specs.by_status[s.status || 'candidate'] || 0) + 1;
    if (s.detected_at && (!specs.last_detected || s.detected_at > specs.last_detected)) specs.last_detected = s.detected_at;
  }
}
const triage = safeJson(join(DATA, 'spec_triage_latest.json'));
out.specs = { ...specs, triage_generated_at: triage?.generated_at || null, triage_clusters: triage?.totals?.clusters ?? null };

// ── 6. Reportes correlacionados ────────────────────────────────────────
const corr = safeJson(join(DATA, 'rag_correlation_latest.json'));
out.rag_correlation = corr ? {
  generated_at: corr.generated_at,
  age_min: corr.generated_at ? ageMin(Date.parse(corr.generated_at)) : null,
  usage_events: corr.totals?.usage_events,
  outcome_events: corr.totals?.outcome_events,
  outcomes_with_match: corr.totals?.outcomes_with_match,
  ranked_ids: corr.totals?.ranked_ids,
} : null;
const audit = safeJson(join(DATA, 'battery_audit_latest.json'));
out.battery_audit = audit ? {
  generated_at: audit.generated_at,
  age_min: audit.generated_at ? ageMin(Date.parse(audit.generated_at)) : null,
  parsed: audit.totals?.parsed,
  dup_losers: audit.totals?.dup_total_losers,
  grounding_missing: audit.totals?.grounding_with_missing,
} : null;

// ── 7. Embeddings sqlite ───────────────────────────────────────────────
const embPath = join(DATA, 'rag_embeddings.sqlite');
out.rag_embeddings_sqlite_mb = existsSync(embPath) ? +(statSync(embPath).size / 1048576).toFixed(1) : null;

// ── output ─────────────────────────────────────────────────────────────
if (AS_JSON) {
  console.log(JSON.stringify(out, null, 2));
} else {
  const lagMin = stream.last_event_ts ? ageMin(Date.parse(stream.last_event_ts)) : null;
  console.log(`SCRIBE status — ${out.generated_at}`);
  console.log(`\nEVENT STREAM (${mb(stream.total_bytes)}, ${stream.files.length} días, ${stream.archives?.length || 0} archives)`);
  console.log(`  último evento: ${stream.last_event_ts || '-'} (${lagMin == null ? '-' : lagMin + 'min atrás'})`);
  for (const [name, pending] of Object.entries(stream.pending)) {
    console.log(`  backlog ${name}: ${pending} eventos`);
  }
  const staleLocks = Object.entries(out.locks).filter(([, l]) => l.stale);
  if (Object.keys(out.locks).length) {
    console.log(`  locks: ${Object.entries(out.locks).map(([k, l]) => `${k}=${l.age_min}min${l.stale ? ' STALE' : ''}`).join(', ')}`);
  }
  console.log(`\nBATTERY canónica (${mb(canon.total_bytes)}, ${canon.total_records} records, ${canon.files.length} archivos)`);
  for (const f of canon.files.slice(0, 6)) {
    console.log(`  ${String(f.records).padStart(7)} rec ${mb(f.bytes).padStart(9)}  ${f.file}`);
  }
  console.log(`\nRAG usage: ${usage.records} inyecciones registradas, callers: ${JSON.stringify(usage.callers)}`);
  console.log(`SPECS: ${specs.records} candidatos (${JSON.stringify(specs.by_status)}) — triage: ${triage?.generated_at || 'nunca corrido'}`);
  if (out.rag_correlation) {
    console.log(`\nCORRELACIÓN RAG↔outcome (${out.rag_correlation.age_min}min atrás): ${out.rag_correlation.usage_events} usos, ${out.rag_correlation.outcomes_with_match} matches, ${out.rag_correlation.ranked_ids} knowledge rankeados`);
  }
  if (out.battery_audit) {
    console.log(`AUDIT battery (${out.battery_audit.age_min}min atrás): ${out.battery_audit.dup_losers} dup-losers, ${out.battery_audit.grounding_missing} grounding-missing`);
  }
  if (staleLocks.length) console.log(`\n⚠ ${staleLocks.length} lock(s) STALE — pipeline posiblemente trabado`);
}
process.exit(0);

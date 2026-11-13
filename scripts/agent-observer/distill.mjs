#!/usr/bin/env node
// SCRIBE distill — turns captured Devin session events into canonical SFT
// learnings that CanonicalRAG (rust-shared-modules::llm::canonical_rag)
// indexes automatically from .agents/training/canonical/self_generated/.
//
// Usage:
//   node scripts/agent-observer/distill.mjs --once        # one batch, then exit
//   node scripts/agent-observer/distill.mjs --watch       # poll every 60s
//   node scripts/agent-observer/distill.mjs --max 200     # cap events per run
//
// Env: OLLAMA_HOST (default http://localhost:11434), OBSERVER_MODEL
//      (default byebut-mistral:latest)
// Never crashes the caller: exits 0 on any failure (logged to stderr).

import { existsSync, mkdirSync, readFileSync, appendFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STREAM_DIR = join(ROOT, '.agents', 'data', 'event_stream');
const STATE_FILE = join(STREAM_DIR, '.distill_state.json');
const OUT_FILE = join(ROOT, '.agents', 'training', 'canonical', 'self_generated', 'session_learnings.jsonl');
const OLLAMA = process.env.OLLAMA_HOST || 'http://localhost:11434';
const MODEL = process.env.OBSERVER_MODEL || 'byebut-mistral:latest';

const DOMAINS = new Set([
  'Technology', 'Business', 'Product', 'Autonomous', 'Prediction', 'Media',
  'GameDev', 'Blockchain', 'Legal', 'ESG', 'Construction', 'Operations',
  'Knowledge', 'Fusion', 'Codebase', 'General',
]);

const args = process.argv.slice(2);
const ONCE = args.includes('--once');
const WATCH = args.includes('--watch');
const maxIdx = args.indexOf('--max');
const MAX_EVENTS = maxIdx >= 0 ? parseInt(args[maxIdx + 1], 10) : 120;
const POLL_MS = 60_000;

function loadState() {
  try { return JSON.parse(readFileSync(STATE_FILE, 'utf8')); } catch { return { files: {} }; }
}
function saveState(s) { writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)); }

function* newEvents(state) {
  if (!existsSync(STREAM_DIR)) return;
  const files = readdirSync(STREAM_DIR).filter((f) => f.startsWith('events-') && f.endsWith('.jsonl')).sort();
  for (const f of files) {
    const path = join(STREAM_DIR, f);
    const seen = state.files[f] || 0;
    const lines = readFileSync(path, 'utf8').split('\n');
    // File may have been truncated/rotated: if shorter than watermark, restart.
    const start = lines.length < seen ? 0 : seen;
    for (let i = start; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      try { yield { file: f, line: i, record: JSON.parse(line) }; }
      catch { /* skip malformed */ }
    }
    state.files[f] = lines.length;
  }
}

function summarize(record) {
  const parts = [`[${record.hook_event_name}]`];
  if (record.prompt) parts.push(`USER: ${record.prompt}`);
  if (record.tool_name) parts.push(`TOOL: ${record.tool_name}`);
  if (record.tool_input?.command) parts.push(`CMD: ${String(record.tool_input.command).slice(0, 300)}`);
  else if (record.tool_input?.file_path) parts.push(`FILE: ${record.tool_input.file_path}`);
  else if (record.tool_input) parts.push(`INPUT: ${JSON.stringify(record.tool_input).slice(0, 300)}`);
  const resp = record.tool_response;
  if (resp) {
    parts.push(`RESULT: ${resp.success ? 'ok' : 'FAIL'}`);
    if (resp.error) parts.push(`ERR: ${String(resp.error).slice(0, 300)}`);
    else if (resp.output) parts.push(`OUT: ${String(resp.output).slice(0, 300)}`);
  }
  if (record.summary) parts.push(`SUMMARY: ${record.summary}`);
  return parts.join(' | ');
}

async function ollamaGenerate(prompt, timeoutMs = 120_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${OLLAMA}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        stream: false,
        format: 'json',
        options: { temperature: 0.2, num_predict: 2048 },
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`ollama ${res.status}`);
    const data = await res.json();
    return data.response || '';
  } finally {
    clearTimeout(t);
  }
}

function existingQueries() {
  const set = new Set();
  if (!existsSync(OUT_FILE)) return set;
  for (const line of readFileSync(OUT_FILE, 'utf8').split('\n')) {
    try {
      const v = JSON.parse(line);
      const q = v?.input?.query ?? v?.prompt;
      if (q) set.add(String(q).trim().toLowerCase());
    } catch { /* skip */ }
  }
  return set;
}

async function distillBatch(events) {
  // events: [{record}]
  const transcript = events.map((e) => summarize(e.record)).join('\n');
  const prompt = `You are SCRIBE, a learning agent for the ByeBut repo. Below is a transcript of an AI coding agent session (tool calls, commands, results, user prompts).

Extract reusable learnings as JSON. Output ONLY a JSON array; each element:
{"query": "<the user goal or task, as a question/instruction>", "output": "<what was done + the verified result or lesson learned, including errors hit and fixes>", "domain": "<one of: Technology, Business, Product, Autonomous, Prediction, Media, GameDev, Blockchain, Legal, ESG, Construction, Operations, Knowledge, Fusion, Codebase, General>"}

Rules:
- Only extract things that are TRUE and useful for future agents (facts about the repo, working commands, pitfalls, decisions).
- Skip trivial reads with no outcome, and anything uncertain.
- Max 8 learnings. If nothing useful, output [].

TRANSCRIPT:
${transcript.slice(0, 24000)}`;

  const raw = await ollamaGenerate(prompt);
  let parsed;
  try {
    // Tolerate markdown fences around the JSON.
    const cleaned = raw.replace(/```(?:json)?/g, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    const m = raw.match(/\[[\s\S]*\]/);
    if (!m) return [];
    try { parsed = JSON.parse(m[0]); } catch { return []; }
  }
  if (!Array.isArray(parsed)) return [];

  const seen = existingQueries();
  const out = [];
  for (const item of parsed.slice(0, 8)) {
    const query = String(item?.query ?? '').trim();
    const output = String(item?.output ?? '').trim();
    if (!query || !output) continue;
    const key = query.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    let domain = String(item?.domain ?? 'General');
    if (!DOMAINS.has(domain)) domain = 'General';
    out.push({
      task_id: `scribe-${createHash('sha1').update(key).digest('hex').slice(0, 12)}`,
      domain,
      input: { query, context: { source: 'devin_session_observer' } },
      expected_output: output,
      confidence: 0.55,
      source: 'agent',
    });
  }
  return out;
}

async function runOnce() {
  const state = loadState();
  const batch = [];
  for (const ev of newEvents(state)) {
    batch.push(ev);
    if (batch.length >= MAX_EVENTS) break;
  }
  saveState(state); // advance watermark even if distillation fails (no reprocessing loops)
  if (batch.length === 0) return 0;

  // Group by session for coherent episodes; fall back to chunks.
  const bySession = new Map();
  for (const ev of batch) {
    const sid = ev.record.session_id || '_nosession';
    if (!bySession.has(sid)) bySession.set(sid, []);
    bySession.get(sid).push(ev);
  }

  let written = 0;
  mkdirSync(dirname(OUT_FILE), { recursive: true });
  for (const events of bySession.values()) {
    try {
      const learnings = await distillBatch(events);
      for (const l of learnings) {
        appendFileSync(OUT_FILE, JSON.stringify(l) + '\n');
        written++;
      }
    } catch (e) {
      process.stderr.write(`[scribe] distill error: ${e.message}\n`);
    }
  }
  process.stderr.write(`[scribe] processed ${batch.length} events → ${written} learnings\n`);
  return written;
}

async function main() {
  try {
    if (WATCH) {
      for (;;) {
        try { await runOnce(); } catch (e) { process.stderr.write(`[scribe] ${e.message}\n`); }
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
    } else {
      await runOnce();
    }
  } catch (e) {
    process.stderr.write(`[scribe] fatal: ${e.message}\n`);
  }
  process.exit(0);
}

main();

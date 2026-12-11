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
// Env: OBSERVER_LLM_URL / BYEBUT_LLM_URL / OLLAMA_HOST (default
//      http://localhost:8092 — rust-llm-sidecar, protocolo Ollama-compatible;
//      Ollama local :11434 está RETIRADO, ver docs/LLM_ROUTING.md),
//      OBSERVER_MODEL (default gemini-flash-lite-latest — remoto gratis,
//      ~1s/call vs minutos del byebut-mistral 7B en CPU; override con
//      OBSERVER_MODEL=byebut-mistral:latest si se quiere local).
// Never crashes the caller: exits 0 on any failure (logged to stderr).

import { existsSync, mkdirSync, readFileSync, appendFileSync, writeFileSync, statSync, unlinkSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishEvent } from './event_bus.mjs';
import { collectScribeEvents } from './daemonFeed.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STREAM_DIR = join(ROOT, '.agents', 'data', 'event_stream');
const STATE_FILE = join(STREAM_DIR, '.distill_state.json');
const LOCK_FILE = join(STREAM_DIR, '.distill.lock');
const LOCK_TTL_MS = 30 * 60 * 1000; // a stale lock older than this is ignored
const OUT_FILE = join(ROOT, '.agents', 'training', 'canonical', 'self_generated', 'session_learnings.jsonl');
const OLLAMA =
  process.env.OBSERVER_LLM_URL ||
  process.env.BYEBUT_LLM_URL ||
  process.env.OLLAMA_HOST ||
  'http://localhost:8092';
const MODEL = process.env.OBSERVER_MODEL || 'gemini-flash-lite-latest';
// DISTILL_TIMEOUT_MS default 360s — generoso para runners locales; los
// modelos remotos de :8092 responden en ~1s. Override con DISTILL_TIMEOUT_MS.
const DISTILL_TIMEOUT_MS = parseInt(process.env.DISTILL_TIMEOUT_MS || '360000', 10);
// Gate opcional: DISTILL_SCORE_GATE=on → cada learning se puntúa contra
// POST :8087/api/v1/predictions/distill/score y los "skip" no entran a la
// battery (fail-open: si el sidecar no responde, se escribe igual).
const SCORE_GATE = (process.env.DISTILL_SCORE_GATE || '').toLowerCase() === 'on';
const PREDICTION_SIDECAR = process.env.PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

const DOMAINS = new Set([
  'Technology', 'Business', 'Product', 'Autonomous', 'Prediction', 'Media',
  'GameDev', 'Blockchain', 'Legal', 'ESG', 'Construction', 'Operations',
  'Knowledge', 'Fusion', 'Codebase', 'General',
]);

const args = process.argv.slice(2);
const ONCE = args.includes('--once');
const WATCH = args.includes('--watch');
const BG = args.includes('--bg');
// --sync-verify: alinea el watermark con .verify_state.json en todos los
// events-*.jsonl EXCEPTO el de hoy — los turnos viejos ya tienen learning
// determinista (verify.mjs → session_learnings.jsonl), así que el LLM
// solo narra sesiones recientes en vez de re-procesar 30K+ eventos.
const SYNC_VERIFY = args.includes('--sync-verify');
const maxIdx = args.indexOf('--max');
const MAX_EVENTS = maxIdx >= 0 ? parseInt(args[maxIdx + 1], 10) : 120;
const POLL_MS = 60_000;

function loadState() {
  try { return JSON.parse(readFileSync(STATE_FILE, 'utf8')); } catch { return { files: {} }; }
}
function saveState(s) { writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)); }

function syncVerifyWatermark() {
  let vfiles;
  try {
    vfiles = JSON.parse(readFileSync(join(STREAM_DIR, '.verify_state.json'), 'utf8')).files || {};
  } catch { return 0; }
  const state = loadState();
  const todayFile = `events-${new Date().toISOString().slice(0, 10)}.jsonl`;
  let n = 0;
  for (const [f, wm] of Object.entries(vfiles)) {
    if (f === todayFile || !f.startsWith('events-')) continue;
    if ((state.files[f] || 0) < wm) { state.files[f] = wm; n++; }
  }
  if (n) saveState(state);
  return n;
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

async function ollamaGenerate(prompt, timeoutMs = DISTILL_TIMEOUT_MS) {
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
        options: { temperature: 0.2, num_predict: 1536 },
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

function loadSidecarKey() {
  if (process.env.SIDECAR_API_KEY) return process.env.SIDECAR_API_KEY;
  try {
    const env = readFileSync(join(ROOT, '.env'), 'utf8');
    const m = env.match(/^SIDECAR_API_KEY=(.+)$/m);
    return m ? m[1].trim() : null;
  } catch { return null; }
}

/// Score gate: devuelve true si el learning debe escribirse.
/// decision "skip" → false; "review"/"distill"/error → true (fail-open).
async function scoreAllows(l) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    const key = loadSidecarKey();
    if (key) headers['X-Sidecar-Key'] = key;
    const res = await fetch(`${PREDICTION_SIDECAR}/api/v1/predictions/distill/score`, {
      method: 'POST', headers,
      body: JSON.stringify({
        domain: `session:${String(l.domain || 'General').toLowerCase()}`,
        query: l.input?.query || '',
        summary: l.expected_output || '',
        confidence: l.confidence ?? 0.55,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return true;
    const data = await res.json();
    return data.decision !== 'skip';
  } catch { return true; }
}

async function distillBatch(events) {
  // events: [{record}]
  const transcript = events.map((e) => summarize(e.record)).join('\n');
  // Modelos chicos devuelven learnings como strings sueltos — el primer
  // goal del batch sirve de query fallback para no descartarlos.
  const fallbackQuery = events
    .map((e) => e.record?.prompt)
    .find((p) => typeof p === 'string' && p.trim())
    ?.replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200) || 'sesión de desarrollo Devin';
  const prompt = `You are SCRIBE, a learning agent for the ByeBut repo. Below is a transcript of an AI coding agent session (tool calls, commands, results, user prompts).

Extract reusable learnings as JSON. Output ONLY a JSON array of OBJECTS; each element MUST be:
{"query": "<the user goal or task, as a question/instruction>", "output": "<what was done + the verified result or lesson learned, including errors hit and fixes>", "domain": "<one of: Technology, Business, Product, Autonomous, Prediction, Media, GameDev, Blockchain, Legal, ESG, Construction, Operations, Knowledge, Fusion, Codebase, General>"}

Example of correct output:
[{"query":"how do I run the Rust tests?","output":"cargo test -p rust-autonomous-sidecar --lib; verified 7/7 agent_contracts pass","domain":"Codebase"}]

Rules:
- Output a JSON ARRAY of objects — never strings, never an object with a "learnings" key.
- Only extract things that are TRUE and useful for future agents (facts about the repo, working commands, pitfalls, decisions).
- Skip trivial reads with no outcome, and anything uncertain.
- Max 8 learnings. If nothing useful, output [].

TRANSCRIPT:
${transcript.slice(0, 16000)}`;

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
  // Small models often return a single object or {"learnings":[...]} instead
  // of a bare array — normalize all shapes to an array.
  if (parsed && !Array.isArray(parsed)) {
    if (Array.isArray(parsed.learnings)) parsed = parsed.learnings;
    else if (parsed.query || parsed.output) parsed = [parsed];
    else return [];
  }
  if (!Array.isArray(parsed)) return [];

  // Modelos chicos a veces devuelven strings sueltos — envolverlos con el
  // goal del batch como query en vez de descartarlos.
  parsed = parsed.map((item) =>
    typeof item === 'string' ? { query: fallbackQuery, output: item } : item,
  );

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
    const dedup = `scribe-${createHash('sha1').update(key).digest('hex').slice(0, 12)}`;
    out.push({
      task_id: dedup,
      domain,
      input: { query, context: { source: 'devin_session_observer' } },
      expected_output: output,
      confidence: 0.55,
      source: 'agent:llm_distilled',
      metadata: { verification: 'llm_inferred', dedup_key: dedup, type: 'session_learning' },
    });
  }
  return out;
}

async function runOnce() {
  const state = loadState();
  // Daemon feed (ring buffer) con fallback a file-scan — ver daemonFeed.mjs.
  const { events: batch, source } = await collectScribeEvents(state, { cap: MAX_EVENTS, streamDir: STREAM_DIR });
  if (batch.length === 0) {
    saveState(state);
    return 0;
  }

  // Group by session for coherent episodes; fall back to chunks.
  const bySession = new Map();
  for (const ev of batch) {
    const sid = ev.record.session_id || '_nosession';
    if (!bySession.has(sid)) bySession.set(sid, []);
    bySession.get(sid).push(ev);
  }

  let written = 0;
  const failedSessions = new Set();
  mkdirSync(dirname(OUT_FILE), { recursive: true });
  for (const [sid, events] of bySession) {
    try {
      const learnings = await distillBatch(events);
      let sessionLearnings = 0;
      for (const l of learnings) {
        if (SCORE_GATE && !(await scoreAllows(l))) continue;
        appendFileSync(OUT_FILE, JSON.stringify(l) + '\n');
        written++;
        sessionLearnings++;
      }
      if (sessionLearnings > 0) {
        await publishEvent({
          event: 'session.distilled',
          source: 'scribe-distill',
          task_id: events[0]?.record?.session_id || undefined,
          task_type: 'devin_session',
          payload: {
            session_id: events[0]?.record?.session_id ?? null,
            events: events.length,
            learnings: sessionLearnings,
            model: MODEL,
          },
        });
      }
    } catch (e) {
      failedSessions.add(sid);
      process.stderr.write(`[scribe] distill error: ${e.message}\n`);
    }
  }

  // Watermark safety: solo avanzar hasta el primer evento de una sesión
  // fallida — los eventos posteriores se reintentan en la próxima corrida
  // (dedup por query evita duplicar learnings ya escritos). Sin esto, un
  // LLM sidecar caído perdía batches enteros en silencio.
  if (failedSessions.size) {
    if (source === 'daemon') {
      // Eventos del ring: retroceder daemon_since al primer fallo — el
      // ring re-entrega esos eventos en la próxima corrida. Los file
      // watermarks ya quedaron en latest (los eventos están en el archivo
      // también, pero daemon_since es la fuente activa mientras el daemon viva).
      let minSeq = Infinity;
      for (const sid of failedSessions) {
        for (const ev of bySession.get(sid)) {
          if (ev.seq != null && ev.seq < minSeq) minSeq = ev.seq;
        }
      }
      if (minSeq < Infinity) state.daemon_since = Math.max(0, minSeq - 1);
    } else {
      const failedLines = new Map(); // file → earliest failed line index
      for (const sid of failedSessions) {
        for (const ev of bySession.get(sid)) {
          const cur = failedLines.get(ev.file);
          if (cur === undefined || ev.line < cur) failedLines.set(ev.file, ev.line);
        }
      }
      for (const [f, minLine] of failedLines) {
        // state.files[f] quedó en (última línea yieldada + 1); retroceder
        // al primer fallo para que fileEvents lo re-lea (start = watermark).
        state.files[f] = Math.min(state.files[f] ?? minLine, minLine);
      }
    }
    process.stderr.write(
      `[scribe] ${failedSessions.size} sesión(es) fallaron — watermark retrocedido, se reintenta\n`,
    );
  }
  saveState(state);
  process.stderr.write(`[scribe] processed ${batch.length} events → ${written} learnings\n`);
  return written;
}

function acquireLock() {
  try {
    if (existsSync(LOCK_FILE) && Date.now() - statSync(LOCK_FILE).mtimeMs < LOCK_TTL_MS) return false;
    writeFileSync(LOCK_FILE, String(Date.now()));
    return true;
  } catch { return false; }
}
function releaseLock() { try { unlinkSync(LOCK_FILE); } catch { /* ignore */ } }

async function main() {
  try {
    // --bg: re-spawn detached and return immediately so lifecycle hooks never block.
    if (BG) {
      const self = fileURLToPath(import.meta.url);
      const child = spawn(process.execPath, [self, '--once', '--max', String(MAX_EVENTS)], {
        detached: true,
        stdio: 'ignore',
        cwd: ROOT,
        windowsHide: true,
      });
      child.unref();
      process.exit(0);
    }
    if (!acquireLock()) {
      process.stderr.write('[scribe] another distill run holds the lock — skipping\n');
      process.exit(0);
    }
    try {
      if (SYNC_VERIFY) {
        const n = syncVerifyWatermark();
        process.stderr.write(`[scribe] sync-verify: ${n} archivos alineados al watermark de verify\n`);
        releaseLock();
        process.exit(0);
      }
      if (WATCH) {
        for (;;) {
          try { await runOnce(); } catch (e) { process.stderr.write(`[scribe] ${e.message}\n`); }
          await new Promise((r) => setTimeout(r, POLL_MS));
        }
      } else {
        await runOnce();
      }
    } finally {
      releaseLock();
    }
  } catch (e) {
    process.stderr.write(`[scribe] fatal: ${e.message}\n`);
  }
  process.exit(0);
}

main();

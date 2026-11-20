#!/usr/bin/env node
// SCRIBE verify — closes the prediction→outcome loop for Devin sessions.
//
// Each user turn (events sharing session_id + prompt_id) is an implicit
// prediction: the agent set out to do something and the tool trail shows
// whether it worked. This script scores each turn deterministically
// (no LLM) and POSTs verified outcomes to the prediction sidecar:
//
//   POST {PREDICTION_SIDECAR_URL}/api/v1/predictions/feedback
//
// which feeds BOTH the learning engine metrics AND the canonical battery
// (self_generated/prediction_feedback.jsonl, dedup by prediction_id).
//
// Usage:
//   node scripts/agent-observer/verify.mjs --once        # one batch, then exit
//   node scripts/agent-observer/verify.mjs --watch       # poll every 60s
//   node scripts/agent-observer/verify.mjs --bg          # spawn detached, exit 0
//   node scripts/agent-observer/verify.mjs --max 40      # cap turns per run
//
// Env: PREDICTION_SIDECAR_URL (default http://127.0.0.1:8087)
// Never crashes the caller: exits 0 on any failure (logged to stderr).

import { existsSync, mkdirSync, readFileSync, appendFileSync, readdirSync, writeFileSync, statSync, unlinkSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishEvent } from './event_bus.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STREAM_DIR = join(ROOT, '.agents', 'data', 'event_stream');
const STATE_FILE = join(STREAM_DIR, '.verify_state.json');
const LOCK_FILE = join(STREAM_DIR, '.verify.lock');
const OUT_FILE = join(STREAM_DIR, '.verify_sent.json'); // prediction_ids already sent
const LEARN_FILE = join(ROOT, '.agents', 'training', 'canonical', 'self_generated', 'session_learnings.jsonl');
// Deterministic learnings: every verified turn also becomes an SFT record —
// zero LLM, zero hallucination. Disable with VERIFY_LEARN=off.
const LEARN_ENABLED = process.env.VERIFY_LEARN !== 'off';
const SIDECAR = process.env.PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

// :8087 exige X-Sidecar-Key en /api/v1/predictions/* cuando SIDECAR_API_KEY
// está configurada. La leemos del .env raíz (nunca se loguea).
function loadSidecarKey() {
  if (process.env.SIDECAR_API_KEY) return process.env.SIDECAR_API_KEY;
  try {
    const env = readFileSync(join(ROOT, '.env'), 'utf8');
    const m = env.match(/^SIDECAR_API_KEY=(.+)$/m);
    return m ? m[1].trim() : null;
  } catch { return null; }
}
const SIDECAR_KEY = loadSidecarKey();
const LOCK_TTL_MS = 15 * 60 * 1000;

const args = process.argv.slice(2);
const ONCE = args.includes('--once');
const WATCH = args.includes('--watch');
const BG = args.includes('--bg');
const maxIdx = args.indexOf('--max');
const MAX_TURNS = maxIdx >= 0 ? parseInt(args[maxIdx + 1], 10) : 40;
const POLL_MS = 60_000;

// Commands that count as "verification" of the agent's work.
const VERIFY_CMD = /(cargo\s+(test|check|clippy|build)|npm\s+(test|run\s+build|run\s+lint)|pnpm\s+(test|build)|yarn\s+(test|build)|pytest|vitest|jest|tsc\b|go\s+test|mypy|eslint|next\s+build)/i;
// Commands whose failure strongly signals a broken turn.
const BUILD_FAIL_STRONG = /(cargo\s+test|npm\s+test|pytest|vitest|jest|go\s+test|next\s+build)/i;

function loadJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}
function saveJson(path, obj) { writeFileSync(path, JSON.stringify(obj, null, 2)); }

function acquireLock() {
  try {
    if (existsSync(LOCK_FILE) && Date.now() - statSync(LOCK_FILE).mtimeMs < LOCK_TTL_MS) return false;
    writeFileSync(LOCK_FILE, String(Date.now()));
    return true;
  } catch { return false; }
}
function releaseLock() { try { unlinkSync(LOCK_FILE); } catch { /* ignore */ } }

function* newEvents(state) {
  if (!existsSync(STREAM_DIR)) return;
  const files = readdirSync(STREAM_DIR).filter((f) => f.startsWith('events-') && f.endsWith('.jsonl')).sort();
  for (const f of files) {
    const path = join(STREAM_DIR, f);
    const seen = state.files[f] || 0;
    const lines = readFileSync(path, 'utf8').split('\n');
    const start = lines.length < seen ? 0 : seen;
    for (let i = start; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      // Advance the watermark BEFORE yielding so a consumer break still
      // records progress — otherwise every run reprocesses the same batch.
      state.files[f] = i + 1;
      try { yield { file: f, line: i, record: JSON.parse(line) }; }
      catch { /* skip malformed */ }
    }
  }
}

// Heuristic domain classification from the user's prompt text.
function classifyDomain(prompt) {
  const p = String(prompt || '').toLowerCase();
  const rules = [
    ['Blockchain', /blockchain|crypto|wallet|token|contract|solidity|web3|nft|dao/i],
    ['GameDev', /game|unity|godot|sprite|shader|level|gameplay|multiplayer/i],
    ['ESG', /esg|sustainab|carbon|emission|impact certif/i],
    ['Legal', /legal|contract|law|gdpr|privacy|compliance|terms/i],
    ['Prediction', /predict|forecast|estimat|timeline|deadline/i],
    ['Media', /image|video|audio|media|render|ffmpeg|thumbnail/i],
    ['Construction', /construction|building|obra|architect/i],
    ['Fusion', /fusion|engine|algorithm|math|formula/i],
    ['Codebase', /rust|cargo|code|bug|fix|refactor|compile|error|test|function|class|api|endpoint|database|sql|migration/i],
    ['Operations', /deploy|server|docker|railway|redis|env|config|port|process|service|sidecar|hook/i],
  ];
  for (const [domain, re] of rules) if (re.test(p)) return domain;
  return 'General';
}

// Group new events into turns: session_id + prompt_id.
// Returns Map<turnKey, {session_id, prompt_id, goal, events[]}>.
function collectTurns(events) {
  const turns = new Map();
  for (const { record } of events) {
    const sid = record.session_id || '_nosession';
    const pid = record.prompt_id || '_noprompt';
    if (pid === '_noprompt') continue; // SessionStart/End/Compaction carry no turn
    const key = `${sid}:${pid}`;
    if (!turns.has(key)) {
      turns.set(key, { session_id: sid, prompt_id: pid, goal: null, events: [] });
    }
    const turn = turns.get(key);
    turn.events.push(record);
    if (record.hook_event_name === 'UserPromptSubmit' && record.prompt && !turn.goal) {
      // Strip quoted-artifact XML wrappers — they're UI metadata, not intent.
      turn.goal = String(record.prompt)
        .replace(/<quoted_artifact[\s\S]*?<\/quoted_artifact>/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 500);
    }
  }
  return turns;
}

// Score a turn → {was_successful, confidence_pct, evidence} or null (skip).
function scoreTurn(turn) {
  const evs = turn.events;
  let toolCalls = 0, toolFailures = 0;
  const verifications = []; // {cmd, success}
  for (const r of evs) {
    if (r.hook_event_name !== 'PostToolUse' || !r.tool_name) continue;
    toolCalls++;
    const ok = r.tool_response?.success !== false;
    if (!ok) toolFailures++;
    if (r.tool_name === 'exec' && r.tool_input?.command) {
      const cmd = String(r.tool_input.command);
      if (VERIFY_CMD.test(cmd)) verifications.push({ cmd: cmd.slice(0, 200), success: ok });
    }
  }
  if (toolCalls === 0) return null; // turn had no observable work

  const lastVerify = verifications.length ? verifications[verifications.length - 1] : null;
  let was_successful, confidence, basis;

  if (lastVerify) {
    // A verification command ran: its result IS the ground truth for the turn.
    was_successful = lastVerify.success;
    confidence = lastVerify.success ? 85 : 80;
    basis = 'verification_command';
  } else if (toolFailures === 0) {
    was_successful = true;
    confidence = toolCalls >= 3 ? 70 : 60;
    basis = 'all_tools_succeeded';
  } else if (toolFailures / toolCalls > 0.3) {
    was_successful = false;
    confidence = 75;
    basis = 'high_failure_rate';
  } else {
    return null; // ambiguous — don't feed noise into ground truth
  }

  return {
    was_successful,
    confidence_pct: confidence,
    evidence: {
      basis,
      tool_calls: toolCalls,
      tool_failures: toolFailures,
      verification_commands: verifications.length,
      last_verification: lastVerify ? { cmd: lastVerify.cmd, success: lastVerify.success } : null,
      failed_tools: evs
        .filter((r) => r.hook_event_name === 'PostToolUse' && r.tool_response?.success === false)
        .slice(0, 5)
        .map((r) => ({ tool: r.tool_name, error: String(r.tool_response?.error || '').slice(0, 200) })),
    },
  };
}

// Deterministic SFT record for a verified turn — honest "what happened"
// knowledge, no LLM summarization. Format matches distill.mjs output so
// CanonicalDataset indexes it identically.
function writeDeterministicLearning(turn, score, predictionId) {
  if (!LEARN_ENABLED) return;
  const ev = score.evidence;
  const outcome = score.was_successful ? 'exitosa' : 'fallida';
  const verifyNote = ev.last_verification
    ? `última verificación (${ev.last_verification.cmd.slice(0, 80)}): ${ev.last_verification.success ? 'OK' : 'FAIL'}`
    : 'sin comando de verificación';
  const failNote = ev.tool_failures > 0
    ? `; ${ev.tool_failures}/${ev.tool_calls} tool calls fallaron${ev.failed_tools?.length ? ` (ej: ${ev.failed_tools[0].tool} → ${ev.failed_tools[0].error})` : ''}`
    : '';
  const output =
    `Turno de sesión Devin ${outcome}. ` +
    `Goal del usuario: "${(turn.goal || '(sin prompt capturado)').slice(0, 200)}". ` +
    `Evidencia: ${ev.tool_calls} tool calls, ${verifyNote}${failNote}. ` +
    `Resultado verificado: was_successful=${score.was_successful} (basis: ${ev.basis}).`;
  const domain = classifyDomain(turn.goal);
  const key = `turn:${predictionId}`;
  const record = {
    task_id: `verify-${createHash('sha1').update(key).digest('hex').slice(0, 12)}`,
    domain,
    input: { query: turn.goal || `devin session turn ${turn.prompt_id}`, context: { source: 'devin_session_observer_deterministic' } },
    expected_output: output,
    confidence: Math.min(score.confidence_pct, 80) / 100,
    source: 'verified:session_observer',
    metadata: {
      verification: 'deterministic_ground_truth',
      session_id: turn.session_id,
      prompt_id: turn.prompt_id,
      basis: score.evidence?.basis,
    },
  };
  try {
    mkdirSync(dirname(LEARN_FILE), { recursive: true });
    appendFileSync(LEARN_FILE, JSON.stringify(record) + '\n');
  } catch (e) {
    process.stderr.write(`[scribe-verify] learn write failed: ${e.message}\n`);
  }
}

async function postFeedback(payload) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (SIDECAR_KEY) headers['X-Sidecar-Key'] = SIDECAR_KEY;
    const res = await fetch(`${SIDECAR}/api/v1/predictions/feedback`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

async function runOnce() {
  const state = loadJson(STATE_FILE, { files: {} });
  const sent = new Set(loadJson(OUT_FILE, []));
  const batch = [];
  for (const ev of newEvents(state)) {
    batch.push(ev);
    if (batch.length >= 4000) break; // safety cap on raw events per run
  }
  saveJson(STATE_FILE, state);
  if (batch.length === 0) return 0;

  const turns = collectTurns(batch);
  let posted = 0, skipped = 0;
  for (const [key, turn] of turns) {
    if (posted >= MAX_TURNS) { skipped++; continue; }
    const predictionId = `devin-turn-${turn.prompt_id}`;
    if (sent.has(predictionId)) { skipped++; continue; }
    const score = scoreTurn(turn);
    if (!score) { skipped++; continue; }

    const ok = await postFeedback({
      prediction_id: predictionId,
      domain: classifyDomain(turn.goal),
      was_successful: score.was_successful,
      confidence_pct: score.confidence_pct,
      context: {
        source: 'devin_session_observer',
        session_id: turn.session_id,
        goal: turn.goal,
        evidence: score.evidence,
      },
    });
    if (ok) {
      sent.add(predictionId);
      posted++;
      writeDeterministicLearning(turn, score, predictionId);
      await publishEvent({
        event: 'session.turn_verified',
        source: 'scribe-verify',
        task_id: predictionId,
        task_type: classifyDomain(turn.goal),
        success: score.was_successful,
        payload: {
          session_id: turn.session_id,
          prompt_id: turn.prompt_id,
          was_successful: score.was_successful,
          confidence_pct: score.confidence_pct,
          basis: score.evidence?.basis,
        },
      });
    }
  }
  saveJson(OUT_FILE, [...sent].slice(-5000));
  process.stderr.write(`[scribe-verify] ${batch.length} events → ${posted} feedback posted, ${skipped} skipped\n`);
  return posted;
}

async function main() {
  try {
    if (BG) {
      const self = fileURLToPath(import.meta.url);
      const child = spawn(process.execPath, [self, '--once', '--max', String(MAX_TURNS)], {
        detached: true,
        stdio: 'ignore',
        cwd: ROOT,
      });
      child.unref();
      process.exit(0);
    }
    if (!acquireLock()) {
      process.stderr.write('[scribe-verify] another run holds the lock — skipping\n');
      process.exit(0);
    }
    try {
      if (WATCH) {
        for (;;) {
          try { await runOnce(); } catch (e) { process.stderr.write(`[scribe-verify] ${e.message}\n`); }
          await new Promise((r) => setTimeout(r, POLL_MS));
        }
      } else {
        await runOnce();
      }
    } finally {
      releaseLock();
    }
  } catch (e) {
    process.stderr.write(`[scribe-verify] fatal: ${e.message}\n`);
  }
  process.exit(0);
}

main();

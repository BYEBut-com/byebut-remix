#!/usr/bin/env node
// SCRIBE spec-harvest — turns user intents from Devin chats into spec
// candidates. Your chats become the system's backlog.
//
// Deterministic (no LLM): a turn becomes a candidate when the user's
// prompt matches planning/feature intent keywords AND the turn produced
// substantive work (>=3 tool calls) — i.e. it was a real engineering
// request, not small talk.
//
// Output: .agents/data/spec_candidates.jsonl (append-only, dedup by
// session_id:prompt_id). Each record:
//   {candidate_id, session_id, prompt_id, goal, keywords, tool_calls,
//    files_touched, detected_at, status: "candidate"}
//
// Optional dispatch (OFF by default — review queue first):
//   SPEC_HARVEST_DISPATCH=on  → POST candidates to :8084 PlanningAgent
//
// Usage:
//   node scripts/agent-observer/spec_harvest.mjs --once
//   node scripts/agent-observer/spec_harvest.mjs --bg
//   node scripts/agent-observer/spec_harvest.mjs --max 50

import { existsSync, mkdirSync, readFileSync, appendFileSync, writeFileSync, statSync, unlinkSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishEvent } from './event_bus.mjs';
import { collectScribeEvents } from './daemonFeed.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STREAM_DIR = join(ROOT, '.agents', 'data', 'event_stream');
const STATE_FILE = join(STREAM_DIR, '.spec_harvest_state.json');
const LOCK_FILE = join(STREAM_DIR, '.spec_harvest.lock');
const OUT_FILE = join(ROOT, '.agents', 'data', 'spec_candidates.jsonl');
const AUTONOMOUS = process.env.AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084';
const DISPATCH = process.env.SPEC_HARVEST_DISPATCH === 'on';
// AgentCredential VC para el gate agent_vc de :8084 (scope subagents:execute).
function agentVc() {
  if (process.env.BYEBUT_AGENT_VC) return process.env.BYEBUT_AGENT_VC;
  try {
    const env = readFileSync(join(ROOT, '.env'), 'utf8');
    const m = env.match(/^BYEBUT_AGENT_VC=(.+)$/m);
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}
const AGENT_VC = agentVc();
const LOCK_TTL_MS = 15 * 60 * 1000;

const args = process.argv.slice(2);
const BG = args.includes('--bg');
const maxIdx = args.indexOf('--max');
const MAX_CANDIDATES = maxIdx >= 0 ? parseInt(args[maxIdx + 1], 10) : 50;

// Intent keywords (es/en) — planning/feature work, not questions/fixes.
const INTENT_RES = [
  /\b(plan|planific|spec|especificaci|diseñ|design|arquitect|architect|feature|funcionalidad|implement|implementar|crear|add\b|agregar|agregá|nueva|nuevo|new\b|build|construir|prototip|mvp|roadmap|fase\s*\d|sprint)/i,
];
// Exclude: pure questions, status checks, trivial ops.
const EXCLUDE_RES = [
  /^(qué|que|cómo|como|por ?qué|para qué|cuál|cual|donde|dónde|quién|quien|explica|explicame|decime|contame|status|estado|hola|buenas|ok|dale|seguí|segui|continuá|continua|hacelo|vamo|vamos|sí|si|no\b)/i,
  /\b(gracias|thank|ok\b|perfecto|impecable|genial|excelente|brutal|capo)\b/i,
];

function loadJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}
function acquireLock() {
  try {
    if (existsSync(LOCK_FILE) && Date.now() - statSync(LOCK_FILE).mtimeMs < LOCK_TTL_MS) return false;
    writeFileSync(LOCK_FILE, String(Date.now()));
    return true;
  } catch { return false; }
}
function releaseLock() { try { unlinkSync(LOCK_FILE); } catch { /* ignore */ } }

function cleanGoal(prompt) {
  return String(prompt || '')
    .replace(/<quoted_artifact[\s\S]*?<\/quoted_artifact>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

async function runOnce() {
  const state = loadJson(STATE_FILE, { files: {} });
  const existing = new Set();
  if (existsSync(OUT_FILE)) {
    for (const line of readFileSync(OUT_FILE, 'utf8').split('\n')) {
      try { existing.add(JSON.parse(line).candidate_id); } catch { /* skip */ }
    }
  }

  // Group turn evidence: goal + tool stats + touched files.
  // Daemon feed (ring buffer) con fallback a file-scan — ver daemonFeed.mjs.
  const { events } = await collectScribeEvents(state, { streamDir: STREAM_DIR });
  const turns = new Map();
  let scanned = 0;
  for (const { record } of events) {
    scanned++;
    const sid = record.session_id || '_nosession';
    const pid = record.prompt_id || '_noprompt';
    if (pid === '_noprompt') continue;
    const key = `${sid}:${pid}`;
    if (!turns.has(key)) turns.set(key, { session_id: sid, prompt_id: pid, goal: null, tool_calls: 0, files: new Set() });
    const t = turns.get(key);
    if (record.hook_event_name === 'UserPromptSubmit' && record.prompt && !t.goal) {
      t.goal = cleanGoal(record.prompt);
    }
    if (record.hook_event_name === 'PostToolUse') {
      t.tool_calls++;
      const fp = record.tool_input?.file_path;
      if (fp) t.files.add(String(fp).split(/[\\/]/).pop());
    }
  }
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  if (scanned === 0) return 0;

  let written = 0;
  for (const [key, t] of turns) {
    if (written >= MAX_CANDIDATES) break;
    if (!t.goal || t.tool_calls < 3) continue;
    if (EXCLUDE_RES.some((re) => re.test(t.goal))) continue;
    const matched = INTENT_RES.filter((re) => re.test(t.goal)).length;
    if (matched === 0) continue;

    const candidateId = `spec-${createHash('sha1').update(key).digest('hex').slice(0, 12)}`;
    if (existing.has(candidateId)) continue;

    const rec = {
      candidate_id: candidateId,
      session_id: t.session_id,
      prompt_id: t.prompt_id,
      goal: t.goal,
      intent_hits: matched,
      tool_calls: t.tool_calls,
      files_touched: [...t.files].slice(0, 20),
      detected_at: new Date().toISOString(),
      status: 'candidate',
    };
    mkdirSync(dirname(OUT_FILE), { recursive: true });
    appendFileSync(OUT_FILE, JSON.stringify(rec) + '\n');
    existing.add(candidateId);
    written++;
    await publishEvent({
      event: 'spec.candidate',
      source: 'scribe-spec',
      task_id: candidateId,
      task_type: 'spec_harvest',
      payload: {
        candidate_id: candidateId,
        session_id: t.session_id,
        goal: t.goal,
        tool_calls: t.tool_calls,
        files_touched: rec.files_touched,
      },
    });

    if (DISPATCH) {
      // Fire-and-forget: PlanningAgent evalúa si vale la pena planificar.
      try {
        await fetch(`${AUTONOMOUS}/api/v1/subagents/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(AGENT_VC ? { 'x-agent-vc': AGENT_VC } : {}),
          },
          body: JSON.stringify({
            task_type: 'planning',
            parameters: { goal: t.goal, source: 'spec_harvest', candidate_id: candidateId },
          }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch { /* dispatch is best-effort */ }
    }
  }
  process.stderr.write(`[scribe-spec] scanned ${scanned} events → ${written} spec candidates\n`);
  return written;
}

async function main() {
  try {
    if (BG) {
      const self = fileURLToPath(import.meta.url);
      const child = spawn(process.execPath, [self, '--once', '--max', String(MAX_CANDIDATES)], {
        detached: true, stdio: 'ignore', cwd: ROOT, windowsHide: true,
      });
      child.unref();
      process.exit(0);
    }
    if (!acquireLock()) {
      process.stderr.write('[scribe-spec] lock held — skipping\n');
      process.exit(0);
    }
    try { await runOnce(); } finally { releaseLock(); }
  } catch (e) {
    process.stderr.write(`[scribe-spec] fatal: ${e.message}\n`);
  }
  process.exit(0);
}

main();

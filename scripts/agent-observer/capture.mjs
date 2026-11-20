#!/usr/bin/env node
// SCRIBE capture — append-only event logger for Devin lifecycle hooks.
// Reads the hook payload JSON from stdin, truncates heavy fields, and appends
// one JSONL record to .agents/data/event_stream/events-YYYY-MM-DD.jsonl.
// NEVER fails the hook: always exits 0.

import { mkdirSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishEvent, closeEventBus } from './event_bus.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = join(ROOT, '.agents', 'data', 'event_stream');
const MAX_STR = 2000;
const MAX_OUTPUT = 4000;

// Solo hitos de sesión van al event bus — PostToolUse queda en el JSONL
// (miles de eventos; el stream se llenaría de ruido).
const BUS_EVENTS = {
  SessionStart: 'session.start',
  SessionEnd: 'session.end',
  UserPromptSubmit: 'session.prompt',
  PostCompaction: 'session.compaction',
};

// Redact secrets/PII before anything touches disk — prompts and tool I/O can
// contain API keys pasted by the user or echoed by commands.
const SECRET_PATTERNS = [
  /\b(sk|pk|xox[baprs]|ghp|gho|ghu|ghs|ghr|glpat|AIza|AKIA|ASIA|ya29|dop_v1|npm|pypi)[-_][A-Za-z0-9_\-]{8,}/g,
  /\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{5,}/g, // JWT
  /\b(Bearer|Basic)\s+[A-Za-z0-9_\-\.]{10,}/gi,
  /\b(api[_-]?key|apikey|secret|token|password|passwd|pwd|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|session[_-]?key|encryption[_-]?key|signing[_-]?key|webhook[_-]?secret)(\s*[:=]\s*|\s+is\s+|\s+)["']?[A-Za-z0-9_\-\.\/+=]{8,}["']?/gi,
];
function redact(value) {
  if (typeof value !== 'string') return value;
  let out = value;
  for (const re of SECRET_PATTERNS) out = out.replace(re, (m) => {
    // Preserve the key name if the match included one ("API_KEY=xxx" → "API_KEY=[REDACTED]")
    const eq = m.indexOf('=');
    const colon = m.indexOf(':');
    const sep = eq > 0 && (colon < 0 || eq < colon) ? eq : colon;
    if (sep > 0 && /[A-Za-z_]/.test(m[sep - 1])) return `${m.slice(0, sep + 1)}[REDACTED]`;
    return '[REDACTED]';
  });
  return out;
}

function truncate(value, max) {
  value = redact(value);
  if (typeof value === 'string') {
    return value.length > max ? value.slice(0, max) + `…[+${value.length - max} chars]` : value;
  }
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => truncate(v, max));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = truncate(v, max);
    return out;
  }
  return value;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  try {
    const raw = await readStdin();
    if (!raw.trim()) return;
    const payload = JSON.parse(raw);

    const record = {
      ts: new Date().toISOString(),
      hook_event_name: payload.hook_event_name ?? 'unknown',
      session_id: payload.session_id ?? null,
      prompt_id: payload.prompt_id ?? null,
      tool_name: payload.tool_name ?? null,
      tool_input: truncate(payload.tool_input ?? null, MAX_STR),
      tool_response: payload.tool_response
        ? {
            success: payload.tool_response.success ?? null,
            output: truncate(payload.tool_response.output ?? null, MAX_OUTPUT),
            error: truncate(payload.tool_response.error ?? null, MAX_STR),
          }
        : null,
      prompt: truncate(payload.prompt ?? null, MAX_STR),
      source: payload.source ?? null,
      reason: payload.reason ?? null,
      summary: truncate(payload.summary ?? null, MAX_STR),
    };

    mkdirSync(OUT_DIR, { recursive: true });
    const day = record.ts.slice(0, 10);
    const file = join(OUT_DIR, `events-${day}.jsonl`);
    appendFileSync(file, JSON.stringify(record) + '\n');

    const busEvent = BUS_EVENTS[record.hook_event_name];
    if (busEvent) {
      await publishEvent({
        event: busEvent,
        source: 'devin-hooks',
        task_id: record.session_id || undefined,
        task_type: 'devin_session',
        payload: {
          session_id: record.session_id,
          prompt_id: record.prompt_id,
          hook_event_name: record.hook_event_name,
          goal: typeof record.prompt === 'string' ? record.prompt.slice(0, 200) : null,
        },
      });
    }
  } catch {
    // Observer must never break the agent loop.
  } finally {
    // Sin closeEventBus el socket de Redis queda abierto y el proceso
    // node nunca termina: cada hook de sesion dejaba un zombie de ~45 MB.
    await closeEventBus();
  }
}

main();

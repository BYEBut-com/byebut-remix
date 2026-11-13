#!/usr/bin/env node
// SCRIBE capture — append-only event logger for Devin lifecycle hooks.
// Reads the hook payload JSON from stdin, truncates heavy fields, and appends
// one JSONL record to .agents/data/event_stream/events-YYYY-MM-DD.jsonl.
// NEVER fails the hook: always exits 0.

import { mkdirSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = join(ROOT, '.agents', 'data', 'event_stream');
const MAX_STR = 2000;
const MAX_OUTPUT = 4000;

function truncate(value, max) {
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
  } catch {
    // Observer must never break the agent loop.
  }
}

main();

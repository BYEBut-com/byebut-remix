#!/usr/bin/env node
// SCRIBE capture — fallback CLI del observer (stdin → ingest local).
// Camino principal: daemon.mjs vía HTTP (hooks usan curl). Este script
// queda para cuando el daemon está caído o para corridas manuales.
// Reads the hook payload JSON from stdin, appends one JSONL record to
// .agents/data/event_stream/events-YYYY-MM-DD.jsonl. NEVER fails: exit 0.

import { ingestPayload } from './ingest.mjs';

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  try {
    const raw = await readStdin();
    await ingestPayload(raw);
  } catch {
    // Observer must never break the agent loop.
  }
}

main();

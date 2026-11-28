#!/usr/bin/env node
// SCRIBE daemon — escritor único + distribuidor del observer.
//
// Reemplaza el spawn-de-node-por-hook: los lifecycle hooks hacen
// `curl POST /event` (~50ms) en vez de `node capture.mjs` (~100-360ms).
// Cada evento se ingesta (JSONL + event bus) y queda en un ring buffer
// en memoria con seq monótono — GET /events?since=N permite a los
// consumidores (verify/distill/spec) leer solo lo nuevo sin escanear
// los events-*.jsonl completos.
//
// Endpoints:
//   POST /event          body = hook payload JSON (igual que stdin de capture.mjs)
//   GET  /health         {ok,total,buffered,oldest_seq,latest_seq,uptime_s}
//   GET  /events?since=N [{seq,...record}] + {oldest_seq,latest_seq,total}
//
// Si el daemon está caído, los hooks caen a capture.mjs (mismo ingest).
// Corre bajo pm2 como `byebut-scribe` (ecosystem.config.cjs).
// Env: BYEBUT_SCRIBE_PORT (default 8790), BYEBUT_SCRIBE_HOST (127.0.0.1),
//      BYEBUT_SCRIBE_RING (default 20000 records ≈ varios días).

import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ingestPayload, EVENTS_DIR } from './ingest.mjs';

const HOST = process.env.BYEBUT_SCRIBE_HOST || '127.0.0.1';
const PORT = parseInt(process.env.BYEBUT_SCRIBE_PORT || '8790', 10);
const RING_MAX = parseInt(process.env.BYEBUT_SCRIBE_RING || '20000', 10);
const MAX_BODY = 64 * 1024 * 1024; // payloads PostToolUse pueden ser MBs

let seq = 0;
let accepted = 0;
const ring = []; // [{seq, record}] — FIFO, se recorta a RING_MAX
const startedAt = Date.now();

// Líneas appendadas por archivo (events-YYYY-MM-DD.jsonl → count).
// Sembrado desde disco al boot (incluye líneas escritas por capture.mjs
// en fallbacks) y ++ por cada ingest — los consumidores lo usan para
// avanzar sus watermarks de archivo sin leer los JSONL.
const fileLines = new Map();
// boot_id cambia en cada arranque: seq y ring son en memoria, así que un
// restart resetea seq — los consumidores comparan boot_id para detectar
// el restart y reconciliar vía file-scan (el ring viejo ya no existe).
const BOOT_ID = randomUUID();
function seedFileLines() {
  const day = new Date().toISOString().slice(0, 10);
  const name = `events-${day}.jsonl`;
  try {
    const p = join(EVENTS_DIR, name);
    if (existsSync(p)) {
      const txt = readFileSync(p, 'utf8');
      fileLines.set(name, txt.length ? txt.split('\n').length - (txt.endsWith('\n') ? 1 : 0) : 0);
    }
  } catch {
    /* sin seed */
  }
}
seedFileLines();

function push(record) {
  seq += 1;
  accepted += 1;
  ring.push({ seq, record });
  if (ring.length > RING_MAX) ring.splice(0, ring.length - RING_MAX);
  const day = String(record.ts || '').slice(0, 10);
  if (day) {
    const name = `events-${day}.jsonl`;
    fileLines.set(name, (fileLines.get(name) || 0) + 1);
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

    if (req.method === 'GET' && url.pathname === '/health') {
      json(res, 200, {
        ok: true,
        total: accepted,
        buffered: ring.length,
        oldest_seq: ring.length ? ring[0].seq : seq + 1,
        latest_seq: seq,
        boot_id: BOOT_ID,
        file_lines: Object.fromEntries(fileLines),
        uptime_s: Math.round((Date.now() - startedAt) / 1000),
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/events') {
      const since = Math.max(0, parseInt(url.searchParams.get('since') || '0', 10) || 0);
      const events = [];
      for (const e of ring) {
        if (e.seq > since) events.push({ seq: e.seq, ...e.record });
      }
      json(res, 200, {
        events,
        oldest_seq: ring.length ? ring[0].seq : seq + 1,
        latest_seq: seq,
        boot_id: BOOT_ID,
        total: accepted,
        file_lines: Object.fromEntries(fileLines),
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/event') {
      const body = await readBody(req);
      const record = await ingestPayload(body, { closeBus: false });
      if (record) push(record);
      res.writeHead(204);
      res.end();
      return;
    }

    res.writeHead(404);
    res.end();
  } catch (e) {
    try {
      json(res, 500, { error: String((e && e.message) || e) });
    } catch {
      /* socket ya muerto */
    }
  }
});

server.listen(PORT, HOST, () => {
  console.error(`[scribe-daemon] http://${HOST}:${PORT} ring=${RING_MAX}`);
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => server.close(() => process.exit(0)));
}

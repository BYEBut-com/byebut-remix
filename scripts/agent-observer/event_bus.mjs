#!/usr/bin/env node
// SCRIBE event bus — publica eventos del pipeline de observación al
// Redis Stream `byebut:agent_events`, el mismo spine que consume
// rust-autonomous-sidecar (EventHub/ObservabilityAgent) y que escriben
// los agentes vía events::publish.
//
// Formato idéntico al de rust-shared-modules/src/events/mod.rs:
// campos planos k/v — event, source, task_id, agent_name, task_type,
// success, execution_time_ms, payload (JSON string), timestamp.
//
// Reglas duras (heredadas del observer): NUNCA rompe al caller.
// - Sin REDIS_URL → no-op.
// - Redis caído/timeout → backoff de 30s por proceso, no reintenta en loop.
// - Todo el costo es fire-and-forget: los scripts no esperan al bus.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FAIL_BACKOFF_MS = 30_000;

let client = null;
let connecting = null;
let lastFailAt = 0;
let urlChecked = false;
let redisUrlValue = null;

function redisUrl() {
  if (urlChecked) return redisUrlValue;
  urlChecked = true;
  if (process.env.REDIS_URL) {
    redisUrlValue = process.env.REDIS_URL;
    return redisUrlValue;
  }
  try {
    const env = readFileSync(join(ROOT, '.env'), 'utf8');
    const m = env.match(/^REDIS_URL=(.+)$/m);
    if (m) redisUrlValue = m[1].trim();
  } catch { /* no .env */ }
  return redisUrlValue;
}

async function getClient() {
  if (client) return client;
  if (connecting) return connecting;
  const url = redisUrl();
  if (!url) return null;
  connecting = (async () => {
    const { default: Redis } = await import('ioredis');
    const c = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 1500,
      enableOfflineQueue: false,
      retryStrategy: () => null, // sin reconnect automático: un fallo = backoff manual
    });
    await c.connect();
    client = c;
    return c;
  })();
  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

// Publica un AgentEvent al stream. `ev`:
//   { event, source, task_id?, agent_name?, task_type?, success?,
//     execution_time_ms?, payload? }
// Nunca lanza; nunca bloquea más de ~1.5s extra por evento.
export async function publishEvent(ev) {
  try {
    if (!redisUrl()) return;
    if (Date.now() - lastFailAt < FAIL_BACKOFF_MS) return;
    const c = await getClient();
    if (!c) return;
    const stream = process.env.BYEBUT_EVENTS_STREAM || 'byebut:agent_events';
    const fields = [
      'event', String(ev.event || ''),
      'source', String(ev.source || 'scribe'),
      'task_id', ev.task_id ? String(ev.task_id) : '',
      'agent_name', ev.agent_name ? String(ev.agent_name) : '',
      'task_type', ev.task_type ? String(ev.task_type) : '',
      'success', ev.success === undefined || ev.success === null ? '' : String(ev.success),
      'execution_time_ms', ev.execution_time_ms ? String(ev.execution_time_ms) : '',
      'payload', JSON.stringify(ev.payload ?? null),
      'timestamp', new Date().toISOString(),
    ];
    await c.xadd(stream, '*', ...fields);
  } catch {
    lastFailAt = Date.now();
    try { client?.disconnect(); } catch { /* ignore */ }
    client = null;
  }
}

export async function closeEventBus() {
  try { client?.disconnect(); } catch { /* ignore */ }
  client = null;
}

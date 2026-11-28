#!/usr/bin/env node
// SCRIBE daemon feed — fuente de eventos compartida por los consumidores
// del observer (verify / distill / spec_harvest).
//
// Dos fuentes, una salida:
//   - daemon (push): GET :8790/events?since=seq → records nuevos del ring
//     buffer, sin tocar disco. El daemon reporta `file_lines` (líneas que
//     él mismo appendó hoy) para que el consumidor avance sus watermarks
//     de archivo sin leer los events-*.jsonl — "el que escribe lo lee".
//   - file (fallback): tail por número de línea sobre events-*.jsonl —
//     cubre eventos escritos por capture.mjs cuando el daemon está caído
//     y todo el backlog histórico.
//
// Transiciones seguras:
//   - daemon caído / feed falla      → file scan (watermarks intactos)
//   - daemon reiniciado (seq reset)  → file scan + resync daemon_since
//   - ring gap (oldest > since + 1)  → file scan + resync (eventos del
//     gap están en el archivo, el file scan los levanta)
//   - cap alcanzado con eventos pendientes en ring → daemon_since queda
//     en el último procesado (no en latest) y NO se sincronizan file_lines.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SCRIBE_URL = process.env.BYEBUT_SCRIBE_URL || 'http://127.0.0.1:8790';
const HEALTH_MS = 1500;
const EVENTS_MS = 8000;

export async function scribeGet(path, timeoutMs = HEALTH_MS) {
  try {
    const res = await fetch(`${SCRIBE_URL}${path}`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// File tail por número de línea — mismo comportamiento que el newEvents
// histórico de verify/distill/spec (el watermark avanza ANTES de yield,
// así un break por cap no re-procesa lo ya consumido).
export function* fileEvents(state, streamDir) {
  if (!existsSync(streamDir)) return;
  const files = readdirSync(streamDir)
    .filter((f) => f.startsWith('events-') && f.endsWith('.jsonl'))
    .sort();
  for (const f of files) {
    const path = join(streamDir, f);
    const seen = state.files[f] || 0;
    const lines = readFileSync(path, 'utf8').split('\n');
    // File truncado/rotado: si hay menos líneas que el watermark, restart.
    const start = lines.length < seen ? 0 : seen;
    for (let i = start; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      state.files[f] = i + 1;
      try {
        yield { file: f, line: i, record: JSON.parse(line) };
      } catch {
        /* skip malformed */
      }
    }
  }
}

function syncFileLines(state, fileLines) {
  for (const [f, n] of Object.entries(fileLines || {})) {
    if (typeof n === 'number' && n > (state.files[f] || 0)) state.files[f] = n;
  }
}

// collectScribeEvents(state, {cap, streamDir}) → {events, source}
//   source 'daemon': events = [{seq, record}]   (record incluye seq también)
//   source 'file':   events = [{file, line, record}]
// state se muta: state.files{} (watermark líneas) y state.daemon_since (seq).
export async function collectScribeEvents(state, { cap = Infinity, streamDir } = {}) {
  const health = await scribeGet('/health');
  const since = state.daemon_since;
  // boot_id: seq/ring son en memoria — un restart del daemon resetea seq
  // y puede dejar latest_seq <= since sin que se note. Si el boot_id
  // cambió (o es la primera vez), reconciliar vía file-scan.
  const sameBoot = health && state.daemon_boot === health.boot_id;
  const canFeed =
    health &&
    sameBoot &&
    typeof since === 'number' &&
    health.latest_seq >= since &&
    (health.oldest_seq == null || health.oldest_seq <= since + 1);

  if (canFeed) {
    const feed = await scribeGet(`/events?since=${since}`, EVENTS_MS);
    if (feed && Array.isArray(feed.events)) {
      const take = Math.min(feed.events.length, cap);
      const events = feed.events.slice(0, take).map((e) => ({ seq: e.seq, record: e }));
      if (take === feed.events.length) {
        // Consumí todo lo disponible: avanzo watermarks de archivo con lo
        // que el daemon reporta haber escrito (sin leer los JSONL).
        syncFileLines(state, feed.file_lines);
        state.daemon_since = feed.latest_seq;
        state.daemon_boot = feed.boot_id || health.boot_id;
      } else if (take > 0) {
        // Cap alcanzado: quedan eventos en el ring → reanudar desde el
        // último procesado; NO sincronizar file_lines (esos eventos aún
        // no se procesaron y el file scan debe poder verlos si el daemon cae).
        state.daemon_since = feed.events[take - 1].seq;
      }
      return { events, source: 'daemon' };
    }
    // feed falló → file scan cubre todo lo nuevo (los watermarks no se movieron)
  }

  // File scan + resync de daemon_since/boot si el daemon responde (init,
  // restart, gap o feed fallido: el archivo tiene todo, el file scan lo drena).
  // IMPORTANTE: solo se adopta el modo daemon cuando el file-scan DRENÓ
  // todos los archivos (events.length < cap). Si pegó el cap queda backlog
  // en disco que el ring no tiene (eventos pre-restart o pre-daemon) —
  // daemon_since/boot quedan como estaban y la próxima corrida sigue
  // file-scan hasta llegar a EOF.
  const events = [];
  let drained = true;
  for (const ev of fileEvents(state, streamDir)) {
    events.push(ev);
    if (events.length >= cap) {
      drained = false;
      break;
    }
  }
  if (health && drained) {
    state.daemon_since = health.latest_seq;
    state.daemon_boot = health.boot_id;
  }
  return { events, source: 'file' };
}

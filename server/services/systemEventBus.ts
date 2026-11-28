/**
 * System Event Bus — tail del event stream del agent-observer hacia WS.
 *
 * `.agents/data/event_stream/events-YYYY-MM-DD.jsonl` es el JSONL diario
 * que escribe el observer (SCRIBE). Este servicio lo sigue con offset de
 * bytes y broadcastea cada evento nuevo al topic WS `system.events`
 * (admin-only, ver websocketServer.ADMIN_TOPICS) → el Control Center
 * recibe push real en vez de polling.
 *
 * Poll 1s (barato: stat + read del delta). Maneja rollover de fecha,
 * truncado/rotación del archivo y errores de parse (línea parcial al
 * final del buffer se reintenta en el próximo tick).
 */

import fs from 'node:fs';
import path from 'node:path';
import { logger } from './logger.js';
import { getWebSocketServer } from './websocketServer.js';

const POLL_MS = 1_000;
const EVENTS_TOPIC = 'system.events';
const LOGS_TOPIC = 'system.logs';
const MAX_LINE = 64 * 1024;

let timer: NodeJS.Timeout | null = null;
let offset = 0;
let currentFile = '';
let partial = '';

// ── Tail del log activo (logs/*.log más reciente) → topic system.logs ──
let logOffset = 0;
let currentLogFile = '';
let logPartial = '';

function repoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, '.agents', 'data'))) return cwd;
  const parent = path.dirname(cwd);
  if (fs.existsSync(path.join(parent, '.agents', 'data'))) return parent;
  return cwd;
}

function todayFile(): string {
  const date = new Date().toISOString().slice(0, 10);
  return path.join(repoRoot(), '.agents', 'data', 'event_stream', `events-${date}.jsonl`);
}

function emit(line: string) {
  try {
    const event = JSON.parse(line);
    getWebSocketServer()?.broadcastToTopic(EVENTS_TOPIC, {
      type: 'system_event',
      topic: EVENTS_TOPIC,
      event,
      received_at: new Date().toISOString(),
    });
  } catch {
    // JSONL corrupto en una línea — el endpoint REST ya expone _raw.
  }
}

function tick() {
  tickLogs(); // independiente: corre aunque el JSONL de eventos esté quieto
  try {
    const file = todayFile();
    const isNewFile = file !== currentFile;
    if (isNewFile) {
      currentFile = file;
      partial = '';
    }
    if (!fs.existsSync(file)) {
      if (isNewFile) offset = 0;
      return;
    }

    const size = fs.statSync(file).size;
    // Archivo nuevo (arranque o rollover de fecha): saltar al final —
    // el backlog histórico ya lo sirve GET /api/v1/system/events.
    if (isNewFile) {
      offset = size;
      return;
    }
    // Rotación/truncado: el archivo achicó → reiniciar desde cero.
    if (size < offset) {
      offset = 0;
      partial = '';
    }
    if (size === offset) return;

    const fd = fs.openSync(file, 'r');
    try {
      const len = Math.min(size - offset, 4 * 1024 * 1024);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, offset);
      offset += len;
      const chunk = partial + buf.toString('utf8');
      const lines = chunk.split('\n');
      // La última línea puede estar incompleta (el writer sigue
      // escribiendo) → queda en `partial` para el próximo tick.
      partial = lines.pop() ?? '';
      if (partial.length > MAX_LINE) partial = partial.slice(-MAX_LINE);
      for (const line of lines) {
        if (line.trim()) emit(line);
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch (err) {
    logger.warn('[system-event-bus] tick error', { error: String(err) });
  }
}

function newestLogFile(): string {
  const dir = path.join(repoRoot(), 'logs');
  try {
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.log'))
      .map((f) => {
        const st = fs.statSync(path.join(dir, f));
        return { f, mtime: st.mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);
    const newest = files[0];
    return newest ? path.join(dir, newest.f) : '';
  } catch {
    return '';
  }
}

function emitLogLine(name: string, line: string) {
  getWebSocketServer()?.broadcastToTopic(LOGS_TOPIC, {
    type: 'log_line',
    topic: LOGS_TOPIC,
    log: name,
    line: line.slice(0, MAX_LINE),
    received_at: new Date().toISOString(),
  });
}

function tickLogs() {
  try {
    const file = newestLogFile();
    if (!file) return;
    const name = path.basename(file);
    const isNewFile = file !== currentLogFile;
    if (isNewFile) {
      currentLogFile = file;
      logPartial = '';
    }
    const size = fs.statSync(file).size;
    if (isNewFile) {
      logOffset = size; // solo líneas nuevas — historial vía REST
      return;
    }
    if (size < logOffset) {
      logOffset = 0;
      logPartial = '';
    }
    if (size === logOffset) return;

    const fd = fs.openSync(file, 'r');
    try {
      const len = Math.min(size - logOffset, 4 * 1024 * 1024);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, logOffset);
      logOffset += len;
      const chunk = logPartial + buf.toString('utf8');
      const lines = chunk.split('\n');
      logPartial = lines.pop() ?? '';
      if (logPartial.length > MAX_LINE) logPartial = logPartial.slice(-MAX_LINE);
      for (const line of lines) {
        if (line.trim()) emitLogLine(name, line);
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    /* log inexistente o bloqueado — el REST sigue disponible */
  }
}

export function startSystemEventBus(): void {
  if (timer) return;
  timer = setInterval(tick, POLL_MS);
  timer.unref?.();
  logger.info('[system-event-bus] started', {
    poll_ms: POLL_MS,
    topics: [EVENTS_TOPIC, LOGS_TOPIC],
  });
}

export function stopSystemEventBus(): void {
  if (timer) clearInterval(timer);
  timer = null;
}

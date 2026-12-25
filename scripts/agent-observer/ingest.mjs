#!/usr/bin/env node
// SCRIBE ingest — lógica compartida de captura de eventos Devin.
// La usan capture.mjs (fallback CLI por stdin) y daemon.mjs (HTTP server).
// Nunca lanza: devuelve null en payload vacío/inválido.

import { mkdirSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishEvent, closeEventBus } from './event_bus.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const EVENTS_DIR = join(ROOT, '.agents', 'data', 'event_stream');
const OUT_DIR = EVENTS_DIR;
const MAX_STR = 2000;
const MAX_OUTPUT = 4000;

// Solo hitos de sesión van al event bus — PostToolUse queda en el JSONL
// (miles de eventos; el stream se llenaría de ruido).
const BUS_EVENTS = {
  SessionStart: 'session.start',
  SessionEnd: 'session.end',
  UserPromptSubmit: 'session.prompt',
  PostCompaction: 'session.compaction',
  DistillHarvest: 'distill.harvest',
  DistillGate: 'distill.gate',
  DistillPromote: 'distill.promote',
};

// Redact secrets/PII before anything touches disk — prompts and tool I/O can
// contain API keys pasted by the user or echoed by commands.
const SECRET_PATTERNS = [
  /\b(sk|pk|xox[baprs]|ghp|gho|ghu|ghs|ghr|glpat|AIza|AKIA|ASIA|ya29|dop_v1|npm|pypi)[-_][A-Za-z0-9_\-]{8,}/g,
  /\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{5,}/g, // JWT
  /\b(Bearer|Basic)\s+[A-Za-z0-9_\-\.]{10,}/gi,
  /\b(api[_-]?key|apikey|secret|token|password|passwd|pwd|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|session[_-]?key|encryption[_-]?key|signing[_-]?key|webhook[_-]?secret)(\s*[:=]\s*|\s+is\s+|\s+)["']?[A-Za-z0-9_\-\.\/=+]{8,}["']?/gi,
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

// Cuánto margen extra se redacta más allá del corte: un secreto que empieza
// antes del límite sigue quedando cubierto si su cola entra en el slack.
const REDACT_SLACK = 512;

function truncate(value, max) {
  if (typeof value === 'string') {
    const origLen = value.length;
    // Cortar ANTES de redactar: los payloads de PostToolUse pueden ser MBs
    // y correr 5 regex globales sobre el string entero costaba segundos
    // por hook. Todo lo que se persiste está redactado igual; lo que queda
    // afuera del corte nunca llega a disco.
    if (origLen > max + REDACT_SLACK) value = value.slice(0, max + REDACT_SLACK);
    value = redact(value);
    return value.length > max ? value.slice(0, max) + `…[+${origLen - max} chars]` : value;
  }
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => truncate(v, max));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = truncate(v, max);
    return out;
  }
  return value;
}

function buildRecord(payload) {
  return {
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
    // Stop hook: last_assistant_message = el razonamiento/texto completo
    // del agente (Mind Model — las "pensamientos" del agente son señal).
    last_assistant_message: truncate(payload.last_assistant_message ?? null, 12000),
    source: payload.source ?? null,
    reason: payload.reason ?? null,
    summary: truncate(payload.summary ?? null, MAX_STR),
  };
}

// ingestPayload(rawJson, {closeBus}) → record | null.
// closeBus=true (default): desconecta Redis al final — correcto para
// procesos one-shot (capture.mjs). El daemon pasa false: mantiene la
// conexión ioredis caliente entre eventos.
export async function ingestPayload(raw, { closeBus = true } = {}) {
  try {
    if (!raw || !raw.trim()) return null;
    const payload = JSON.parse(raw);
    const record = buildRecord(payload);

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
    return record;
  } catch {
    // Observer must never break the agent loop.
    return null;
  } finally {
    if (closeBus) await closeEventBus();
  }
}

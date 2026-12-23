/**
 * Mind Model — destilación de señales internas → actor_beliefs.
 *
 * Spec: docs/MIND_MODEL.md §4.1/§4.2 · Agente: PsiqueAgent (delegates_http).
 *
 * Qué hace: lee el event stream del observer
 * (.agents/data/event_stream/events-*.jsonl — ya captura prompts del
 * operador vía UserPromptSubmit y razonamiento del agente vía Stop →
 * last_assistant_message), arma un digest por actor y le pide al LLM
 * (:8092 /api/chat) creencias estructuradas. Post-validación:
 *   - belief_key/domain válidos, confidence clamp 0..1, falsifier
 *     recomendado (se permite null → soft belief).
 *   - evidence_refs siempre incluye las sesiones/días fuente — ninguna
 *     creencia sin procedencia.
 *
 * Costos acotados (misma regla anti-abuso que env-signals):
 *  - MIND_MODEL_SCAN_DAILY_CAP (default 5) llamadas LLM/día vía Redis.
 *  - Máx MAX_SESSIONS sesiones y MAX_DIGEST_CHARS por digest.
 *  - LLM caído → error honesto, nunca inventa beliefs.
 */

import axios from 'axios';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { cacheIncrement, cacheGetCounter } from '../lib/redis.js';

const STREAM_DIR = join(process.cwd(), '.agents', 'data', 'event_stream');
const LLM_TIMEOUT_MS = 120_000;
const DAILY_CAP_KEY = 'byebut:mindmodel:scan:daily';
const DEFAULT_DAILY_CAP = 5;
const MAX_SESSIONS = 15;
const MAX_PROMPT_CHARS = 1200;
const MAX_MSG_CHARS = 2500;
const MAX_DIGEST_CHARS = 28_000;

function llmBaseUrl(): string {
  const url =
    process.env.BYEBUT_LLM_URL?.trim() ||
    process.env.BYEBUT_OLLAMA_URL?.trim() ||
    `http://127.0.0.1:${process.env.BYEBUT_LLM_SIDECAR_PORT?.trim() || '8092'}`;
  return url.replace(/\/+$/, '');
}

function extractChatContent(payload: unknown): string {
  if (payload && typeof payload === 'object') {
    const p = payload as Record<string, unknown>;
    const msg = p.message as Record<string, unknown> | undefined;
    if (msg && typeof msg.content === 'string') return msg.content;
    const choices = p.choices as Array<Record<string, unknown>> | undefined;
    const delta = choices?.[0]?.message as Record<string, unknown> | undefined;
    if (delta && typeof delta.content === 'string') return delta.content;
  }
  return '';
}

function isObjArr(value: unknown): value is Record<string, unknown>[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((x) => x && typeof x === 'object' && !Array.isArray(x))
  );
}

function unwrapArray(value: unknown): Record<string, unknown>[] | null {
  if (isObjArr(value)) return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const v of Object.values(value as Record<string, unknown>)) {
      if (isObjArr(v)) return v as Record<string, unknown>[];
    }
  }
  return null;
}

/** Misma estrategia probada en envSignals: fence → slice → scan. */
function extractJsonArray(text: string): Record<string, unknown>[] | null {
  for (const m of text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)) {
    try {
      const arr = unwrapArray(JSON.parse((m[1] ?? '').trim()));
      if (arr) return arr;
    } catch {
      /* siguiente */
    }
  }
  const cleaned = text.replace(/```/g, '');
  const firstArr = cleaned.indexOf('[');
  const lastArr = cleaned.lastIndexOf(']');
  if (firstArr >= 0 && lastArr > firstArr) {
    try {
      const arr = unwrapArray(JSON.parse(cleaned.slice(firstArr, lastArr + 1)));
      if (arr) return arr;
    } catch {
      /* seguir */
    }
  }
  const arrays: unknown[][] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '[') continue;
    let depth = 0;
    for (let j = i; j < text.length; j++) {
      if (text[j] === '[') depth++;
      else if (text[j] === ']') {
        depth--;
        if (depth === 0) {
          try {
            const parsed = JSON.parse(text.slice(i, j + 1));
            if (Array.isArray(parsed)) arrays.push(parsed);
          } catch {
            /* seguir */
          }
          break;
        }
      }
    }
  }
  const objArr = arrays.find((a) => isObjArr(a));
  return objArr ? (objArr as Record<string, unknown>[]) : null;
}

// ─── Lectura del event stream ────────────────────────────────────────────────

interface SessionDigest {
  session_id: string;
  prompts: string[];
  assistant_msgs: string[];
  tool_calls: number;
  days: string[];
}

export function readSessionDigests(
  opts: { days?: number; maxSessions?: number } = {}
): SessionDigest[] {
  const days = opts.days ?? 1;
  const maxSessions = opts.maxSessions ?? MAX_SESSIONS;
  if (!existsSync(STREAM_DIR)) return [];

  const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const files = readdirSync(STREAM_DIR)
    .filter((f) => /^events-\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
    .filter((f) => f.slice(7, 17) >= cutoff)
    .sort();

  const bySession = new Map<string, SessionDigest>();
  for (const file of files) {
    const day = file.slice(7, 17);
    let lines: string[];
    try {
      lines = readFileSync(join(STREAM_DIR, file), 'utf8').split('\n');
    } catch {
      continue;
    }
    for (const line of lines) {
      if (!line.trim()) continue;
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(line);
      } catch {
        continue;
      }
      const sid = typeof ev.session_id === 'string' ? ev.session_id : null;
      if (!sid) continue;
      let s = bySession.get(sid);
      if (!s) {
        s = { session_id: sid, prompts: [], assistant_msgs: [], tool_calls: 0, days: [] };
        bySession.set(sid, s);
      }
      if (!s.days.includes(day)) s.days.push(day);
      if (
        ev.hook_event_name === 'UserPromptSubmit' &&
        typeof ev.prompt === 'string' &&
        ev.prompt.trim()
      ) {
        s.prompts.push(ev.prompt.slice(0, MAX_PROMPT_CHARS));
      } else if (
        ev.hook_event_name === 'Stop' &&
        typeof ev.last_assistant_message === 'string' &&
        ev.last_assistant_message.trim()
      ) {
        s.assistant_msgs.push(ev.last_assistant_message.slice(0, MAX_MSG_CHARS));
      } else if (ev.hook_event_name === 'PostToolUse') {
        s.tool_calls++;
      }
    }
  }

  return [...bySession.values()]
    .filter((s) => s.prompts.length > 0 || s.assistant_msgs.length > 0)
    .sort((a, b) => b.days.length - a.days.length || b.tool_calls - a.tool_calls)
    .slice(0, maxSessions);
}

function buildDigest(sessions: SessionDigest[], actor: 'operator' | 'agent'): string {
  const parts: string[] = [];
  let budget = MAX_DIGEST_CHARS;
  for (const s of sessions) {
    const block: string[] = [
      `## session ${s.session_id} (días: ${s.days.join(',')}; tool_calls: ${s.tool_calls})`,
    ];
    if (actor === 'operator') {
      for (const p of s.prompts) block.push(`OPERADOR: ${p}`);
      // Contexto mínimo de lo que el agente hizo (nombres de tools no están
      // en el digest — solo conteo; suficiente para inferir prioridades).
    } else {
      for (const m of s.assistant_msgs) block.push(`AGENTE: ${m}`);
    }
    const text = block.join('\n');
    if (text.length > budget) break;
    parts.push(text);
    budget -= text.length;
  }
  return parts.join('\n\n').slice(0, MAX_DIGEST_CHARS);
}

// ─── Destilación LLM → actor_beliefs ─────────────────────────────────────────

interface CandidateBelief {
  belief_key?: string;
  belief_value?: unknown;
  confidence?: number;
  falsifier?: string | null;
}

async function distillActor(
  actorType: 'operator' | 'agent',
  actorKey: string,
  sessions: SessionDigest[]
): Promise<{ ok: boolean; inserted: number; error?: string; sessions: number }> {
  if (!sessions.length) return { ok: true, inserted: 0, sessions: 0 };
  const digest = buildDigest(sessions, actorType);
  if (!digest.trim()) return { ok: true, inserted: 0, sessions: sessions.length };

  const prompt = [
    actorType === 'operator'
      ? 'Sos PSIQUE, el modelo de mente del operador (el humano que dirige el sistema ByeBut). Analizá estos mensajes reales del operador en sesiones de trabajo con un agente de código y extraé CREENCIAS estables sobre él.'
      : 'Sos PSIQUE, el modelo de mente de los agentes de código que trabajan en ByeBut. Analizá estos razonamientos reales del agente y extraé CREENCIAS estables sobre cómo piensa/trabaja (qué prioriza, qué duda, qué corrige).',
    '',
    'Devolvé SOLO un array JSON de máximo 5 creencias:',
    '[{"belief_key":"<slug_snake_case>","belief_value":<obj con detalle>,"confidence":<0..1>,"falsifier":"<qué observación futura la refutaría>"}]',
    '',
    'Reglas: solo creencias sostenidas por el texto (prioridades, preferencias, correcciones repetidas, dudas); NO eventos únicos; NO inventes; si no hay nada estable, devolvé []; confidence = qué tan directo es el soporte; falsifier corto o null.',
    '',
    'DIGEST:',
    digest,
  ].join('\n');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = process.env.BYEBUT_LLM_API_KEY?.trim();
  if (apiKey) headers['x-api-key'] = apiKey;

  let content: string;
  let rawData: unknown;
  const callLlm = async () => {
    const res = await axios.post(
      `${llmBaseUrl()}/api/chat`,
      {
        model: process.env.MIND_MODEL_MODEL?.trim() || 'gemini-flash-lite-latest',
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        temperature: 0,
        max_tokens: 2048,
        task_type: 'classification',
      },
      { timeout: LLM_TIMEOUT_MS, headers }
    );
    return res.data;
  };
  try {
    rawData = await callLlm();
    content = extractChatContent(rawData);
    // Providers remotos a veces devuelven 200 con content "" en no-stream
    // (el mismo prompt por SSE responde bien). Un retry simple lo absorbe;
    // si persiste, se reporta error honesto más abajo.
    if (!content.trim()) {
      await new Promise((r) => setTimeout(r, 2000));
      rawData = await callLlm();
      content = extractChatContent(rawData);
    }
  } catch (err) {
    return {
      ok: false,
      inserted: 0,
      error: err instanceof Error ? err.message.slice(0, 200) : 'llm_error',
      sessions: sessions.length,
    };
  }

  // "[]" es una respuesta legítima (sin creencias estables) — no un error
  // de parseo. extractJsonArray exige arrays no vacíos, así que se
  // reconoce explícitamente antes.
  if (/^\[\s*\]$/.test(content.trim())) {
    return { ok: true, inserted: 0, sessions: sessions.length };
  }

  const arr = extractJsonArray(content);
  logger.info('[mindModel] distill raw', {
    actor: `${actorType}:${actorKey}`,
    content_len: content.length,
    json_found: Boolean(arr),
    preview: content.slice(0, 300),
    raw_preview: content.length === 0 ? JSON.stringify(rawData ?? null).slice(0, 400) : undefined,
  });
  if (!arr)
    return { ok: false, inserted: 0, error: 'no_json_in_response', sessions: sessions.length };

  const sessionIds = [...new Set(sessions.map((s) => s.session_id))];
  const days = [...new Set(sessions.flatMap((s) => s.days))];
  const evidenceRefs = [{ kind: 'event_stream', session_ids: sessionIds, days }];
  const now = new Date().toISOString();

  const rows = (arr as CandidateBelief[])
    .filter(
      (b) =>
        b &&
        typeof b.belief_key === 'string' &&
        b.belief_key.length > 0 &&
        b.belief_key.length <= 160 &&
        b.belief_value !== undefined &&
        typeof b.confidence === 'number' &&
        b.confidence >= 0 &&
        b.confidence <= 1
    )
    .slice(0, 5)
    .map((b) => ({
      actor_type: actorType,
      actor_key: actorKey,
      belief_key: String(b.belief_key).slice(0, 160),
      belief_value: b.belief_value,
      confidence: Math.min(1, Math.max(0, b.confidence as number)),
      evidence_count: sessions.length,
      evidence_refs: evidenceRefs,
      last_evidence_at: now,
      falsifier:
        typeof b.falsifier === 'string' && b.falsifier.trim() ? b.falsifier.slice(0, 500) : null,
    }));

  if (!rows.length) {
    logger.info('[mindModel] distill descartó candidatos', {
      actor: actorType,
      candidates: arr.length,
    });
    return { ok: true, inserted: 0, sessions: sessions.length };
  }

  // Upsert manual: en conflicto suma evidence_count y refresca evidencia.
  let inserted = 0;
  for (const row of rows) {
    const { data: existing } = await supabaseAdmin
      .from('actor_beliefs')
      .select('id, evidence_count, evidence_refs')
      .eq('actor_type', row.actor_type)
      .eq('actor_key', row.actor_key)
      .eq('belief_key', row.belief_key)
      .maybeSingle();
    if (existing) {
      const { error } = await supabaseAdmin
        .from('actor_beliefs')
        .update({
          belief_value: row.belief_value,
          confidence: row.confidence,
          evidence_count: (existing.evidence_count ?? 0) + row.evidence_count,
          evidence_refs: [
            ...(Array.isArray((existing as Record<string, unknown>).evidence_refs)
              ? ((existing as Record<string, unknown>).evidence_refs as unknown[])
              : []),
            ...evidenceRefs,
          ].slice(-10),
          last_evidence_at: now,
          last_updated_at: now,
          falsifier: row.falsifier,
        })
        .eq('id', existing.id);
      if (error)
        return { ok: false, inserted, error: `db:${error.message}`, sessions: sessions.length };
    } else {
      const { error } = await supabaseAdmin.from('actor_beliefs').insert({
        ...row,
        last_updated_at: now,
      });
      if (error)
        return { ok: false, inserted, error: `db:${error.message}`, sessions: sessions.length };
      inserted++;
    }
  }
  return { ok: true, inserted, sessions: sessions.length };
}

// ─── Pipeline ────────────────────────────────────────────────────────────────

export interface MindModelRunOptions {
  days?: number;
  maxSessions?: number;
  actors?: ('operator' | 'agent')[];
  agentKey?: string;
}

export interface MindModelRunResult {
  sessions_scanned: number;
  operator?: { ok: boolean; inserted: number; sessions: number; error?: string };
  agent?: { ok: boolean; inserted: number; sessions: number; error?: string };
}

export async function runMindModelScan(
  opts: MindModelRunOptions = {}
): Promise<MindModelRunResult> {
  const days = Math.min(Math.max(opts.days ?? 1, 1), 7);
  const maxSessions = Math.min(Math.max(opts.maxSessions ?? MAX_SESSIONS, 1), 40);
  const actors = opts.actors ?? ['operator', 'agent'];
  const agentKey = opts.agentKey ?? 'devin-cli';

  const sessions = readSessionDigests({ days, maxSessions });
  const result: MindModelRunResult = { sessions_scanned: sessions.length };

  const cap = Number(process.env.MIND_MODEL_SCAN_DAILY_CAP ?? DEFAULT_DAILY_CAP);
  let llmCalls = 0;

  for (const actor of actors) {
    const used = await cacheGetCounter(DAILY_CAP_KEY).catch(() => 0);
    if (used + llmCalls >= cap) {
      if (actor === 'operator')
        result.operator = { ok: false, inserted: 0, sessions: 0, error: 'daily_cap' };
      else result.agent = { ok: false, inserted: 0, sessions: 0, error: 'daily_cap' };
      continue;
    }
    const r = await distillActor(actor, actor === 'operator' ? 'operator' : agentKey, sessions);
    llmCalls++;
    if (r.ok) await cacheIncrement(DAILY_CAP_KEY, 1, 86400).catch(() => 0);
    if (actor === 'operator') result.operator = r;
    else result.agent = r;
  }

  return result;
}

export async function listActorBeliefs(
  opts: { actorType?: string; actorKey?: string; limit?: number } = {}
) {
  let q = supabaseAdmin
    .from('actor_beliefs')
    .select('*')
    .order('last_updated_at', { ascending: false })
    .limit(Math.min(opts.limit ?? 100, 500));
  if (opts.actorType) q = q.eq('actor_type', opts.actorType);
  if (opts.actorKey) q = q.eq('actor_key', opts.actorKey);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

/**
 * Env Signals — pipeline de señales externas → env_beliefs.
 *
 * Spec: docs/MIND_MODEL.md §4.3 · catálogo: docs/EXTERNAL_SIGNALS_SOURCES.md
 * Registro: .harness/external-sources.json (generado por
 * scripts/research/gen-external-sources.mjs — el .md es la fuente de verdad).
 *
 * Reglas duras (metodología anti-trucha del catálogo §0):
 *  - Toda creencia declara source_urls + fetched_at + tier_min + falsifier.
 *    source_urls nunca vacío: el claim es la URL fechada, no la opinión.
 *  - El LLM (swarm) solo EXTRAE candidatos de un snapshot ya fetheado —
 *    nunca inventa URLs: post-validación exige que las source_urls del
 *    belief estén entre las URLs realmente fetheadas para ese source.
 *  - Un fetch fallido igual deja snapshot (con error) — la evidencia del
 *    intento forma parte de la trazabilidad.
 *  - Costos acotados: fetch con timeout, un snapshot por fuente por corrida,
 *    extracción swarm opcional y con cap (`ENV_SIGNALS_EXTRACT_CAP`/día).
 */

import axios from 'axios';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { cacheIncrement, cacheGetCounter } from '../lib/redis.js';
import { classifyByRules } from './inferenceTypes.js';

const FETCH_TIMEOUT_MS = 20_000;
const MAX_BODY_CHARS = 50_000;
const EXTRACT_TIMEOUT_MS = 120_000;
const EXTRACT_DAILY_CAP_KEY = 'byebut:envsignals:extract:daily';
const DEFAULT_EXTRACT_CAP = 20;

export interface ExternalSource {
  id: string;
  n: number;
  name: string;
  niche: string;
  observes: string;
  tier: 'T1' | 'T2' | 'T3';
  urls: string[];
  cadence_days: number;
  status: 'active' | 'manual';
  last_verified: string | null;
}

interface Registry {
  generated_from: string;
  generated_at: string;
  count: number;
  sources: ExternalSource[];
}

let registryCache: { at: number; data: Registry } | null = null;
const REGISTRY_TTL_MS = 60_000;

export function loadRegistry(): Registry {
  if (registryCache && Date.now() - registryCache.at < REGISTRY_TTL_MS) return registryCache.data;
  const path = join(process.cwd(), '.harness', 'external-sources.json');
  const data = JSON.parse(readFileSync(path, 'utf8')) as Registry;
  registryCache = { at: Date.now(), data };
  return data;
}

// ─── Due-check ───────────────────────────────────────────────────────────────

async function lastFetchedBySource(): Promise<Map<string, string>> {
  const { data, error } = await supabaseAdmin
    .from('external_signal_snapshots')
    .select('source_id, fetched_at')
    .order('fetched_at', { ascending: false })
    .limit(5000);
  if (error) throw new Error(`snapshots query: ${error.message}`);
  const map = new Map<string, string>();
  for (const row of data ?? []) {
    if (!map.has(row.source_id)) map.set(row.source_id, row.fetched_at);
  }
  return map;
}

export async function dueSources(limit?: number): Promise<ExternalSource[]> {
  const reg = loadRegistry();
  const last = await lastFetchedBySource();
  const now = Date.now();
  const due = reg.sources
    .filter((s) => s.status === 'active' && s.tier !== 'T3' && s.urls.length > 0)
    .map((s) => {
      const lastAt = last.get(s.id) ? Date.parse(last.get(s.id)!) : 0;
      const ageDays = lastAt ? (now - lastAt) / 86_400_000 : Infinity;
      return { s, overdue: ageDays >= s.cadence_days, ageDays };
    })
    .filter((x) => x.overdue)
    .sort((a, b) => b.ageDays - a.ageDays)
    .map((x) => x.s);
  return limit ? due.slice(0, limit) : due;
}

// ─── Fetch + snapshot ────────────────────────────────────────────────────────

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export interface FetchResult {
  source_id: string;
  ok: boolean;
  url?: string;
  http_status?: number;
  snapshot_id?: string;
  bytes?: number;
  fetch_ms?: number;
  error?: string;
}

export async function fetchSource(source: ExternalSource): Promise<FetchResult> {
  let lastErr = 'no_urls';
  let lastResult: FetchResult | null = null;
  for (const url of source.urls) {
    const t0 = Date.now();
    try {
      const res = await axios.get<string>(url, {
        timeout: FETCH_TIMEOUT_MS,
        maxRedirects: 5,
        responseType: 'text',
        validateStatus: () => true,
        headers: {
          'user-agent':
            'ByeBut-EnvSignals/1.0 (+https://byebut.com; research bot, respects robots)',
          accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        },
      });
      const fetchMs = Date.now() - t0;
      const ctype = String(res.headers['content-type'] ?? '');
      const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      const text = /html|xml/.test(ctype) ? htmlToText(raw) : raw;
      const body = text.slice(0, MAX_BODY_CHARS);
      const bodySha = createHash('sha256').update(body, 'utf8').digest('hex');
      const { data: snap, error } = await supabaseAdmin
        .from('external_signal_snapshots')
        .insert({
          source_id: source.id,
          url,
          http_status: res.status,
          content_type: ctype.slice(0, 200) || null,
          body_sha256: bodySha,
          body_text: body || null,
          fetched_at: new Date().toISOString(),
          fetch_ms: fetchMs,
          error: res.status >= 400 ? `http_${res.status}` : null,
        })
        .select('id')
        .single();
      if (error) {
        logger.warn('[envSignals] snapshot insert falló', {
          source: source.id,
          error: error.message,
        });
        lastErr = `db:${error.message}`;
        continue;
      }
      const result: FetchResult = {
        source_id: source.id,
        ok: res.status < 400,
        url,
        http_status: res.status,
        snapshot_id: snap.id,
        bytes: body.length,
        fetch_ms: fetchMs,
        error: res.status >= 400 ? `http_${res.status}` : undefined,
      };
      lastResult = result;
      if (result.ok) return result; // primer URL que responde <400 gana
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }
  return lastResult ?? { source_id: source.id, ok: false, error: lastErr };
}

// ─── Extracción swarm → env_beliefs ──────────────────────────────────────────

interface CandidateBelief {
  domain?: string;
  belief_key?: string;
  belief_value?: unknown;
  confidence?: number;
  source_urls?: string[];
  falsifier?: string;
}

function isObjArr(value: unknown): value is unknown[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((x) => x && typeof x === 'object' && !Array.isArray(x))
  );
}

function unwrapBeliefArray(value: unknown): unknown[] | null {
  if (isObjArr(value)) return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const v of Object.values(value as Record<string, unknown>)) {
      if (isObjArr(v)) return v as unknown[];
    }
  }
  return null;
}

function extractJsonArray(text: string): unknown[] | null {
  // 1) Bloques ```json ... ``` — el LLM casi siempre responde en fence.
  for (const m of text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)) {
    try {
      const parsed = JSON.parse((m[1] ?? '').trim());
      const arr = unwrapBeliefArray(parsed);
      if (arr) return arr;
    } catch {
      /* probar siguiente bloque */
    }
  }
  // 2) JSON pelado o fence sin cerrar: limpiar ``` y tomar del primer
  //    '[' al último ']' (el modelo a veces no cierra el fence).
  const cleaned = text.replace(/```/g, '');
  const firstArr = cleaned.indexOf('[');
  const lastArr = cleaned.lastIndexOf(']');
  if (firstArr >= 0 && lastArr > firstArr) {
    try {
      const arr = unwrapBeliefArray(JSON.parse(cleaned.slice(firstArr, lastArr + 1)));
      if (arr) return arr;
    } catch {
      /* seguir */
    }
  }
  try {
    const arr = unwrapBeliefArray(JSON.parse(cleaned.trim()));
    if (arr) return arr;
  } catch {
    /* seguir */
  }
  // 3) Último recurso: escanear arrays balanceados (frágil si el JSON
  //    contiene corchetes dentro de strings — por eso va último).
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
            /* seguir buscando */
          }
          break;
        }
      }
    }
  }
  return (
    arrays.find(
      (a) => a.length > 0 && a.every((x) => x && typeof x === 'object' && !Array.isArray(x))
    ) ?? null
  );
}

export function llmBaseUrl(): string {
  const url =
    process.env.BYEBUT_LLM_URL?.trim() ||
    process.env.BYEBUT_OLLAMA_URL?.trim() ||
    `http://127.0.0.1:${process.env.BYEBUT_LLM_SIDECAR_PORT?.trim() || '8092'}`;
  return url.replace(/\/+$/, '');
}

export function extractChatContent(payload: unknown): string {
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

const EXTRACT_MODEL = () => process.env.ENV_SIGNALS_MODEL?.trim() || 'gemini-flash-lite-latest';

async function extractWithLlm(
  source: ExternalSource,
  snapshotId: string,
  snapshotUrl: string,
  bodyText: string
): Promise<{ ok: boolean; inserted: number; error?: string }> {
  const prompt = [
    `Sos un extractor de señales externas para ByeBut. Analizá el snapshot de la fuente "${source.name}" (niche: ${source.niche}; observa: ${source.observes}; tier: ${source.tier}; url: ${snapshotUrl}) y devolvé SOLO un array JSON de creencias verificables en este formato:`,
    `[{"domain":"<slug dominio>","belief_key":"<slug>","belief_value":<obj>,"confidence":<0..1>,"source_urls":["${snapshotUrl}"],"falsifier":"<qué evento refutaría>"}]`,
    `Reglas: máximo 3 creencias; JSON compacto (sin espacios de más, una línea); solo afirmá lo que el texto sostiene; source_urls debe ser exactamente ["${snapshotUrl}"]; confidence refleja qué tan directo es el soporte textual; falsifier obligatorio y corto; si no hay nada verificable, devolvé [].`,
    `SNAPSHOT:\n${bodyText.slice(0, 30_000)}`,
  ].join('\n\n');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = process.env.BYEBUT_LLM_API_KEY?.trim();
  if (apiKey) headers['x-api-key'] = apiKey;

  try {
    const res = await axios.post(
      `${llmBaseUrl()}/api/chat`,
      {
        model: EXTRACT_MODEL(),
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        temperature: 0,
        max_tokens: 2048,
        task_type: 'classification',
      },
      { timeout: EXTRACT_TIMEOUT_MS, headers }
    );
    const content = extractChatContent(res.data);
    const arr = extractJsonArray(content);
    logger.info('[envSignals] extract raw', {
      source: source.id,
      content_len: content.length,
      preview: content.slice(0, 400),
      json_found: Boolean(arr),
    });
    if (!arr) return { ok: false, inserted: 0, error: 'no_json_in_response' };
    const result = await persistBeliefs(source, snapshotId, snapshotUrl, arr);
    logger.info('[envSignals] extract persist', {
      source: source.id,
      candidates: arr.length,
      inserted: result.inserted,
      error: result.error,
    });
    return result;
  } catch (err) {
    return {
      ok: false,
      inserted: 0,
      error: err instanceof Error ? err.message.slice(0, 200) : 'llm_error',
    };
  }
}

async function persistBeliefs(
  source: ExternalSource,
  snapshotId: string,
  snapshotUrl: string,
  candidates: unknown[]
): Promise<{ ok: boolean; inserted: number; error?: string }> {
  const rows = (candidates as CandidateBelief[])
    .filter(
      (b) =>
        b &&
        typeof b.domain === 'string' &&
        b.domain.length > 0 &&
        typeof b.belief_key === 'string' &&
        b.belief_key.length > 0 &&
        b.belief_value !== undefined &&
        typeof b.confidence === 'number' &&
        b.confidence >= 0 &&
        b.confidence <= 1 &&
        typeof b.falsifier === 'string' &&
        b.falsifier.length > 0
    )
    .slice(0, 5)
    .map((b) => {
      // Anti-alucinación: las source_urls del belief deben ser URLs que
      // realmente fetheamos para esta fuente — si el agente inventó otra,
      // se reemplaza por la real.
      const claimed = Array.isArray(b.source_urls)
        ? b.source_urls.filter((u) => typeof u === 'string')
        : [];
      const valid = claimed.filter((u) => source.urls.includes(u) || u === snapshotUrl);
      const sourceUrls = valid.length ? [...new Set(valid)] : [snapshotUrl];
      return {
        domain: String(b.domain).slice(0, 120),
        belief_key: String(b.belief_key).slice(0, 160),
        belief_value: b.belief_value,
        confidence: Math.min(1, Math.max(0, b.confidence as number)),
        source_urls: sourceUrls,
        source_ids: [source.id],
        snapshot_ids: [snapshotId],
        fetched_at: new Date().toISOString(),
        tier_min: source.tier === 'T2' ? 'T2' : 'T1',
        falsifier: String(b.falsifier).slice(0, 500),
        // Inference Triad Fase 1: tipar la creencia al nacer.
        // Clave+valor+falsifier como texto — reglas deterministas.
        inference_type: classifyByRules(
          `${b.belief_key} ${JSON.stringify(b.belief_value)} ${b.falsifier}`
        ).inference_type,
      };
    });
  if (!rows.length) {
    logger.info('[envSignals] persist descartó candidatos', {
      source: source.id,
      candidates: (candidates as CandidateBelief[]).map((b) => ({
        keys: b && typeof b === 'object' ? Object.keys(b) : typeof b,
        domain: b?.domain,
        belief_key: b?.belief_key,
        confidence: b?.confidence,
        falsifier: typeof b?.falsifier,
      })),
    });
    return { ok: true, inserted: 0 };
  }

  const { error } = await supabaseAdmin
    .from('env_beliefs')
    .upsert(rows, { onConflict: 'domain,belief_key' });
  if (error) return { ok: false, inserted: 0, error: `db:${error.message}` };
  return { ok: true, inserted: rows.length };
}

// ─── Pipeline ────────────────────────────────────────────────────────────────

export interface RunOptions {
  limit?: number; // máx fuentes a fetchear en esta corrida
  extract?: boolean; // correr extracción swarm sobre snapshots nuevos
  sourceIds?: string[]; // forzar fuentes específicas (ignora due-check)
}

export interface RunResult {
  fetched: FetchResult[];
  extracted: { source_id: string; ok: boolean; inserted: number; error?: string }[];
  processed: number;
}

export async function runPipeline(opts: RunOptions = {}): Promise<RunResult> {
  const reg = loadRegistry();
  let targets: ExternalSource[];
  if (opts.sourceIds?.length) {
    targets = reg.sources.filter((s) => opts.sourceIds!.includes(s.id));
  } else {
    targets = await dueSources(opts.limit ?? 10);
  }

  const fetched: FetchResult[] = [];
  const extracted: RunResult['extracted'] = [];
  const extractCap = Number(process.env.ENV_SIGNALS_EXTRACT_CAP ?? DEFAULT_EXTRACT_CAP);

  for (const source of targets) {
    const fr = await fetchSource(source);
    fetched.push(fr);
    if (opts.extract && fr.ok && fr.snapshot_id) {
      const used = await cacheGetCounter(EXTRACT_DAILY_CAP_KEY).catch(() => 0);
      if (used >= extractCap) {
        extracted.push({ source_id: source.id, ok: false, inserted: 0, error: 'daily_cap' });
        continue;
      }
      const { data: snap } = await supabaseAdmin
        .from('external_signal_snapshots')
        .select('body_text')
        .eq('id', fr.snapshot_id)
        .single();
      if (!snap?.body_text) {
        extracted.push({ source_id: source.id, ok: false, inserted: 0, error: 'empty_snapshot' });
        continue;
      }
      const ex = await extractWithLlm(source, fr.snapshot_id, fr.url!, snap.body_text);
      extracted.push({ source_id: source.id, ...ex });
      if (ex.ok) {
        await cacheIncrement(EXTRACT_DAILY_CAP_KEY, 1, 86400).catch(() => 0);
      }
    }
  }

  return { fetched, extracted, processed: targets.length };
}

export async function listBeliefs(domain?: string, limit = 100) {
  let q = supabaseAdmin
    .from('env_beliefs')
    .select('*')
    .order('last_updated_at', { ascending: false })
    .limit(Math.min(limit, 500));
  if (domain) q = q.eq('domain', domain);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

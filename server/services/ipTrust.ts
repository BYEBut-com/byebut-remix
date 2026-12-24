/**
 * IP Trust — núcleo de evidencia y scoring.
 *
 * Reglas duras (docs/IP_TRUST_LAYER.md):
 *  - La evidencia se produce LEYENDO filas hasheadas, nunca re-derivando
 *    con LLM ni llamadas externas: O(n) sha256 sobre datos ya persistidos.
 *    Así nadie puede forzar un "juicio" que consuma recursos — el costo de
 *    producir el expediente es el costo de un SELECT + hashes locales.
 *  - El hash chain es append-only por (report_id, seq): cada evento firma
 *    {seq, type, actor, payload, prev_hash}. Verificar = re-caminar la
 *    cadena y comparar hashes; cualquier edición rompe la cadena.
 *  - El trust score es una función pura y pública de conteos — transparente,
 *    auditable, sin caja negra.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';

// ─── Hashing ─────────────────────────────────────────────────────────────────

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * JSON canónico: keys ordenadas recursivamente. Postgres JSONB NO
 * preserva el orden de las keys — sin esto, el hash escrito difiere del
 * hash recalculado al leer (detectado en verificación E2E 2026-12-21).
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

/** Hash canónico del evento: previo + contenido. Determinista. */
export function hashEvent(
  prevHash: string,
  seq: number,
  eventType: string,
  actor: string,
  payload: Record<string, unknown>
): string {
  const canonical = canonicalJson({ seq, event_type: eventType, actor, payload });
  return sha256Hex(`${prevHash}|${canonical}`);
}

export function generateReportToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString('base64url');
  return { token, hash: sha256Hex(`ip-report:${token}`) };
}

export function hashReportToken(token: string): string {
  return sha256Hex(`ip-report:${token}`);
}

export function verifyReportToken(token: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashReportToken(token), 'utf8');
  const stored = Buffer.from(storedHash, 'utf8');
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}

/** Clave pública del actor denunciado: sha256(email normalizado). */
export function actorKeyHash(email: string | undefined | null): string | null {
  if (!email || typeof email !== 'string') return null;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  return sha256Hex(`ip-actor:${normalized}`);
}

// ─── Cadena de eventos ───────────────────────────────────────────────────────

const GENESIS_HASH = '0'.repeat(64);

export interface AppendEventInput {
  reportId: string;
  eventType: string;
  actor: string;
  payload?: Record<string, unknown>;
  anchorId?: string | null;
  anchorHash?: string | null;
}

/**
 * Appendea un evento a la cadena del reporte. Devuelve el evento creado
 * (con hash) o null si la persistencia falla — nunca lanza: la evidencia
 * es best-effort pero el flujo del reporte no se rompe por ella.
 */
export async function appendEvent(input: AppendEventInput) {
  try {
    const { data: last } = await supabaseAdmin
      .from('ip_report_events')
      .select('seq, hash')
      .eq('report_id', input.reportId)
      .order('seq', { ascending: false })
      .limit(1)
      .maybeSingle();

    const seq = (last?.seq ?? 0) + 1;
    const prevHash = last?.hash ?? GENESIS_HASH;
    const payload = input.payload ?? {};
    const hash = hashEvent(prevHash, seq, input.eventType, input.actor, payload);

    const { data, error } = await supabaseAdmin
      .from('ip_report_events')
      .insert({
        report_id: input.reportId,
        seq,
        event_type: input.eventType,
        actor: input.actor,
        payload,
        prev_hash: prevHash,
        hash,
        anchor_id: input.anchorId ?? null,
        anchor_hash: input.anchorHash ?? null,
      })
      .select()
      .single();

    if (error) {
      logger.warn('[ipTrust] appendEvent insert falló', {
        reportId: input.reportId,
        seq,
        error: error.message,
      });
      return null;
    }
    return data;
  } catch (err) {
    logger.warn('[ipTrust] appendEvent excepción', {
      reportId: input.reportId,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// ─── Evidence pack (producción barata) ───────────────────────────────────────

export interface EvidenceEvent {
  seq: number;
  event_type: string;
  actor: string;
  payload: Record<string, unknown>;
  prev_hash: string;
  hash: string;
  anchor_id: string | null;
  anchor_hash: string | null;
  created_at: string;
}

export interface EvidencePack {
  report_id: string;
  status: string;
  chain_valid: boolean;
  chain_length: number;
  head_hash: string | null;
  events: EvidenceEvent[];
  generated_at: string;
  note: string;
}

/**
 * Reconstruye y verifica la cadena de evidencia de un reporte.
 * Costo: 1 SELECT + n sha256 locales. Sin LLM, sin red, sin sidecars.
 */
export async function buildEvidencePack(reportId: string): Promise<EvidencePack | null> {
  const { data: report } = await supabaseAdmin
    .from('ip_reports')
    .select('id, status')
    .eq('id', reportId)
    .maybeSingle();
  if (!report) return null;

  const { data: rows, error } = await supabaseAdmin
    .from('ip_report_events')
    .select('seq, event_type, actor, payload, prev_hash, hash, anchor_id, anchor_hash, created_at')
    .eq('report_id', reportId)
    .order('seq', { ascending: true });

  if (error || !rows) {
    logger.warn('[ipTrust] buildEvidencePack falló', {
      reportId,
      error: error?.message,
    });
    return null;
  }

  let chainValid = true;
  let expectedPrev = GENESIS_HASH;
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) chainValid = false;
    const expected = hashEvent(
      row.prev_hash,
      row.seq,
      row.event_type,
      row.actor,
      row.payload ?? {}
    );
    if (expected !== row.hash) chainValid = false;
    expectedPrev = row.hash;
  }

  return {
    report_id: reportId,
    status: report.status,
    chain_valid: chainValid,
    chain_length: rows.length,
    head_hash: rows.length ? (rows[rows.length - 1]?.hash ?? null) : null,
    events: rows as EvidenceEvent[],
    generated_at: new Date().toISOString(),
    note: 'Cadena hash verificada localmente (sha256 prev→hash). El anclaje L1 (si existe) se verifica aparte vía /api/v1/ip-trust/anchor/:hash.',
  };
}

// ─── Trust score ─────────────────────────────────────────────────────────────

export interface ActorScore {
  actor_key_hash: string;
  reports_against: number;
  confirmed_infringements: number;
  dismissed: number;
  countered: number;
  strikes: number;
  score: number;
  computed_at: string;
}

/**
 * Score público del actor: 100 − 25 por infracción confirmada, piso 0.
 * Los strikes se informan aparte (sanción = decisión admin, no automática).
 */
export async function computeActorScore(actorHash: string): Promise<ActorScore | null> {
  const [{ data: reports }, { data: strikes, count }] = await Promise.all([
    supabaseAdmin
      .from('ip_reports')
      .select('status')
      .eq('accused_key_hash', actorHash)
      .in('status', ['taken_down', 'dismissed', 'countered']),
    supabaseAdmin
      .from('ip_strikes')
      .select('id', { count: 'exact', head: true })
      .eq('actor_key_hash', actorHash),
  ]);

  if (!reports && !count) return null;

  const list = reports ?? [];
  const confirmed = list.filter((r) => r.status === 'taken_down').length;
  const dismissed = list.filter((r) => r.status === 'dismissed').length;
  const countered = list.filter((r) => r.status === 'countered').length;
  const strikeCount = count ?? 0;

  return {
    actor_key_hash: actorHash,
    reports_against: list.length,
    confirmed_infringements: confirmed,
    dismissed,
    countered,
    strikes: strikeCount,
    score: Math.max(0, 100 - 25 * confirmed),
    computed_at: new Date().toISOString(),
  };
}

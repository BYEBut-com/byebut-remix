/**
 * Market Report Service — pipeline F1 "Mordor verificable".
 *
 * Toma un tema, consulta el research service (:8087, 19 proveedores en
 * paralelo), convierte cada data_point en un claim atómico y emite un
 * BYEGlyph `attestation` por claim: firma Ed25519 + fuente + timestamp
 * de observación + hash del payload. El informe resultante es
 * verificable claim por claim en /g/<glyph>.
 *
 * Decisión de diseño: v1 es determinista (sin LLM) — cada claim es un
 * data_point REAL devuelto por una fuente, nunca texto generado. La
 * attestación dice "este dato existe y vino de esta URL en este
 * momento", no "esto es verdad". La síntesis LLM es fase posterior.
 */

import axios from 'axios';
import { createHash, randomUUID } from 'node:crypto';
import { issueGlyph } from './glyphService.js';
import { getRedisClient } from '../lib/redis.js';
import logger from './logger.js';

const SIDECAR_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';
const REPORT_TTL_SECONDS = 90 * 24 * 3600; // 90 días
const MAX_CLAIMS = 30;
const MAX_PER_SOURCE = 5;
const REDIS_PREFIX = 'byebut:report:';
const REDIS_META_PREFIX = 'byebut:report:meta:';
const REDIS_INDEX_KEY = 'byebut:reports:index'; // ZSET score=epoch ms
const INDEX_MAX = 200;
const GLYPH_PUBLIC_BASE = process.env.GLYPH_PUBLIC_BASE || 'http://127.0.0.1:3100';

export interface ReportClaim {
  n: number;
  text: string;
  provider: string;
  category?: string;
  source_url?: string;
  retrieval_date?: string;
  glyph: string;
  glyph_id: string;
}

export interface MarketReport {
  report_id: string;
  topic: string;
  generated_at: string;
  sources_retrieved: number;
  claims_count: number;
  claims: ReportClaim[];
  /** Digest determinista del research (mode fast) — resumen estructurado. */
  summary?: string;
  /** Vertical de negocio (agro, energy, esg…) — metadata para insignias. */
  vertical?: string;
  /** Atribución billing: organización/api-key que generó el informe. */
  organization_id?: string;
  api_key_id?: string;
  html: string;
}

/** Metadata liviana para el índice público (sin claims ni html). */
export interface ReportListItem {
  report_id: string;
  topic: string;
  vertical?: string;
  generated_at: string;
  claims_count: number;
  sources_retrieved: number;
}

// ── store (Redis + fallback memoria, mismo patrón que glyphService) ──

const memoryReports = new Map<string, { report: MarketReport; expiresAt: number }>();
const memoryIndex: { id: string; meta: ReportListItem; ts: number }[] = [];
const REDIS_OP_TIMEOUT_MS = 800;

function withTimeout<T>(p: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), REDIS_OP_TIMEOUT_MS)),
  ]);
}

async function storeReport(report: MarketReport): Promise<void> {
  const client = getRedisClient();

  // Índice para listado público (ZSET por timestamp + meta liviana).
  // Solo campos públicos — nunca organization_id/api_key_id.
  const item: ReportListItem = {
    report_id: report.report_id,
    topic: report.topic,
    vertical: report.vertical,
    generated_at: report.generated_at,
    claims_count: report.claims_count,
    sources_retrieved: report.sources_retrieved,
  };
  const ts = Date.now();

  let redisOk = false;
  if (client) {
    try {
      const [setRes, indexRes] = await withTimeout(
        Promise.all([
          client.set(
            `${REDIS_PREFIX}${report.report_id}`,
            JSON.stringify(report),
            'EX',
            REPORT_TTL_SECONDS
          ),
          client
            .multi()
            .zadd(REDIS_INDEX_KEY, ts, report.report_id)
            .zremrangebyrank(REDIS_INDEX_KEY, 0, -(INDEX_MAX + 1))
            .set(
              `${REDIS_META_PREFIX}${report.report_id}`,
              JSON.stringify(item),
              'EX',
              REPORT_TTL_SECONDS
            )
            .exec(),
        ]),
        [null, null] as [string | null, unknown]
      );
      redisOk = setRes === 'OK' && !!indexRes;
    } catch (e) {
      logger.warn('[MarketReport] redis store failed', { error: String(e) });
    }
  }

  // Fallback memoria: siempre que Redis no haya confirmado ambas escrituras.
  // (Duplicar cuando Redis funciona es inocuo: getMarketReport lee Redis primero.)
  if (!redisOk) {
    memoryReports.set(report.report_id, {
      report,
      expiresAt: Date.now() + REPORT_TTL_SECONDS * 1000,
    });
    memoryIndex.unshift({ id: report.report_id, meta: item, ts });
    if (memoryIndex.length > INDEX_MAX) memoryIndex.length = INDEX_MAX;
  }
}

/** Lista los informes más recientes (público). */
export async function listMarketReports(limit = 50): Promise<ReportListItem[]> {
  const n = Math.min(Math.max(limit, 1), INDEX_MAX);
  const client = getRedisClient();
  if (client) {
    try {
      const ids = await withTimeout(
        client.zrevrange(REDIS_INDEX_KEY, 0, n - 1),
        null as string[] | null
      );
      if (ids && ids.length) {
        const metas = await withTimeout(
          Promise.all(ids.map((id) => client.get(`${REDIS_META_PREFIX}${id}`))),
          null as (string | null)[] | null
        );
        if (metas) {
          const items = metas
            .filter((m): m is string => !!m)
            .map((m) => JSON.parse(m) as ReportListItem);
          if (items.length) return items;
        }
      }
    } catch {
      /* fallback memoria */
    }
  }
  return memoryIndex.slice(0, n).map((e) => e.meta);
}

export async function getMarketReport(reportId: string): Promise<MarketReport | null> {
  const client = getRedisClient();
  if (client) {
    try {
      const raw = await withTimeout(client.get(`${REDIS_PREFIX}${reportId}`), null);
      if (raw) return JSON.parse(raw) as MarketReport;
    } catch {
      /* fallback memoria */
    }
  }
  const mem = memoryReports.get(reportId);
  if (mem && mem.expiresAt > Date.now()) return mem.report;
  return null;
}

// ── research call ───────────────────────────────────────────────────

interface ResearchSource {
  name?: string;
  provider?: string;
  category?: string;
  url?: string;
  retrieval_date?: string;
  data_points?: string[];
  status?: string;
}

interface ResearchResponse {
  status?: string;
  sources_retrieved?: number;
  sources?: ResearchSource[];
  findings?: string[];
  interpretation?: { synthesis?: string; mode?: string };
}

async function queryResearch(
  topic: string,
  depth: string,
  mode: 'fast' | 'llm' = 'fast'
): Promise<ResearchResponse> {
  const res = await axios.post<ResearchResponse>(
    `${SIDECAR_URL}/api/v1/predictions/research/query`,
    {
      query: topic,
      interpret: true, // digest determinista (fast) o síntesis LLM+autocrítica (llm)
      learn: false,
      mode,
      depth,
      sources: 'auto',
    },
    {
      timeout: mode === 'llm' ? 120_000 : 60_000,
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
      },
    }
  );
  return res.data;
}

// ── claims desde data_points ────────────────────────────────────────

function buildClaims(sources: ResearchSource[]): Omit<ReportClaim, 'glyph' | 'glyph_id'>[] {
  const claims: Omit<ReportClaim, 'glyph' | 'glyph_id'>[] = [];
  const seen = new Set<string>();
  for (const src of sources) {
    if (claims.length >= MAX_CLAIMS) break;
    if (src.status && src.status !== 'ok') continue;
    const provider = src.provider || src.name || 'unknown';
    const points = (src.data_points || []).slice(0, MAX_PER_SOURCE);
    for (const text of points) {
      if (claims.length >= MAX_CLAIMS) break;
      // Filtrar líneas-resumen de conteo ("wikipedia_results: 5",
      // "arxiv_papers_found: 6") — no son claims, son telemetría de la fuente.
      if (
        /^[a-z_]+_(results|found|mentioning_topic|stories_mentioning_topic):\s*\d+\s*$/i.test(
          text.trim()
        )
      ) {
        continue;
      }
      const key = text.toLowerCase().slice(0, 120);
      if (seen.has(key)) continue;
      seen.add(key);
      claims.push({
        n: claims.length + 1,
        text: text.slice(0, 500),
        provider,
        category: src.category,
        source_url: src.url,
        retrieval_date: src.retrieval_date,
      });
    }
  }
  return claims;
}

// ── HTML del informe ────────────────────────────────────────────────

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHtml(report: Omit<MarketReport, 'html'>): string {
  const summaryHtml = report.summary
    ? `<h2>Resumen de evidencia</h2><pre class="summary">${escapeHtml(report.summary)}</pre>`
    : '';
  const rows = report.claims
    .map(
      (c) => `<tr>
  <td class="n">${c.n}</td>
  <td>${escapeHtml(c.text)}<div class="meta">${escapeHtml(c.provider)}${c.retrieval_date ? ` · ${escapeHtml(c.retrieval_date)}` : ''}</div></td>
  <td class="glyph"><a href="${GLYPH_PUBLIC_BASE}/g/${encodeURIComponent(c.glyph)}" target="_blank" rel="noreferrer">verificar ↗</a><div class="gid">${c.glyph_id}</div></td>
</tr>`
    )
    .join('\n');
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Informe verificable — ${escapeHtml(report.topic)}</title>
<style>
body{font-family:system-ui,sans-serif;background:#070d18;color:#e2e8f0;max-width:960px;margin:0 auto;padding:32px 16px}
h1{font-size:22px}h2{font-size:13px;color:#64748b;text-transform:uppercase;letter-spacing:.08em}
table{width:100%;border-collapse:collapse;margin-top:16px}
td{border-top:1px solid #1e293b;padding:10px 8px;vertical-align:top;font-size:14px}
.n{color:#64748b;width:2em}.meta{color:#64748b;font-size:11px;margin-top:4px}
.glyph{white-space:nowrap;font-size:12px}.glyph a{color:#00e599;text-decoration:none}
.gid{color:#475569;font-family:monospace;font-size:10px}
.note{color:#94a3b8;font-size:12px;margin-top:24px;line-height:1.5}
pre.summary{background:#081524;border:1px solid #1e293b;border-radius:8px;padding:14px;font-size:12px;color:#cbd5e1;white-space:pre-wrap;line-height:1.55}
</style></head><body>
<h1>${escapeHtml(report.topic)}</h1>
<h2>Informe de mercado verificable · ${report.claims_count} claims atestiguados · ${escapeHtml(report.generated_at)}</h2>
${summaryHtml}
<p class="note">Cada fila es un dato real devuelto por una fuente pública de investigación.
El enlace "verificar" abre el BYEGlyph attestation: firma Ed25519, fuente, fecha de observación e hash del payload.
Generado por ByeBut · ${report.sources_retrieved} fuentes consultadas.</p>
<table>${rows}</table>
</body></html>`;
}

// ── API pública ─────────────────────────────────────────────────────

export async function generateMarketReport(input: {
  topic: string;
  depth?: string;
  /** true → segunda pasada research con mode:'llm' para síntesis narrativa.
   *  Fail-soft: si el LLM no responde, queda el digest determinista. */
  synthesize?: boolean;
  vertical?: string;
  organizationId?: string;
  apiKeyId?: string;
}): Promise<MarketReport> {
  const topic = input.topic.trim();
  if (!topic || topic.length > 300) {
    throw new Error('topic required (<=300 chars)');
  }
  const depth = input.depth === 'deep' ? 'deep' : 'fast';

  const research = await queryResearch(topic, depth);
  let summary = research.interpretation?.synthesis;
  if (input.synthesize) {
    try {
      const llm = await queryResearch(topic, depth, 'llm');
      const llmSynthesis = llm.interpretation?.synthesis;
      if (llmSynthesis) summary = llmSynthesis;
    } catch (e) {
      logger.warn('[MarketReport] LLM synthesis failed, keeping deterministic digest', {
        error: String(e),
      });
    }
  }
  const rawClaims = buildClaims(research.sources || []);
  if (rawClaims.length === 0) {
    throw new Error('research_returned_no_claims');
  }

  const reportId = createHash('sha256')
    .update(`${topic}|${Date.now()}|${randomUUID()}`)
    .digest('hex')
    .slice(0, 24);
  const scope = `market-report:${reportId}`;

  const claims: ReportClaim[] = [];
  for (const c of rawClaims) {
    const issued = await issueGlyph({
      kind: 'attestation',
      scope,
      summary: c.text.slice(0, 140),
      payload: c,
      ttlSeconds: REPORT_TTL_SECONDS,
      singleUse: false, // un claim atestiguado se verifica infinitas veces
    });
    claims.push({ ...c, glyph: issued.glyph, glyph_id: issued.claims.id });
  }

  const base: Omit<MarketReport, 'html'> = {
    report_id: reportId,
    topic,
    generated_at: new Date().toISOString(),
    sources_retrieved: research.sources_retrieved ?? (research.sources || []).length,
    claims_count: claims.length,
    claims,
    summary: summary?.slice(0, 12000),
    vertical: input.vertical?.slice(0, 60),
    organization_id: input.organizationId,
    api_key_id: input.apiKeyId,
  };
  const report: MarketReport = { ...base, html: renderHtml(base) };
  await storeReport(report);
  return report;
}

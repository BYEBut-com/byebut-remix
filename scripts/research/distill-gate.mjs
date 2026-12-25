#!/usr/bin/env node
/**
 * distill-gate.mjs — Filtro de calidad unificado + dedup SHA-256/SimHash + promoción.
 *
 * Lee Zona 1 (`.agents/data/public-research/staging/raw_candidates.jsonl`),
 * aplica los 6 criterios de `.harness/knowledge-domains.json`:
 *   1. Relevancia para ByeBut (keywords de dominio + tech stack)
 *   2. Credibilidad normalizada por fuente (stars/velocity, SE score, HN pts, citas, RSS oficial)
 *   3. Recencia (decay 6-12m; evergreen exento)
 *   4. Densidad técnica (código/números/benchmarks vs marketing fluff)
 *   5. Verificabilidad (URLs/DOIs/refs verificables)
 *   6. Licencia identificada y anti-verbatim (<= 400 chars extracto)
 *   + Deduplicación exacta (content_sha256) y near-dup (SimHash64 Hamming <= 3)
 *
 * Opcionalmente consulta `:8087/api/v1/predictions/distill/score` (fail-open
 * a la misma fórmula local) y con `--promote` escribe síntesis original compacta
 * en Zona 2 (`self_generated/distilled_<dominio>.jsonl`) vía `POST :8087/api/v1/battery/record`.
 *
 * Uso:
 *   node scripts/research/distill-gate.mjs --dry-run
 *   node scripts/research/distill-gate.mjs --promote
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishEvent } from '../agent-observer/event_bus.mjs';
import { signedFetch } from '../lib/sidecar-sign.mjs';

process.loadEnvFile?.('.env');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MANIFEST_PATH = join(ROOT, '.harness', 'knowledge-domains.json');
const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));

const STAGING_DIR = join(ROOT, manifest.canonical_zones.staging_dir);
const RAW_FILE = join(STAGING_DIR, 'raw_candidates.jsonl');
const SCORED_FILE = join(STAGING_DIR, 'scored_candidates.jsonl');
const PROMOTED_LEDGER = join(STAGING_DIR, 'promoted_ledger.jsonl');
const STATE_REPORT = join(ROOT, '.agents', 'state', 'distill_loop_latest.json');

const PREDICTION_URL = (process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087').replace(/\/+$/, '');
const SIDECAR_KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const PROMOTE = process.argv.includes('--promote');
const DRY_RUN = process.argv.includes('--dry-run');
const NO_REMOTE_SCORE = process.argv.includes('--local-only');

const WEIGHTS = manifest.quality_gate.weights;
const THRESH_PROMOTE = manifest.quality_gate.thresholds.promote;
const THRESH_REVIEW = manifest.quality_gate.thresholds.review;
const MAX_HAMMING = manifest.quality_gate.dedup.simhash_max_hamming ?? 3;
const CONF = manifest.quality_gate.confidence_tiers;

function hammingHex64(a, b) {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i += 8) {
    let x = (parseInt(a.slice(i, i + 8), 16) ^ parseInt(b.slice(i, i + 8), 16)) >>> 0;
    while (x) {
      x &= x - 1;
      dist++;
    }
  }
  return dist;
}

function recencyScore(publishedAt, evergreen) {
  if (evergreen) return 1.0;
  if (!publishedAt) return 0.5;
  const ms = Date.parse(publishedAt);
  if (Number.isNaN(ms)) return 0.5;
  const ageDays = Math.max(0, (Date.now() - ms) / 86_400_000);
  if (ageDays <= 90) return 1.0;
  if (ageDays <= 180) return 0.85;
  if (ageDays <= 365) return 0.65;
  if (ageDays <= 730) return 0.35;
  return 0.15;
}

function credibilityScore(c) {
  const m = c.metrics || {};
  switch (c.source?.kind) {
    case 'official_rss':
      return 1.0;
    case 'github_velocity': {
      const stars = Number(m.stars || 0);
      const vel = Number(m.stars_per_day || 0);
      const starPart = Math.min(1, Math.log10(Math.max(1, stars)) / 4);
      const velPart = Math.min(1, Math.log10(Math.max(1, vel + 1)) / 2);
      return Number((0.6 * starPart + 0.4 * velPart).toFixed(3));
    }
    case 'stackexchange': {
      const qs = Number(m.q_score || 0);
      const as = Number(m.top_answer_score || 0);
      const acc = m.is_accepted ? 0.25 : 0;
      return Number(Math.min(1, acc + Math.log10(Math.max(1, qs + as + 1)) / 2.2).toFixed(3));
    }
    case 'arxiv': {
      const cites = Number(m.cited_by_count || 0);
      // Preprints muy nuevos pueden tener 0 citas — base honesta 0.55.
      return Number(Math.min(1, 0.55 + Math.log10(Math.max(1, cites + 1)) / 3).toFixed(3));
    }
    case 'npm_stats': {
      const dl = Number(m.monthly_downloads || 0);
      return Number(Math.min(1, Math.log10(Math.max(1, dl)) / 7).toFixed(3));
    }
    case 'hackernews': {
      const pts = Number(m.points || 0);
      const cm = Number(m.num_comments || 0);
      return Number(Math.min(1, Math.log10(Math.max(1, pts + cm + 1)) / 3).toFixed(3));
    }
    case 'reddit': {
      const score = Number(m.score || 0);
      return Number(Math.min(1, Math.log10(Math.max(1, score + 1)) / 3).toFixed(3));
    }
    default:
      return 0.4;
  }
}

function relevanceScore(c) {
  const domCfg = manifest.domains[c.domain];
  if (!domCfg) return 0.3;
  const hay = `${c.title || ''} ${c.excerpt_bounded || ''} ${(c.tags || []).join(' ')}`.toLowerCase();
  const kws = domCfg.keywords || [];
  if (!kws.length) return 0.6;
  const hits = kws.filter((kw) => hay.includes(kw.toLowerCase())).length;
  return Number(Math.min(1, 0.35 + (hits / Math.min(3, kws.length)) * 0.65).toFixed(3));
}

function verifiabilityScore(c) {
  const refs = (c.verifiable_refs || []).filter(Boolean);
  let score = 0.2;
  if (refs.length >= 1) score += 0.45;
  if (refs.length >= 2 || c.metrics?.doi) score += 0.25;
  if (c.source?.published_at) score += 0.1;
  return Number(Math.min(1, score).toFixed(3));
}

function synthesizeCompact(c) {
  const domCfg = manifest.domains[c.domain] || {};
  const srcKind = c.source?.kind || 'external';
  const url = c.source?.url || '';
  const pub = c.source?.published_at ? c.source.published_at.slice(0, 10) : 'n/d';
  const lic = c.source?.license_spdx || 'unknown';
  const metricPairs = Object.entries(c.metrics || {})
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .slice(0, 5)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
  const ttl = domCfg.ttl_days ? `${domCfg.ttl_days}d` : 'evergreen';
  // Síntesis original compacta con atribución (sin prosa verbatim larga).
  const briefExcerpt = String(c.excerpt_bounded || '').slice(0, 220);
  const text =
    `[${c.domain} | ${srcKind}] ${c.title} (${pub}, ttl=${ttl}, license=${lic}). ` +
    `Métricas: ${metricPairs || 'n/d'}. ` +
    `Referencia: ${briefExcerpt} Fuente: ${url}`;
  return text.slice(0, manifest.quality_gate.max_summary_chars || 1200);
}

function queryForCandidate(c) {
  const label = manifest.domains[c.domain]?.label || c.domain;
  return `¿Qué señal verificable reciente aplica a ${label}: ${String(c.title || '').slice(0, 140)}?`;
}

async function remoteDistillScore(c, breakdown, summary, query) {
  if (NO_REMOTE_SCORE) return null;
  try {
    const res = await signedFetch(`${PREDICTION_URL}/api/v1/predictions/distill/score`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : {}),
      },
      body: JSON.stringify({
        domain: c.domain,
        query,
        summary,
        files: [],
        verification: c.source?.url ? `source:${c.source.kind}:${c.source.url}` : null,
        confidence: CONF.synthesized_deterministic,
        published_at: c.source?.published_at || null,
        credibility_score: breakdown.credibility,
        technical_density: breakdown.technical_density,
        license_ok: breakdown.license_ok >= 1.0,
        evergreen: Boolean(c.evergreen),
      }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function promoteRecord(c, score, query, summary) {
  const targetFile = manifest.domains[c.domain]?.target_file || 'distilled_general.jsonl';
  const ttlDays = manifest.domains[c.domain]?.ttl_days ?? null;
  const expiresAt = ttlDays
    ? new Date(Date.now() + ttlDays * 86_400_000).toISOString()
    : null;
  const confidence = (c.verifiable_refs?.length || 0) >= 2 && score >= 0.78
    ? CONF.synthesized_corroborated
    : CONF.synthesized_deterministic;
  const payload = {
    file: targetFile,
    domain: c.domain,
    query,
    output: {
      summary,
      source_kind: c.source?.kind,
      source_url: c.source?.url,
      published_at: c.source?.published_at,
      license_spdx: c.source?.license_spdx,
      expires_at: expiresAt,
      metrics: c.metrics,
      gate_score: score,
    },
    confidence,
    source: `distill:${c.source?.kind || 'external'}`,
    dedup_key: `distill:${c.candidate_id}`,
    metadata: {
      type: 'distilled_external_signal',
      ts: new Date().toISOString(),
      content_sha256: c.content_sha256,
      simhash64: c.simhash64,
      published_at: c.source?.published_at,
      expires_at: expiresAt,
      license_spdx: c.source?.license_spdx,
      verification: 'external_metadata_cited',
      provenance: {
        origin: c.source?.kind || 'external',
        hops: [
          { step: 'distill_harvest', detail: c.source?.url || '', at: c.source?.retrieved_at },
          { step: 'distill_gate', detail: `score=${score}`, at: new Date().toISOString() },
        ],
      },
    },
  };
  const res = await signedFetch(`${PREDICTION_URL}/api/v1/battery/record`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new Error(`battery/record HTTP ${res.status}: ${await res.text()}`);
  }
  return await res.json();
}

function loadLedger() {
  const hashes = new Set();
  const simhashes = [];
  if (!existsSync(PROMOTED_LEDGER)) return { hashes, simhashes };
  for (const line of readFileSync(PROMOTED_LEDGER, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (r.content_sha256) hashes.add(r.content_sha256);
      if (r.candidate_id) hashes.add(r.candidate_id);
      if (r.simhash64) simhashes.push(r.simhash64);
    } catch { /* ignore */ }
  }
  return { hashes, simhashes };
}

async function main() {
  if (!existsSync(RAW_FILE)) {
    console.log(JSON.stringify({ status: 'no_raw_candidates', raw_file: RAW_FILE }));
    return;
  }

  const ledger = loadLedger();
  const seenHashes = new Set(ledger.hashes);
  const seenSims = [...ledger.simhashes];

  const stats = {
    ran_at: new Date().toISOString(),
    dry_run: DRY_RUN,
    promote_mode: PROMOTE,
    total_read: 0,
    dup_exact: 0,
    dup_simhash: 0,
    promote_decision: 0,
    review_decision: 0,
    reject_decision: 0,
    promoted_written: 0,
    promoted_dedup_backend: 0,
    promote_errors: [],
    by_domain_promoted: {},
  };

  const scoredLines = [];
  const ledgerLines = [];

  for (const line of readFileSync(RAW_FILE, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let c;
    try { c = JSON.parse(line); } catch { continue; }
    stats.total_read++;

    if (seenHashes.has(c.content_sha256) || seenHashes.has(c.candidate_id)) {
      stats.dup_exact++;
      continue;
    }
    if (seenSims.some((sh) => hammingHex64(sh, c.simhash64) <= MAX_HAMMING)) {
      stats.dup_simhash++;
      continue;
    }
    seenHashes.add(c.content_sha256);
    seenHashes.add(c.candidate_id);
    if (c.simhash64) seenSims.push(c.simhash64);

    const breakdown = {
      relevance: relevanceScore(c),
      credibility: credibilityScore(c),
      recency: recencyScore(c.source?.published_at, Boolean(c.evergreen)),
      technical_density: Number(Math.max(0, Math.min(1, c.technical_density ?? 0.4)).toFixed(3)),
      verifiability: verifiabilityScore(c),
      license_ok: c.source?.license_status === 'identified' ? 1.0 : 0.4,
    };

    const localScore = Number((
      WEIGHTS.relevance * breakdown.relevance +
      WEIGHTS.credibility * breakdown.credibility +
      WEIGHTS.recency * breakdown.recency +
      WEIGHTS.technical_density * breakdown.technical_density +
      WEIGHTS.verifiability * breakdown.verifiability +
      WEIGHTS.license_ok * breakdown.license_ok
    ).toFixed(3));

    const query = queryForCandidate(c);
    const summary = synthesizeCompact(c);
    const remote = await remoteDistillScore(c, breakdown, summary, query);
    const finalScore = remote ? Number(((localScore * 0.5) + (remote.score * 0.5)).toFixed(3)) : localScore;
    const decision = finalScore >= THRESH_PROMOTE
      ? 'promote'
      : finalScore >= THRESH_REVIEW
        ? 'review'
        : 'reject';

    if (decision === 'promote') stats.promote_decision++;
    else if (decision === 'review') stats.review_decision++;
    else stats.reject_decision++;

    scoredLines.push(JSON.stringify({
      candidate_id: c.candidate_id,
      domain: c.domain,
      source_kind: c.source?.kind,
      url: c.source?.url,
      local_score: localScore,
      remote_score: remote?.score ?? null,
      final_score: finalScore,
      decision,
      breakdown,
      scored_at: new Date().toISOString(),
    }));

    if (PROMOTE && !DRY_RUN && decision === 'promote') {
      try {
        const res = await promoteRecord(c, finalScore, query, summary);
        if (res.deduplicated) stats.promoted_dedup_backend++;
        else {
          stats.promoted_written++;
          stats.by_domain_promoted[c.domain] = (stats.by_domain_promoted[c.domain] || 0) + 1;
        }
        ledgerLines.push(JSON.stringify({
          candidate_id: c.candidate_id,
          content_sha256: c.content_sha256,
          simhash64: c.simhash64,
          domain: c.domain,
          score: finalScore,
          promoted_at: new Date().toISOString(),
        }));
      } catch (err) {
        stats.promote_errors.push(`${c.candidate_id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  if (!DRY_RUN) {
    mkdirSync(STAGING_DIR, { recursive: true });
    mkdirSync(dirname(STATE_REPORT), { recursive: true });
    writeFileSync(SCORED_FILE, scoredLines.join('\n') + (scoredLines.length ? '\n' : ''), 'utf8');
    if (ledgerLines.length) {
      appendFileSync(PROMOTED_LEDGER, ledgerLines.join('\n') + '\n', 'utf8');
    }
    writeFileSync(STATE_REPORT, JSON.stringify(stats, null, 2), 'utf8');
  }

  // Publicar evento al event bus del observer
  try {
    await publishEvent('distill.gate', {
      total_read: stats.total_read,
      promote_decision: stats.promote_decision,
      review_decision: stats.review_decision,
      reject_decision: stats.reject_decision,
      promoted_written: stats.promoted_written,
      backend_dedup: stats.promoted_dedup_backend,
      errors: stats.promote_errors.length,
      by_domain: stats.by_domain_promoted,
    });
  } catch (e) {
    console.warn('[distill-gate] Failed to publish event to bus:', e);
  }

  console.log(JSON.stringify(stats, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

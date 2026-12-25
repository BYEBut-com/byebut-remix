#!/usr/bin/env node
/**
 * distill-metrics-producer.mjs — Productor de métricas del loop de distillation.
 *
 * Lee los artefactos del loop (Zona 1, gate, Zona 2, state) y produce un
 * reporte JSON para la Escuadra con métricas operativas:
 *   - candidatos cosechados por dominio/fuente
 *   - distribución de decisiones (promote/review/reject)
 *   - scores promedio por dominio
 *   - latencia del gate (harvest → gate → promoción)
 *   - errores de promoción (backend dedup, HTTP)
 *   - cobertura de dominios (de 14 totales)
 *   - timestamps de última corrida
 *
 * Salida: JSON a stdout (path relativo desde repo root: reports/distill-loop.json)
 * Exit code: 0 siempre (la falta de datos es un estado válido, no error).
 */

import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const REPORT_PATH = join(ROOT, 'server', 'services', 'square', 'reports', 'distill-loop.json');

// Paths del loop
const STAGING_DIR = join(ROOT, '.agents', 'data', 'public-research', 'staging');
const RAW_FILE = join(STAGING_DIR, 'raw_candidates.jsonl');
const SCORED_FILE = join(STAGING_DIR, 'scored_candidates.jsonl');
const PROMOTED_LEDGER = join(STAGING_DIR, 'promoted_ledger.jsonl');
const STATE_FILE = join(ROOT, '.agents', 'state', 'distill_loop_latest.json');
const CANONICAL_DIR = join(ROOT, '.agents', 'training', 'canonical', 'self_generated');

// Dominios totales del manifiesto
const TOTAL_DOMAINS = 14;

function readJsonl(path) {
  if (!existsSync(path)) return [];
  const txt = readFileSync(path, 'utf8');
  if (!txt.trim()) return [];
  return txt.split('\n').filter(Boolean).map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }).filter(Boolean);
}

function readJson(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function readCanonicalSizes() {
  const domains = ['codebase', 'frontend', 'ai_ml'];
  const sizes = {};
  for (const d of domains) {
    const p = join(CANONICAL_DIR, `distilled_${d}.jsonl`);
    if (existsSync(p)) {
      const txt = readFileSync(p, 'utf8');
      sizes[d] = txt.trim() ? txt.split('\n').filter(Boolean).length : 0;
    } else {
      sizes[d] = 0;
    }
  }
  return sizes;
}

function main() {
  const raw = readJsonl(RAW_FILE);
  const scored = readJsonl(SCORED_FILE);
  const ledger = readJsonl(PROMOTED_LEDGER);
  const state = readJson(STATE_FILE);
  const canonicalSizes = readCanonicalSizes();

  // Métricas de harvest
  const harvestByDomain = {};
  const harvestBySource = {};
  for (const c of raw) {
    const d = c.domain || 'unknown';
    harvestByDomain[d] = (harvestByDomain[d] || 0) + 1;
    const s = c.source?.kind || 'unknown';
    harvestBySource[s] = (harvestBySource[s] || 0) + 1;
  }

  // Métricas de gate
  const decisions = { promote: 0, review: 0, reject: 0 };
  const scoresByDomain = {};
  const decisionByDomain = {};
  for (const c of scored) {
    const dec = c.decision || 'unknown';
    if (decisions[dec] !== undefined) decisions[dec]++;
    const d = c.domain || 'unknown';
    decisionByDomain[d] = decisionByDomain[d] || { promote: 0, review: 0, reject: 0 };
    if (decisionByDomain[d][dec] !== undefined) decisionByDomain[d][dec]++;
    const score = c.final_score || c.local_score || 0;
    if (!scoresByDomain[d]) scoresByDomain[d] = { sum: 0, count: 0 };
    scoresByDomain[d].sum += score;
    scoresByDomain[d].count++;
  }

  // Promedio de scores por dominio
  const avgScoresByDomain = {};
  for (const [d, data] of Object.entries(scoresByDomain)) {
    avgScoresByDomain[d] = data.count > 0 ? data.sum / data.count : 0;
  }

  // Cobertura de dominios
  const domainsHarvested = new Set(Object.keys(harvestByDomain));
  const domainsScored = new Set(Object.keys(scoresByDomain));
  const coverageRatio = domainsHarvested.size / TOTAL_DOMAINS;

  // Latencia del gate (si hay state con timestamps)
  let gateLatencyMs = null;
  if (state && state.ran_at && raw.length > 0) {
    // Aprox: timestamp del primer harvest → ran_at del gate
    const firstHarvestTs = raw[0]?.source?.retrieved_at;
    if (firstHarvestTs) {
      const harvestTime = new Date(firstHarvestTs).getTime();
      const gateTime = new Date(state.ran_at).getTime();
      if (gateTime > harvestTime) {
        gateLatencyMs = gateTime - harvestTime;
      }
    }
  }

  // Errores de promoción
  const promoteErrors = state?.promote_errors || [];
  const promoteErrorCount = promoteErrors.length;
  const backendDedupSkipped = state?.promoted_dedup_backend ?? 0;

  // Timestamps
  const lastHarvestAt = raw.length > 0 ? raw[raw.length - 1]?.source?.retrieved_at : null;
  const lastGateAt = state?.ran_at || null;

  const report = {
    generated_at: new Date().toISOString(),
    harvest: {
      total: raw.length,
      by_domain: harvestByDomain,
      by_source: harvestBySource,
      domains_covered: domainsHarvested.size,
      domains_total: TOTAL_DOMAINS,
      coverage_ratio: coverageRatio,
      last_at: lastHarvestAt,
    },
    gate: {
      total: scored.length,
      decisions,
      by_domain: decisionByDomain,
      avg_scores_by_domain: avgScoresByDomain,
      latency_ms: gateLatencyMs,
      last_at: lastGateAt,
    },
    promotion: {
      promoted: ledger.length,
      backend_dedup_skipped: backendDedupSkipped,
      errors: promoteErrorCount,
      error_details: promoteErrors.slice(0, 5), // máximo 5
    },
    canonical: {
      sizes: canonicalSizes,
      total_records: Object.values(canonicalSizes).reduce((a, b) => a + b, 0),
    },
    state: {
      dry_run: state?.dry_run ?? false,
      promote_mode: state?.promote_mode ?? false,
      dup_exact: state?.dup_exact ?? 0,
      dup_simhash: state?.dup_simhash ?? 0,
    },
    health: {
      status: 'unknown',
      reason: '',
    },
  };

  // Calcular health status simple
  if (raw.length === 0 && scored.length === 0) {
    report.health.status = 'idle';
    report.health.reason = 'sin datos de harvest ni gate';
  } else if (scored.length === 0) {
    report.health.status = 'stale';
    report.health.reason = 'hay harvest pero sin gate';
  } else if (state?.promote_mode && ledger.length === 0 && scored.decisions?.promote > 0) {
    report.health.status = 'degraded';
    report.health.reason = 'gate corrió pero no promovió nada';
  } else if (promoteErrorCount > 0) {
    report.health.status = 'degraded';
    report.health.reason = `${promoteErrorCount} errores de promoción`;
  } else if (coverageRatio < 0.5) {
    report.health.status = 'partial';
    report.health.reason = `cobertura baja (${(coverageRatio * 100).toFixed(0)}% de dominios)`;
  } else {
    report.health.status = 'healthy';
    report.health.reason = 'loop funcionando';
  }

  // Escribir reporte
  const reportDir = dirname(REPORT_PATH);
  if (!existsSync(reportDir)) {
    mkdirSync(reportDir, { recursive: true });
  }
  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main();

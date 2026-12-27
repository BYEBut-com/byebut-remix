#!/usr/bin/env node
/**
 * prediction-accuracy.mjs — consumidor del analytics-engine (:8093).
 *
 * El engine mantiene `prediction_exec` en RAM (Arrow2/DataFusion) cargado
 * desde .agents/state/prediction_execution_records.jsonl (~446k filas) y
 * expone POST /api/v1/analytics/query (SQL). Hasta ahora nadie lo consumía
 * fuera de chaos-drill — este script es el primer consumidor de producto:
 *
 *   1. Consulta accuracy por method_id (ventana configurable, default 7d).
 *   2. Escribe .agents/data/prediction-accuracy-latest.json (snapshot).
 *   3. Appendea .agents/data/prediction-accuracy.jsonl (serie temporal).
 *
 * Lo invoca swarm-digest.mjs (cron hourly) y puede correrse a mano.
 *
 * Uso: node scripts/metrics/prediction-accuracy.mjs [--days N] [--no-write]
 * Env: ANALYTICS_URL (default http://127.0.0.1:8093), SIDECAR_API_KEY.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}

const ANALYTICS_URL = (process.env.ANALYTICS_URL || 'http://127.0.0.1:8093').replace(/\/+$/, '');
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const DATA_DIR = path.join(ROOT, '.agents', 'data');
const LATEST = path.join(DATA_DIR, 'prediction-accuracy-latest.json');
const HISTORY = path.join(DATA_DIR, 'prediction-accuracy.jsonl');

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function analyticsQuery(sql, timeoutMs = 60_000) {
  const response = await fetch(`${ANALYTICS_URL}/api/v1/analytics/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY },
    body: JSON.stringify({ sql }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json) {
    throw new Error(`analytics query HTTP ${response.status}: ${JSON.stringify(json)?.slice(0, 200)}`);
  }
  return json;
}

/**
 * Devuelve el snapshot de accuracy. No escribe nada.
 * @param {{days?: number}} opts
 */
export async function collectPredictionAccuracy({ days = 7 } = {}) {
  const cutoff = Math.floor(Date.now() / 1000) - days * 86400;

  const [byMethod, totals, recent] = await Promise.all([
    analyticsQuery(
      `SELECT method_id, count(*) AS n, avg(confidence_pct) AS avg_confidence, ` +
      `avg(CASE WHEN was_successful THEN 1.0 ELSE 0.0 END) AS success_rate, ` +
      `avg(predicted_time_hours) AS avg_predicted_h, avg(actual_time_hours) AS avg_actual_h ` +
      `FROM prediction_exec WHERE ts >= ${cutoff} GROUP BY method_id ORDER BY n DESC LIMIT 25`
    ),
    analyticsQuery(
      `SELECT count(*) AS n, avg(confidence_pct) AS avg_confidence, ` +
      `avg(CASE WHEN was_successful THEN 1.0 ELSE 0.0 END) AS success_rate ` +
      `FROM prediction_exec WHERE ts >= ${cutoff}`
    ),
    analyticsQuery(
      `SELECT method_id, count(*) AS n, ` +
      `avg(CASE WHEN was_successful THEN 1.0 ELSE 0.0 END) AS success_rate ` +
      `FROM prediction_exec WHERE ts >= ${Math.floor(Date.now() / 1000) - 86400} GROUP BY method_id ORDER BY n DESC LIMIT 10`
    ),
  ]);

  const totalRow = totals.rows?.[0] ?? {};
  return {
    generated_at: new Date().toISOString(),
    window_days: days,
    cutoff_ts: cutoff,
    totals: {
      predictions: Number(totalRow.n ?? 0),
      avg_confidence: totalRow.avg_confidence ?? null,
      success_rate: totalRow.success_rate ?? null,
    },
    by_method: (byMethod.rows ?? []).map((r) => ({
      method_id: r.method_id,
      n: Number(r.n),
      avg_confidence: r.avg_confidence,
      success_rate: r.success_rate,
      avg_predicted_h: r.avg_predicted_h,
      avg_actual_h: r.avg_actual_h,
    })),
    last_24h: (recent.rows ?? []).map((r) => ({
      method_id: r.method_id,
      n: Number(r.n),
      success_rate: r.success_rate,
    })),
    source: 'rust-analytics-engine /api/v1/analytics/query (prediction_exec)',
  };
}

export function persistPredictionAccuracy(snapshot) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(LATEST, JSON.stringify(snapshot, null, 2));
  appendFileSync(HISTORY, JSON.stringify({
    ts: snapshot.generated_at,
    window_days: snapshot.window_days,
    predictions: snapshot.totals.predictions,
    success_rate: snapshot.totals.success_rate,
    avg_confidence: snapshot.totals.avg_confidence,
  }) + '\n');
}

async function main() {
  const days = Number(argValue('--days') || process.env.PREDICTION_ACCURACY_DAYS || 7);
  const dryRun = process.argv.includes('--no-write');
  const snapshot = await collectPredictionAccuracy({ days });
  if (!dryRun) persistPredictionAccuracy(snapshot);
  const top = snapshot.by_method.slice(0, 5)
    .map((m) => `${m.method_id}: n=${m.n} succ=${(m.success_rate * 100).toFixed(1)}%`)
    .join(' | ');
  console.log(JSON.stringify({
    ts: snapshot.generated_at,
    days,
    predictions: snapshot.totals.predictions,
    success_rate: snapshot.totals.success_rate,
    top_methods: top,
    latest: dryRun ? null : path.relative(ROOT, LATEST),
  }, null, 2));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(JSON.stringify({ ts: new Date().toISOString(), error: e.message }));
    process.exit(1);
  });
}

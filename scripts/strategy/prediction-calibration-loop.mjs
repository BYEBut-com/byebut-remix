#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { signedFetch } from '../lib/sidecar-sign.mjs';

process.loadEnvFile?.('.env');
const BASE = (process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087').replace(/\/+$/, '');
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const DRY_RUN = process.argv.includes('--dry-run');

// Límites del loop
const TUNE_TIMEOUT_MS = 30_000; // timeout para tune

let latestResult = { status: null, body: null, error: null };
try {
  const latest = await signedFetch(`${BASE}/api/v1/predictions/calibration/latest`, {
    headers: KEY ? { 'x-sidecar-key': KEY } : {},
    signal: AbortSignal.timeout(45_000),
  });
  const latestText = await latest.text();
  latestResult.status = latest.status;
  latestResult.body = latestText ? JSON.parse(latestText) : null;
  if (!latest.ok) latestResult.error = `HTTP ${latest.status}`;
} catch (error) {
  latestResult.error = error instanceof Error ? error.message : String(error);
}

// Snapshot directo de calibración (Brier/curva/drift, ~300ms) — fuente
// real para decidir tune. /calibration/latest es el reporte anclado en
// L1 (verificación on-chain, más lento) y NO trae predictors[].win_rate:
// el shape real es {anchored, report:{...snapshot}}.
let calibrationResult = { status: null, body: null, error: null };
try {
  const cal = await signedFetch(`${BASE}/api/v1/predictions/calibration`, {
    headers: KEY ? { 'x-sidecar-key': KEY } : {},
    signal: AbortSignal.timeout(10_000),
  });
  const calText = await cal.text();
  calibrationResult.status = cal.status;
  calibrationResult.body = calText ? JSON.parse(calText) : null;
  if (!cal.ok) calibrationResult.error = `HTTP ${cal.status}`;
} catch (error) {
  calibrationResult.error = error instanceof Error ? error.message : String(error);
}

let anchorResult = { attempted: !DRY_RUN, status: null, body: null, error: null };
if (!DRY_RUN) {
  try {
    const anchor = await signedFetch(`${BASE}/api/v1/predictions/calibration/anchor`, {
      method: 'POST',
      headers: KEY ? { 'Content-Type': 'application/json', 'x-sidecar-key': KEY } : { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    const anchorText = await anchor.text();
    anchorResult.status = anchor.status;
    anchorResult.body = anchorText ? JSON.parse(anchorText) : null;
    if (!anchor.ok) anchorResult.error = `HTTP ${anchor.status}`;
  } catch (error) {
    anchorResult.error = error instanceof Error ? error.message : String(error);
  }
}

// Auto-tuning cuando la calibración lo justifica: drift detectado o
// Brier alto. /predictions/tune es idempotente y global (recalcula
// confidence_min desde domain_metrics weighted_accuracy) — no acepta
// predictors; el body viejo nunca se usó.
const BRIER_TUNE_THRESHOLD = 0.25;
let tuneResult = {
  attempted: false,
  status: null,
  body: null,
  error: null,
  attempts: 0,
  ...(DRY_RUN ? { skipped: 'dry_run' } : {}),
};
const calBody = calibrationResult.body || {};
const shouldTune = !DRY_RUN
  && calBody.has_data === true
  && ((calBody.drift && calBody.drift.is_drifting === true)
    || (typeof calBody.brier_score === 'number' && calBody.brier_score > BRIER_TUNE_THRESHOLD));
if (shouldTune) {
  tuneResult.attempted = true;
  tuneResult.attempts = 1;
  console.log(`[calibration] Tuning: drift=${calBody.drift?.is_drifting} brier=${calBody.brier_score}`);
  try {
    const tune = await signedFetch(`${BASE}/api/v1/predictions/tune`, {
      method: 'POST',
      headers: KEY ? { 'Content-Type': 'application/json', 'x-sidecar-key': KEY } : { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(TUNE_TIMEOUT_MS + 5_000),
    });
    const tuneText = await tune.text();
    tuneResult.status = tune.status;
    tuneResult.body = tuneText ? JSON.parse(tuneText) : null;
    if (!tune.ok) tuneResult.error = `HTTP ${tune.status}`;
  } catch (error) {
    tuneResult.error = error instanceof Error ? error.message : String(error);
  }
}

const report = {
  generated_at: new Date().toISOString(),
  source: BASE,
  dry_run: DRY_RUN,
  calibration: calibrationResult,
  latest: latestResult,
  anchor: anchorResult,
  tune: tuneResult,
  config: {
    brier_tune_threshold: BRIER_TUNE_THRESHOLD,
    tune_timeout_ms: TUNE_TIMEOUT_MS,
  },
};
mkdirSync('reports', { recursive: true });
const stamp = report.generated_at.replace(/[:.]/g, '-');
const out = path.resolve('reports', `prediction-calibration-${stamp}.json`);
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(out);
if (
  latestResult.error
  || (latestResult.status !== null && latestResult.status >= 400)
  || (!DRY_RUN && (anchorResult.error || tuneResult.error))
) {
  process.exitCode = 1;
}

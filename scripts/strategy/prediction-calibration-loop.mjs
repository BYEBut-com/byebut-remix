#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

process.loadEnvFile?.('.env');
const BASE = (process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087').replace(/\/+$/, '');
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';

// Límites de auto-tuning
const TUNE_THRESHOLD = 0.6; // win_rate mínimo para no tunear
const MAX_TUNE_ATTEMPTS = 3; // máximo de intentos por run
const TUNE_TIMEOUT_MS = 30_000; // timeout para tune

let latestResult = { status: null, body: null, error: null };
try {
  const latest = await fetch(`${BASE}/api/v1/predictions/calibration/latest`, {
    headers: KEY ? { 'x-sidecar-key': KEY } : {},
    signal: AbortSignal.timeout(10_000),
  });
  const latestText = await latest.text();
  latestResult.status = latest.status;
  latestResult.body = latestText ? JSON.parse(latestText) : null;
  if (!latest.ok) latestResult.error = `HTTP ${latest.status}`;
} catch (error) {
  latestResult.error = error instanceof Error ? error.message : String(error);
}

let anchorResult = { attempted: true, status: null, body: null, error: null };
try {
  const anchor = await fetch(`${BASE}/api/v1/predictions/calibration/anchor`, {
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

// Auto-tuning si win_rate < threshold
let tuneResult = { attempted: false, status: null, body: null, error: null, attempts: 0 };
if (latestResult.body && latestResult.body.predictors) {
  const lowPredictors = latestResult.body.predictors.filter(p => (p.win_rate || 0) < TUNE_THRESHOLD);
  if (lowPredictors.length > 0) {
    tuneResult.attempted = true;
    tuneResult.attempts = Math.min(lowPredictors.length, MAX_TUNE_ATTEMPTS);
    console.log(`[calibration] Tuning ${tuneResult.attempts} predictors con win_rate < ${TUNE_THRESHOLD}`);
    try {
      const tune = await fetch(`${BASE}/api/v1/predictions/tune`, {
        method: 'POST',
        headers: KEY ? { 'Content-Type': 'application/json', 'x-sidecar-key': KEY } : { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          predictors: lowPredictors.slice(0, MAX_TUNE_ATTEMPTS).map(p => p.id),
          max_iterations: 10,
          timeout_ms: TUNE_TIMEOUT_MS,
        }),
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
}

const report = {
  generated_at: new Date().toISOString(),
  source: BASE,
  latest: latestResult,
  anchor: anchorResult,
  tune: tuneResult,
  config: {
    tune_threshold: TUNE_THRESHOLD,
    max_tune_attempts: MAX_TUNE_ATTEMPTS,
    tune_timeout_ms: TUNE_TIMEOUT_MS,
  },
};
mkdirSync('reports', { recursive: true });
const stamp = report.generated_at.replace(/[:.]/g, '-');
const out = path.resolve('reports', `prediction-calibration-${stamp}.json`);
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(out);

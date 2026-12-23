/**
 * Inference Metrics — contadores de clasificación y uso por tipo.
 *
 * Spec: docs/INFERENCE_TRIAD_SPEC.md §métricas.
 * En memoria + persistencia best-effort en .agents/state/inference_metrics.json
 * ( throttle de 60s ). Nunca romper el request por métricas.
 */

import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { logger } from './logger.js';
import type { InferenceType } from './inferenceTypes.js';

const STATE_DIR = join(process.cwd(), '.agents', 'state');
const STATE_FILE = join(STATE_DIR, 'inference_metrics.json');
const PERSIST_INTERVAL_MS = 60_000;

interface TypeCounter {
  calls: number;
  latency_sum_ms: number;
  latency_max_ms: number;
}

interface MetricsState {
  classify_calls: Record<string, TypeCounter>;
  classify_by_source: Record<string, number>;
}

function emptyState(): MetricsState {
  return { classify_calls: {}, classify_by_source: {} };
}

function loadState(): MetricsState {
  try {
    if (existsSync(STATE_FILE)) {
      const raw = JSON.parse(readFileSync(STATE_FILE, 'utf8')) as Partial<MetricsState>;
      return {
        classify_calls: raw.classify_calls ?? {},
        classify_by_source: raw.classify_by_source ?? {},
      };
    }
  } catch (err) {
    logger.warn('[inferenceMetrics] no se pudo leer estado persistido', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  return emptyState();
}

const state: MetricsState = loadState();
let lastPersistAt = 0;
let dirty = false;

function maybePersist() {
  const now = Date.now();
  if (!dirty || now - lastPersistAt < PERSIST_INTERVAL_MS) return;
  lastPersistAt = now;
  dirty = false;
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (err) {
    logger.warn('[inferenceMetrics] persist falló', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/** Registra una llamada a /inference/classify. */
export function recordClassify(
  inferenceType: InferenceType,
  latencyMs: number,
  source: string
): void {
  const key = inferenceType;
  const c = (state.classify_calls[key] ??= { calls: 0, latency_sum_ms: 0, latency_max_ms: 0 });
  c.calls += 1;
  c.latency_sum_ms += latencyMs;
  if (latencyMs > c.latency_max_ms) c.latency_max_ms = latencyMs;
  state.classify_by_source[source] = (state.classify_by_source[source] ?? 0) + 1;
  dirty = true;
  maybePersist();
}

/** Snapshot serializable para GET /metrics. */
export function snapshot(): Record<string, unknown> {
  maybePersist();
  const classify_calls: Record<string, Record<string, number>> = {};
  for (const [type, c] of Object.entries(state.classify_calls)) {
    classify_calls[type] = {
      calls: c.calls,
      latency_avg_ms: c.calls > 0 ? Math.round(c.latency_sum_ms / c.calls) : 0,
      latency_max_ms: c.latency_max_ms,
    };
  }
  return {
    classify_calls,
    classify_by_source: { ...state.classify_by_source },
    persisted_at: new Date().toISOString(),
  };
}

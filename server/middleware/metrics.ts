/**
 * ByeBut Backend - Metrics Collection Middleware
 *
 * Collects request metrics (count, duration) for monitoring.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Race Condition Metrics Added: 2026-10-15
 */

import { Request, Response, NextFunction } from 'express';

// Constants
const MAX_DURATIONS_PER_ENDPOINT = 100;
const P50_PERCENTILE = 0.5;
const P95_PERCENTILE = 0.95;
const P99_PERCENTILE = 0.99;

interface MetricsData {
  count: number;
  durations: number[];
}

interface MetricsResult {
  count: number;
  p50: number;
  p95: number;
  p99: number;
  avg: number;
}

interface RaceConditionMetrics {
  totalDetected: number;
  byLockKey: Map<string, number>;
  lastDetected: Map<string, number>;
}

const requestMetrics = new Map<string, MetricsData>();

// Race condition tracking
const raceConditionMetrics: RaceConditionMetrics = {
  totalDetected: 0,
  byLockKey: new Map<string, number>(),
  lastDetected: new Map<string, number>(),
};

// Auth metrics: requests que llegaron CON header Authorization y su
// resultado. attempts = Bearer/JWT presente; failures = 401/403.
// Se mide en 'finish' porque el status recién está disponible ahí.
const authMetrics = {
  attempts: 0,
  successes: 0,
  failures: 0,
};

// ── Upstream latency (requests Express→sidecars Rust) ────────────────────
// Prefijos de apiV1Router que terminan proxied a un sidecar (ver mounts en
// routes/loader.ts). La duración se mide en 'finish' = latencia total del
// request (middlewares + proxy + respuesta sidecar), NO solo el fetch al
// upstream — es la latencia de negocio que ve el cliente.
// OJO: /api/v1/predictions es multi-mount (predictionRustRoutes + routes
// locales predictions.ts/prediction-learning.ts) → la métrica mezcla ambos.
// /api/v1/autonomous es Express-local (autonomousBridge) que puede llamar
// al sidecar por dentro; se agrupa con :8084 por afinidad de dominio.
// Overhead: un regex match por request, sin async extra.
interface UpstreamMetricsData {
  count: number;
  durations: number[]; // ms, últimos MAX_DURATIONS_PER_ENDPOINT
}

const upstreamMetrics = new Map<string, UpstreamMetricsData>();

const SIDECAR_UPSTREAMS: ReadonlyArray<{ upstream: string; port: number; re: RegExp }> = [
  {
    upstream: 'rust-autonomous-sidecar',
    port: 8084,
    re: /^\/api\/v1\/(subagents|autonomous-rust|autonomous)(\/|$)/,
  },
  {
    upstream: 'rust-prediction-sidecar',
    port: 8087,
    re: /^\/api\/v1\/predictions(\/|$)/,
  },
  {
    upstream: 'rust-game-dev-sidecar',
    port: 8090,
    re: /^\/api\/v1\/game-dev(\/|$)/,
  },
  {
    upstream: 'rust-media-sidecar',
    port: 8083,
    re: /^\/api\/v1\/media(\/|$)/,
  },
];

function matchSidecarUpstream(path: string): { upstream: string; port: number } | null {
  for (const candidate of SIDECAR_UPSTREAMS) {
    if (candidate.re.test(path)) {
      return { upstream: candidate.upstream, port: candidate.port };
    }
  }
  return null;
}

function percentile(sorted: number[], p: number): number {
  return sorted.length > 0 ? sorted[Math.floor(sorted.length * p)] || 0 : 0;
}

export interface UpstreamLatencyResult {
  upstream: string;
  port: number;
  count: number;
  avg_ms: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  max_ms: number;
}

export function getUpstreamLatency(): {
  generated_at: string;
  upstreams: UpstreamLatencyResult[];
  note: string;
} {
  const upstreams: UpstreamLatencyResult[] = [];

  for (const [key, metrics] of upstreamMetrics.entries()) {
    const [upstream = '', portStr = '0'] = key.split(':');
    const sortedDurations = [...metrics.durations].sort((a, b) => a - b);
    const sum = sortedDurations.reduce((acc, val) => acc + val, 0);
    upstreams.push({
      upstream,
      port: parseInt(portStr, 10),
      count: metrics.count,
      avg_ms: sortedDurations.length > 0 ? Math.round(sum / sortedDurations.length) : 0,
      p50_ms: percentile(sortedDurations, P50_PERCENTILE),
      p95_ms: percentile(sortedDurations, P95_PERCENTILE),
      p99_ms: percentile(sortedDurations, P99_PERCENTILE),
      max_ms: sortedDurations.length > 0 ? (sortedDurations[sortedDurations.length - 1] ?? 0) : 0,
    });
  }

  upstreams.sort((a, b) => a.upstream.localeCompare(b.upstream));

  return {
    generated_at: new Date().toISOString(),
    upstreams,
    note: 'Duración total del request Express (middleware + proxy) para paths que terminan en sidecars Rust. Ventana: últimos 100 requests por upstream.',
  };
}

export function getAuthMetrics(): {
  attempts: number;
  successes: number;
  failures: number;
  jwtValidationRate: number | null;
  authFailureRate: number | null;
} {
  const { attempts, successes, failures } = authMetrics;
  return {
    attempts,
    successes,
    failures,
    jwtValidationRate: attempts > 0 ? (successes / attempts) * 100 : null,
    authFailureRate: attempts > 0 ? (failures / attempts) * 100 : null,
  };
}

export function metricsCollector(req: Request, res: Response, next: NextFunction) {
  const startTime = Date.now();
  const key = `${req.method}:${req.path}`;
  const hadAuthHeader = Boolean(req.headers.authorization);
  const upstream = matchSidecarUpstream(req.path);

  res.on('finish', () => {
    const duration = Date.now() - startTime;

    if (upstream) {
      const upstreamKey = `${upstream.upstream}:${upstream.port}`;
      const data = upstreamMetrics.get(upstreamKey) || { count: 0, durations: [] };
      data.count += 1;
      data.durations.push(duration);
      if (data.durations.length > MAX_DURATIONS_PER_ENDPOINT) {
        data.durations.shift();
      }
      upstreamMetrics.set(upstreamKey, data);
    }

    const metrics = requestMetrics.get(key) || { count: 0, durations: [] };
    metrics.count += 1;
    metrics.durations.push(duration);

    if (metrics.durations.length > MAX_DURATIONS_PER_ENDPOINT) {
      metrics.durations.shift();
    }

    requestMetrics.set(key, metrics);

    if (hadAuthHeader) {
      authMetrics.attempts += 1;
      if (res.statusCode === 401 || res.statusCode === 403) {
        authMetrics.failures += 1;
      } else if (res.statusCode < 500) {
        authMetrics.successes += 1;
      }
    }
  });

  next();
}

export function getMetrics(): Record<string, MetricsResult> {
  const result: Record<string, MetricsResult> = {};

  for (const [key, metrics] of requestMetrics.entries()) {
    const sortedDurations = [...metrics.durations].sort((a, b) => a - b);
    const sum = sortedDurations.reduce((acc, val) => acc + val, 0);
    const avg = sortedDurations.length > 0 ? sum / sortedDurations.length : 0;

    const p50Index = Math.floor(sortedDurations.length * P50_PERCENTILE);
    const p95Index = Math.floor(sortedDurations.length * P95_PERCENTILE);
    const p99Index = Math.floor(sortedDurations.length * P99_PERCENTILE);

    result[key] = {
      count: metrics.count,
      p50: sortedDurations[p50Index] || 0,
      p95: sortedDurations[p95Index] || 0,
      p99: sortedDurations[p99Index] || 0,
      avg: Math.round(avg),
    };
  }

  return result;
}

export function resetMetrics() {
  requestMetrics.clear();
  upstreamMetrics.clear();
  raceConditionMetrics.totalDetected = 0;
  raceConditionMetrics.byLockKey.clear();
  raceConditionMetrics.lastDetected.clear();
  authMetrics.attempts = 0;
  authMetrics.successes = 0;
  authMetrics.failures = 0;
}

/**
 * Record a race condition detection
 *
 * @param lockKey - The lock key where race condition was detected
 */
export function recordRaceCondition(lockKey: string): void {
  raceConditionMetrics.totalDetected += 1;

  const currentCount = raceConditionMetrics.byLockKey.get(lockKey) || 0;
  raceConditionMetrics.byLockKey.set(lockKey, currentCount + 1);

  raceConditionMetrics.lastDetected.set(lockKey, Date.now());
}

/**
 * Get race condition metrics
 *
 * @returns Race condition metrics
 */
export function getRaceConditionMetrics(): {
  totalDetected: number;
  byLockKey: Record<string, number>;
  lastDetected: Record<string, number>;
} {
  const byLockKey: Record<string, number> = {};
  const lastDetected: Record<string, number> = {};

  for (const [key, count] of raceConditionMetrics.byLockKey.entries()) {
    byLockKey[key] = count;
  }

  for (const [key, timestamp] of raceConditionMetrics.lastDetected.entries()) {
    lastDetected[key] = timestamp;
  }

  return {
    totalDetected: raceConditionMetrics.totalDetected,
    byLockKey,
    lastDetected,
  };
}

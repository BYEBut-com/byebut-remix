/**
 * metricsProducer — productor continuo de métricas UMS.
 *
 * Escribe muestras reales del proceso Node directamente en Redis con el
 * mismo formato que POST /api/v1/metrics/emit (sorted set
 * `ums:metric:<source>:<metric>` → JSON sample), para que el panel admin
 * (/admin/internal/monitoring + GET /api/v1/metrics/query) tenga datos sin
 * depender de emisión manual por HTTP.
 *
 * Métricas emitidas (source='byebut-api', intervalo configurable
 * UMS_PRODUCER_INTERVAL_MS, default 60s):
 *   - byebut_nodejs_rss_bytes / heap_used_bytes / external_bytes
 *   - byebut_nodejs_uptime_seconds
 *   - byebut_process_cpu_user_ms / cpu_system_ms (delta por intervalo)
 *   - byebut_system_loadavg_1m / freemem_bytes / totalmem_bytes
 *   - byebut_http_requests_total / byebut_http_requests_per_second
 *   - byebut_auth_attempts_total / byebut_auth_failure_rate_pct
 *
 * Fail-safe: si Redis no está disponible simplemente salta el tick —
 * nunca tira el server por métricas.
 */

import os from 'node:os';
import { getRedisClient, isRedisAvailable } from '../lib/redis.js';
import { getMetrics, getAuthMetrics } from '../middleware/metrics.js';
import { logger } from './logger.js';

const DEFAULT_INTERVAL_MS = 60_000;
const RETENTION_SECONDS = 30 * 24 * 3600; // mismo MAX_WINDOW_SECONDS de metrics.ts

interface ProducerState {
  timer: NodeJS.Timeout | null;
  lastCpuUsage: NodeJS.CpuUsage | null;
  lastRequestCount: number;
  lastTickAt: number;
}

const state: ProducerState = {
  timer: null,
  lastCpuUsage: null,
  lastRequestCount: 0,
  lastTickAt: 0,
};

function metricKey(source: string, metricName: string): string {
  return `ums:metric:${encodeURIComponent(source)}:${encodeURIComponent(metricName)}`;
}

async function emit(redis: NonNullable<ReturnType<typeof getRedisClient>>, source: string, metricName: string, value: number, labels: Record<string, string> = {}): Promise<void> {
  const now = Date.now();
  const sample = {
    source,
    metric_name: metricName,
    value,
    timestamp: now,
    labels,
  };
  const key = metricKey(source, metricName);
  await redis.zadd(key, now, JSON.stringify(sample));
  await redis.zremrangebyscore(key, '-inf', now - RETENTION_SECONDS * 1000);
  await redis.expire(key, RETENTION_SECONDS);
}

function totalHttpRequests(): number {
  let total = 0;
  for (const m of Object.values(getMetrics())) {
    total += m.count;
  }
  return total;
}

async function tick(): Promise<void> {
  const redis = getRedisClient();
  if (!redis || !isRedisAvailable()) return;

  const now = Date.now();
  const intervalSec = state.lastTickAt > 0 ? Math.max(1, (now - state.lastTickAt) / 1000) : DEFAULT_INTERVAL_MS / 1000;
  state.lastTickAt = now;

  const mem = process.memoryUsage();
  const cpu = process.cpuUsage();
  const cpuDelta =
    state.lastCpuUsage != null
      ? {
          user: (cpu.user - state.lastCpuUsage.user) / 1000, // µs → ms
          system: (cpu.system - state.lastCpuUsage.system) / 1000,
        }
      : { user: 0, system: 0 };
  state.lastCpuUsage = cpu;

  const requestTotal = totalHttpRequests();
  const requestsDelta = requestTotal - state.lastRequestCount;
  state.lastRequestCount = requestTotal;
  const auth = getAuthMetrics();

  const source = 'byebut-api';
  const host = os.hostname();

  const samples: Array<[string, number, Record<string, string>?]> = [
    ['byebut_nodejs_rss_bytes', mem.rss],
    ['byebut_nodejs_heap_used_bytes', mem.heapUsed],
    ['byebut_nodejs_heap_total_bytes', mem.heapTotal],
    ['byebut_nodejs_external_bytes', mem.external],
    ['byebut_nodejs_uptime_seconds', Math.floor(process.uptime())],
    ['byebut_process_cpu_user_ms', Math.round(cpuDelta.user)],
    ['byebut_process_cpu_system_ms', Math.round(cpuDelta.system)],
    ['byebut_system_loadavg_1m', Math.round((os.loadavg()[0] ?? 0) * 100) / 100],
    ['byebut_system_freemem_bytes', os.freemem()],
    ['byebut_system_totalmem_bytes', os.totalmem()],
    ['byebut_http_requests_total', requestTotal],
    ['byebut_http_requests_per_second', Math.round((requestsDelta / intervalSec) * 100) / 100],
    ['byebut_auth_attempts_total', auth.attempts],
    ['byebut_auth_failures_total', auth.failures],
    ['byebut_auth_failure_rate_pct', auth.authFailureRate ?? 0],
  ];

  for (const [name, value, labels] of samples) {
    try {
      await emit(redis, source, name, value, { ...labels, host });
    } catch (err) {
      logger.warn('[metricsProducer] emit failed', {
        metric: name,
        error: err instanceof Error ? err.message : String(err),
      });
      return; // Redis cayó a mitad de tick — no seguir martillando
    }
  }
}

/**
 * Arranca el producer. Idempotente: llamarlo dos veces no duplica timers.
 * Intervalo: UMS_PRODUCER_INTERVAL_MS (default 60000; 0 desactiva).
 */
export function startMetricsProducer(): void {
  if (state.timer) return;

  const interval = Number(process.env.UMS_PRODUCER_INTERVAL_MS ?? DEFAULT_INTERVAL_MS);
  if (!Number.isFinite(interval) || interval <= 0) {
    logger.info('[metricsProducer] disabled (UMS_PRODUCER_INTERVAL_MS<=0)');
    return;
  }

  state.timer = setInterval(() => {
    void tick().catch((err) =>
      logger.warn('[metricsProducer] tick error', {
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }, interval);
  state.timer.unref?.();

  // Primer tick inmediato (async, no bloquea el boot).
  void tick().catch(() => undefined);

  logger.info(`[metricsProducer] started — interval ${interval}ms → Redis UMS`);
}

export function stopMetricsProducer(): void {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

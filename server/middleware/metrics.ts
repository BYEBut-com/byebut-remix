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

export function metricsCollector(req: Request, res: Response, next: NextFunction) {
  const startTime = Date.now();
  const key = `${req.method}:${req.path}`;

  res.on('finish', () => {
    const duration = Date.now() - startTime;

    const metrics = requestMetrics.get(key) || { count: 0, durations: [] };
    metrics.count += 1;
    metrics.durations.push(duration);

    if (metrics.durations.length > MAX_DURATIONS_PER_ENDPOINT) {
      metrics.durations.shift();
    }

    requestMetrics.set(key, metrics);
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
  raceConditionMetrics.totalDetected = 0;
  raceConditionMetrics.byLockKey.clear();
  raceConditionMetrics.lastDetected.clear();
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

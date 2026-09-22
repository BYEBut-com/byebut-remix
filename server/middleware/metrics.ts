/**
 * ByeBut Backend - Metrics Collection Middleware
 *
 * Collects request metrics (count, duration) for monitoring.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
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

const requestMetrics = new Map<string, MetricsData>();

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
}

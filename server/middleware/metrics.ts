/**
 * ByeBut Backend - Metrics Collection Middleware
 *
 * Collects request metrics (count, duration) for monitoring.
 */

import { Request, Response, NextFunction } from 'express';

interface MetricsData {
  count: number;
  durations: number[];
}

const requestMetrics = new Map<string, MetricsData>();

const MAX_DURATIONS_PER_ENDPOINT = 100;

export function metricsCollector(req: Request, res: Response, next: NextFunction) {
  const startTime = Date.now();
  const key = `${req.method}:${req.path}`;
  
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    
    const metrics = requestMetrics.get(key) || { count: 0, durations: [] };
    metrics.count += 1;
    metrics.durations.push(duration);
    
    // Keep only last N durations to prevent memory bloat
    if (metrics.durations.length > MAX_DURATIONS_PER_ENDPOINT) {
      metrics.durations.shift();
    }
    
    requestMetrics.set(key, metrics);
  });
  
  next();
}

export function getMetrics() {
  const result: Record<string, { count: number; p50: number; p95: number; p99: number; avg: number }> = {};
  
  for (const [key, metrics] of requestMetrics.entries()) {
    const sortedDurations = [...metrics.durations].sort((a, b) => a - b);
    const sum = sortedDurations.reduce((acc, val) => acc + val, 0);
    const avg = sortedDurations.length > 0 ? sum / sortedDurations.length : 0;
    
    const p50Index = Math.floor(sortedDurations.length * 0.5);
    const p95Index = Math.floor(sortedDurations.length * 0.95);
    const p99Index = Math.floor(sortedDurations.length * 0.99);
    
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

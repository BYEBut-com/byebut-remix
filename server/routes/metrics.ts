/**
 * ByeBut Backend - Metrics Routes
 *
 * Endpoints para consultar y emitir métricas del sistema, incluyendo
 * métricas de requests, race conditions y Universal Measurement System (UMS).
 *
 * - GET /api/v1/metrics - Métricas de requests (count, p50, p95, p99, avg)
 * - GET /api/v1/metrics/race-conditions - Métricas de race conditions detectadas
 * - POST /api/v1/metrics/emit - Emisión de muestras de métricas UMS hacia Redis
 * - GET /api/v1/metrics/query - Consulta agregada de métricas UMS desde Redis
 * - DELETE /api/v1/metrics - Resetea todas las métricas (solo admin)
 */

import { randomUUID } from 'node:crypto';
import { Router, Request, Response } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { getMetrics, getRaceConditionMetrics, resetMetrics } from '../middleware/metrics.js';
import { getRedisClient, isRedisAvailable } from '../lib/redis.js';
import { logger } from '../services/logger.js';

const router = Router();

const MAX_STRING_LENGTH = 256;
const MAX_LABELS = 32;
const MAX_LABEL_KEY_LENGTH = 64;
const MAX_WINDOW_SECONDS = 86400 * 30;
const RETENTION_MS = MAX_WINDOW_SECONDS * 1000;

function normalizeName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= MAX_STRING_LENGTH ? normalized : null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeLabels(value: unknown): Record<string, string> | null {
  if (value === undefined) return {};
  if (!isPlainObject(value)) return null;

  const entries = Object.entries(value);
  if (entries.length > MAX_LABELS) return null;

  const labels: Record<string, string> = {};
  for (const [key, labelValue] of entries) {
    if (
      key.trim().length === 0 ||
      key.length > MAX_LABEL_KEY_LENGTH ||
      (typeof labelValue !== 'string' &&
        typeof labelValue !== 'number' &&
        typeof labelValue !== 'boolean') ||
      (typeof labelValue === 'number' && !Number.isFinite(labelValue))
    ) {
      return null;
    }

    const normalizedValue = String(labelValue);
    if (normalizedValue.length > MAX_STRING_LENGTH) return null;
    labels[key] = normalizedValue;
  }

  return labels;
}

function metricKey(source: string, metricName: string): string {
  return `ums:metric:${encodeURIComponent(source)}:${encodeURIComponent(metricName)}`;
}

function readSampleValue(
  serializedSample: string,
  source: string,
  metricName: string,
  minTimestamp: number,
  maxTimestamp: number
): number {
  const sample: unknown = JSON.parse(serializedSample);
  if (
    !isPlainObject(sample) ||
    sample.source !== source ||
    sample.metric_name !== metricName ||
    typeof sample.timestamp !== 'number' ||
    !Number.isFinite(sample.timestamp) ||
    sample.timestamp < minTimestamp ||
    sample.timestamp > maxTimestamp ||
    typeof sample.value !== 'number' ||
    !Number.isFinite(sample.value)
  ) {
    throw new Error('Stored metric sample has an invalid shape');
  }

  return sample.value;
}

/**
 * GET /api/v1/metrics
 *
 * Obtiene métricas de requests por endpoint.
 */
router.get('/', requireAuth, (req: Request, res: Response) => {
  const metrics = getMetrics();
  res.json(metrics);
});

/**
 * GET /api/v1/metrics/race-conditions
 *
 * Obtiene métricas de race conditions detectadas.
 */
router.get('/race-conditions', requireAuth, (req: Request, res: Response) => {
  const raceMetrics = getRaceConditionMetrics();
  res.json(raceMetrics);
});

/**
 * POST /api/v1/metrics/emit
 *
 * Emite una muestra de métrica UMS y la persiste en Redis.
 * Requiere rol de administrador.
 */
router.post('/emit', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const body: unknown = req.body;
  if (!isPlainObject(body)) {
    return res.status(400).json({ error: 'El cuerpo de la métrica debe ser un objeto' });
  }

  const source = normalizeName(body.source);
  const metricName = normalizeName(body.metric_name);
  if (!source || !metricName) {
    return res.status(400).json({ error: 'Parámetros source y metric_name inválidos o faltantes' });
  }

  if (typeof body.value !== 'number' || !Number.isFinite(body.value)) {
    return res.status(400).json({ error: 'El valor de la métrica debe ser un número finito' });
  }

  const now = Date.now();
  if (
    typeof body.timestamp !== 'number' ||
    !Number.isFinite(body.timestamp) ||
    body.timestamp <= now - RETENTION_MS ||
    body.timestamp > now
  ) {
    return res.status(400).json({ error: 'timestamp debe estar dentro de los últimos 30 días' });
  }

  const labels = normalizeLabels(body.labels);
  if (!labels) {
    return res.status(400).json({ error: 'labels debe ser un objeto plano acotado' });
  }

  const redis = getRedisClient();
  if (!redis || !isRedisAvailable()) {
    return res.status(503).json({ error: 'Redis no está configurado o disponible' });
  }

  const sample = {
    source,
    metric_name: metricName,
    value: body.value,
    timestamp: body.timestamp,
    labels,
  };
  const key = metricKey(source, metricName);

  try {
    await redis.zadd(key, sample.timestamp, JSON.stringify({ ...sample, member_id: randomUUID() }));
    await redis.zremrangebyscore(key, '-inf', now - RETENTION_MS);
    await redis.expire(key, MAX_WINDOW_SECONDS);

    return res.status(201).json({ message: 'Métrica emitida correctamente', sample });
  } catch (error) {
    logger.error('UMS_METRIC_EMIT_FAILED', error, { source, metric_name: metricName });
    return res.status(500).json({ error: 'Error interno al emitir la métrica' });
  }
});

/**
 * GET /api/v1/metrics/query
 *
 * Consulta y agrega métricas UMS desde Redis según ventana y agregación.
 * Requiere rol de administrador.
 */
router.get('/query', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const source = normalizeName(req.query.source);
  const metricName = normalizeName(req.query.metric_name);
  if (!source || !metricName) {
    return res.status(400).json({ error: 'Parámetros metric_name y source son obligatorios' });
  }

  const aggregationParam = req.query.aggregation;
  const aggregation =
    aggregationParam === undefined
      ? 'count'
      : typeof aggregationParam === 'string'
        ? aggregationParam
        : '';
  const validAggregations = ['count', 'sum', 'avg', 'min', 'max', 'p95'] as const;
  if (!validAggregations.includes(aggregation as (typeof validAggregations)[number])) {
    return res
      .status(400)
      .json({ error: `Agregación inválida. Permitidas: ${validAggregations.join(', ')}` });
  }

  let windowSeconds = 3600;
  if (req.query.window_seconds !== undefined) {
    const windowParam = req.query.window_seconds;
    if (typeof windowParam !== 'string' || !/^\d+$/.test(windowParam)) {
      return res.status(400).json({ error: 'window_seconds debe ser un entero positivo' });
    }
    windowSeconds = Number(windowParam);
    if (
      !Number.isSafeInteger(windowSeconds) ||
      windowSeconds <= 0 ||
      windowSeconds > MAX_WINDOW_SECONDS
    ) {
      return res.status(400).json({ error: 'window_seconds debe estar entre 1 y 30 días' });
    }
  }

  const redis = getRedisClient();
  if (!redis || !isRedisAvailable()) {
    return res.status(503).json({ error: 'Redis no está configurado o disponible' });
  }

  const now = Date.now();
  const minTimestamp = now - windowSeconds * 1000;
  const key = metricKey(source, metricName);

  try {
    const rawSamples = await redis.zrangebyscore(key, minTimestamp, now);
    const values: number[] = [];
    for (const [index, rawSample] of rawSamples.entries()) {
      try {
        values.push(readSampleValue(rawSample, source, metricName, minTimestamp, now));
      } catch (error) {
        logger.error('UMS_METRIC_SAMPLE_CORRUPT', error, {
          source,
          metric_name: metricName,
          sample_index: index,
        });
        return res.status(500).json({ error: 'Se encontró una muestra de métrica inválida' });
      }
    }

    const count = values.length;
    let resultValue: number | null = null;

    if (count > 0) {
      switch (aggregation) {
        case 'count':
          resultValue = count;
          break;
        case 'sum':
          resultValue = values.reduce((acc, v) => acc + v, 0);
          break;
        case 'avg':
          resultValue = values.reduce((acc, v) => acc + v, 0) / count;
          break;
        case 'min':
          resultValue = Math.min(...values);
          break;
        case 'max':
          resultValue = Math.max(...values);
          break;
        case 'p95': {
          const sorted = [...values].sort((a, b) => a - b);
          const index = Math.ceil(0.95 * sorted.length) - 1;
          const percentileValue = sorted[Math.max(0, index)];
          if (percentileValue === undefined) {
            logger.error('UMS_METRIC_P95_SAMPLE_MISSING', undefined, {
              source,
              metric_name: metricName,
            });
            return res.status(500).json({ error: 'No se pudo calcular la agregación p95' });
          }
          resultValue = percentileValue;
          break;
        }
      }
    }

    if (resultValue !== null && !Number.isFinite(resultValue)) {
      logger.error('UMS_METRIC_AGGREGATION_NON_FINITE', undefined, {
        source,
        metric_name: metricName,
        aggregation,
      });
      return res.status(500).json({ error: 'No se pudo calcular la agregación de métricas' });
    }

    return res.json({
      source,
      metric_name: metricName,
      window_seconds: windowSeconds,
      aggregation,
      value: resultValue,
      sample_count: count,
    });
  } catch (error) {
    logger.error('UMS_METRIC_QUERY_FAILED', error, { source, metric_name: metricName });
    return res.status(500).json({ error: 'Error interno al consultar las métricas' });
  }
});

/**
 * DELETE /api/v1/metrics
 *
 * Resetea todas las métricas (solo admin).
 */
router.delete('/', requireAuth, requireAdmin, (req: Request, res: Response) => {
  resetMetrics();
  res.json({ message: 'Metrics reset successfully' });
});

export default router;

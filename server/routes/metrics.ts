/**
 * ByeBut Backend - Metrics Routes
 *
 * Endpoints para consultar métricas del sistema.
 *
 * - GET /api/v1/metrics - Métricas de requests (count, p50, p95, p99, avg)
 * - GET /api/v1/metrics/race-conditions - Métricas de race conditions detectadas
 */

import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/auth.js';
import { getMetrics, getRaceConditionMetrics, resetMetrics } from '../middleware/metrics.js';

const router = Router();

/**
 * GET /api/v1/metrics
 *
 * Obtiene métricas de requests por endpoint.
 *
 * Response:
 * {
 *   "POST:/api/v1/devices/register": {
 *     "count": 100,
 *     "p50": 50,
 *     "p95": 200,
 *     "p99": 500,
 *     "avg": 75
 *   },
 *   ...
 * }
 */
router.get('/', requireAuth, (req: Request, res: Response) => {
  const metrics = getMetrics();
  res.json(metrics);
});

/**
 * GET /api/v1/metrics/race-conditions
 *
 * Obtiene métricas de race conditions detectadas.
 *
 * Response:
 * {
 *   "totalDetected": 42,
 *   "byLockKey": {
 *     "device:heartbeat:laptop-123": 15,
 *     "device:registration:tv-456": 27
 *   },
 *   "lastDetected": {
 *     "device:heartbeat:laptop-123": 1728972345678,
 *     "device:registration:tv-456": 1728972341234
 *   }
 * }
 */
router.get('/race-conditions', requireAuth, (req: Request, res: Response) => {
  const raceMetrics = getRaceConditionMetrics();
  res.json(raceMetrics);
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

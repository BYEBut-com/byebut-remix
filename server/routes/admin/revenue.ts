/**
 * ByeBut Backend - Admin Revenue Routes
 *
 * Endpoints de administración de métricas de ingresos:
 *  - GET /api/v1/admin/revenue/metrics → MRR, ARR, churn rate, ARPU por segmento
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §4.5
 */

import express, { Request, Response } from 'express';
import { extractJWT, authenticateUser, requireAdmin } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errorHandler.js';
import logger from '../../services/logger.js';
import { generateRevenueMetricsReport } from '../../services/revenueService.js';
import type { AuthenticatedRequest } from '../../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Requiere autenticación y rol admin
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: GET /api/v1/admin/revenue/metrics
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Las métricas se marcan como no disponibles hasta contar con datos verificables.
 *
 * Errores:
 * - 401: Sin JWT válido
 */
router.get(
  '/revenue/metrics',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const report = await generateRevenueMetricsReport();

    logger.info('[AdminRevenueRouter] Revenue metrics status retrieved', {
      userId: req.user?.id,
      dataStatus: report.data_status,
      reasonCode: report.reason_code,
    });

    res.status(200).json(report);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

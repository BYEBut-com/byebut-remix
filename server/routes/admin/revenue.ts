/**
 * ByeBut Backend - Admin Revenue Routes
 * 
 * Endpoints de administración de métricas de ingresos:
 *  - GET /api/v1/admin/revenue/metrics → MRR, ARR, churn rate, ARPU por segmento
 * 
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §4.5
 */

import express, { Request, Response } from 'express';
import { extractJWT, authenticateUser } from '../../middleware/auth.js';
import { asyncHandler, UnauthorizedError } from '../../middleware/errorHandler.js';
import logger from '../../services/logger.js';
import { generateMRRReport } from '../../services/revenueService.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Requiere autenticación (JWT de usuario)
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: GET /api/v1/admin/revenue/metrics
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retorna métricas de ingresos: MRR, ARR, churn rate, ARPU por segmento.
 * Requiere autenticación de usuario (en producción, debería requerir rol admin).
 * 
 * Respuesta (200):
 * {
 *   "mrr_usd": 15000.00,
 *   "arr_usd": 180000.00,
 *   "churn_rate": 0.05,
 *   "arpu_by_segment": {
 *     "family": 9.99,
 *     "enterprise": 250.00,
 *     "school": 150.00
 *   },
 *   "calculated_at": "2026-09-04T12:00:00Z"
 * }
 * 
 * Errores:
 * - 401: Sin JWT válido
 */
router.get(
  '/revenue/metrics',
  asyncHandler(async (req: any, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // TODO: Verificar que el usuario tiene rol admin
    // Por ahora, cualquier usuario autenticado puede acceder

    // Generar reporte MRR
    const mrrReport = await generateMRRReport();

    // Calcular churn rate (simplificado - en producción usar lógica real)
    const churnRate = 0.05; // 5% churn rate

    // Calcular ARPU por segmento (simplificado)
    const arpuBySegment = {
      family: 9.99,
      enterprise: 250.00,
      school: 150.00,
    };

    const response = {
      mrr_usd: mrrReport.mrr_usd,
      arr_usd: mrrReport.arr_usd,
      churn_rate: churnRate,
      arpu_by_segment: arpuBySegment,
      calculated_at: mrrReport.calculated_at,
    };

    logger.info('[AdminRevenueRouter] Revenue metrics retrieved', {
      userId,
      mrr: mrrReport.mrr_usd,
      arr: mrrReport.arr_usd,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

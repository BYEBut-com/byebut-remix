/**
 * Performance Billing Routes
 * ───────────────────────────
 * API endpoints for performance-based billing (Casino, Government, Retail)
 *
 * Endpoints:
 *  - POST /api/v1/performance-billing/contracts - Create contract
 *  - GET /api/v1/performance-billing/contracts/:id - Get contract
 *  - POST /api/v1/performance-billing/contracts/:id/activate - Activate contract
 *  - POST /api/v1/performance-billing/measurements - Track measurement
 *  - POST /api/v1/performance-billing/calculate-bill - Calculate bill
 */

import express, { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import {
  asyncHandler,
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import performanceBillingService from '../services/performanceBillingService.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Auth requerido
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: POST /api/v1/performance-billing/contracts
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/contracts',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const contract = await performanceBillingService.createPerformanceContract({
      ...req.body,
      customer_id: userId,
    });

    res.status(201).json(contract);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: GET /api/v1/performance-billing/contracts/:id
// ═══════════════════════════════════════════════════════════════════════════════

router.get(
  '/contracts/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      return res.status(400).json({ error: 'Missing contract id' });
    }
    const contract = await performanceBillingService.getPerformanceContract(id);
    res.status(200).json(contract);

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 3: POST /api/v1/performance-billing/contracts/:id/activate
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/contracts/:id/activate',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      return res.status(400).json({ error: 'Missing contract id' });
    }
    await performanceBillingService.activatePerformanceContract(id);
    res.status(200).json({ status: 'activated', contract_id: id });

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 4: POST /api/v1/performance-billing/measurements
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/measurements',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const measurement = await performanceBillingService.trackPerformanceMeasurement(req.body);
    res.status(201).json(measurement);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 5: POST /api/v1/performance-billing/calculate-bill
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/calculate-bill',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const billResult = await performanceBillingService.calculatePerformanceBill(req.body);
    res.status(200).json(billResult);
  })
);

export default router;

/**
 * Data Analytics Routes
 * ───────────────────────
 * API endpoints for DaaS (Data as a Service) monetization
 *
 * Endpoints:
 *  - POST /api/v1/data-analytics/subscriptions - Create subscription
 *  - GET /api/v1/data-analytics/subscriptions/:id - Get subscription
 *  - POST /api/v1/data-analytics/subscriptions/:id/activate - Activate subscription
 *  - POST /api/v1/data-analytics/track-usage - Track API usage
 *  - POST /api/v1/data-analytics/calculate-bill - Calculate bill
 *  - GET /api/v1/data-analytics/benchmark/:customerId - Generate benchmark report
 */

import express, { Request, Response } from 'express';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import {
  asyncHandler,
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import dataAnalyticsService from '../services/dataAnalyticsService.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Auth requerido
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: POST /api/v1/data-analytics/subscriptions
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/subscriptions',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const subscription = await dataAnalyticsService.createDataAnalyticsSubscription({
      ...req.body,
      customer_id: userId,
    });

    res.status(201).json(subscription);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: GET /api/v1/data-analytics/subscriptions/:id
// ═════════════════════════════════════════════════════════════════════════════════

router.get(
  '/subscriptions/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const subscription = await dataAnalyticsService.getDataAnalyticsSubscription(id);
    res.status(200).json(subscription);

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 3: POST /api/v1/data-analytics/subscriptions/:id/activate
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/subscriptions/:id/activate',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    await dataAnalyticsService.activateDataAnalyticsSubscription(id);
    res.status(200).json({ status: 'activated', subscription_id: id });

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 4: POST /api/v1/data-analytics/track-usage
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/track-usage',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await dataAnalyticsService.trackAPIUsage(req.body);
    res.status(201).json({ status: 'tracked' });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 5: POST /api/v1/data-analytics/calculate-bill
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/calculate-bill',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const billResult = await dataAnalyticsService.calculateAnalyticsBill(req.body);
    res.status(200).json(billResult);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 6: GET /api/v1/data-analytics/benchmark/:customerId
// ═══════════════════════════════════════════════════════════════════════════════

router.get(
  '/benchmark/:customerId',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const customerId = Array.isArray(req.params.customerId)
      ? req.params.customerId[0]
      : req.params.customerId;
    if (!customerId) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const { segment } = req.query;

    const report = await dataAnalyticsService.generateBenchmarkReport(
      customerId,
      (segment as string) || 'families'
    );
    res.status(200).json(report);

    return;
  })
);

export default router;

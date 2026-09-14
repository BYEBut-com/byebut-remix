/**
 * ByeBut Backend - Rewards Routes
 *
 * CRUD for reward requests (kids spending coins) with proper validation and error handling.
 * All routes require authentication.
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, BadRequestError } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import * as simulatorService from '../services/simulatorService.js';

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/simulator/rewards
 * List all reward requests for the current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const rewards = await simulatorService.getRewardRequests(req.user!.id);
    res.json({ rewards });
  })
);

/**
 * POST /api/simulator/rewards
 * Create a new reward request (spend coins)
 */
router.post(
  '/',
  validateBody([
    rules.string('title', true, 1, 100),
    rules.positiveNumber('cost'),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { title, cost } = req.body;
    const reward = await simulatorService.createRewardRequest(req.user!.id, title.trim(), cost);
    res.status(201).json({ reward });
  })
);

/**
 * POST /api/simulator/rewards/:id/approve
 * Approve a reward request (parent action)
 */
router.post(
  '/:id/approve',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const reward = await simulatorService.approveReward(req.user!.id, id);
    res.json({ reward });
  })
);

export default router;

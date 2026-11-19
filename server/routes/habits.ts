/**
 * ByeBut Backend - Habits Routes
 *
 * CRUD for kid habits tracking with proper validation and error handling.
 * All routes require authentication.
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateParams, rules } from '../middleware/validation.js';
import * as simulatorService from '../services/simulatorService.js';

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/simulator/habits
 * List all habits for the current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const habits = await simulatorService.getHabits(req.user!.id);
    return res.json({ habits });
  })
);

/**
 * POST /api/simulator/habits/:id/claim
 * Claim a habit (mark as done today)
 */
router.post(
  '/:id/claim',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const habit = await simulatorService.claimHabit(req.user!.id, id);
    res.json({ habit });

    return;
  })
);

/**
 * POST /api/simulator/habits/reset
 * Reset all habits for a new day
 */
router.post(
  '/reset',
  asyncHandler(async (req: Request, res: Response) => {
    await simulatorService.resetHabits(req.user!.id);
    res.json({ message: 'Habits reset successfully' });
  })
);

export default router;

/**
 * ByeBut Backend - Challenges Routes
 *
 * CRUD for family challenges/pacts with proper validation and error handling.
 * All routes require authentication.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import * as simulatorService from '../services/simulatorService.js';

// Constants
const CHALLENGE_CATEGORIES = ['almuerzos', 'pantallas', 'sueno', 'movimiento', 'lectura'] as const;
const TITLE_MIN_LENGTH = 2;
const TITLE_MAX_LENGTH = 100;
const DESCRIPTION_MAX_LENGTH = 500;
const XP_REWARD_MIN = 0;
const XP_REWARD_MAX = 1000;
const DURATION_DAYS_MIN = 1;
const DURATION_DAYS_MAX = 365;

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/simulator/challenges
 * List all challenges for the current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const challenges = await simulatorService.getChallenges(req.user!.id);
    res.json({ challenges });
  })
);

/**
 * POST /api/simulator/challenges
 * Create a new challenge
 */
router.post(
  '/',
  validateBody([
    rules.string('title', true, TITLE_MIN_LENGTH, TITLE_MAX_LENGTH),
    rules.string('description', false, 0, DESCRIPTION_MAX_LENGTH),
    rules.number('xp_reward', false, XP_REWARD_MIN, XP_REWARD_MAX),
    rules.number('duration_days', false, DURATION_DAYS_MIN, DURATION_DAYS_MAX),
    rules.enum('category', CHALLENGE_CATEGORIES, false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { title, description, xp_reward, duration_days, category } = req.body;
    const challenge = await simulatorService.createChallenge(req.user!.id, {
      title: title.trim(),
      description,
      xp_reward,
      duration_days,
      category,
    });
    res.status(201).json({ challenge });
  })
);

/**
 * PUT /api/simulator/challenges/:id
 * Update a challenge
 */
router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.string('title', false, 2, 100),
    rules.string('description', false, 0, 500),
    rules.number('xp_reward', false, 0, 1000),
    rules.number('duration_days', false, 1, 365),
    rules.enum('category', ['almuerzos', 'pantallas', 'sueno', 'movimiento', 'lectura'], false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const updates = req.body;
    const challenge = await simulatorService.updateChallenge(req.user!.id, id, updates);
    res.json({ challenge });

    return;
  })
);

/**
 * DELETE /api/simulator/challenges/:id
 * Delete a challenge
 */
router.delete(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    await simulatorService.deleteChallenge(req.user!.id, id);
    res.json({ message: 'Challenge deleted successfully' });

    return;
  })
);

export default router;

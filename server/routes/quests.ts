/**
 * ByeBut Backend - Weekend Quests Routes
 *
 * CRUD for co-created weekend family adventures with proper validation and error handling.
 * All routes require authentication.
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import * as simulatorService from '../services/simulatorService.js';

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/simulator/quests
 * List all weekend quests for the current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const quests = await simulatorService.getQuests(req.user!.id);
    res.json({ quests });
  })
);

/**
 * PUT /api/simulator/quests/:id
 * Update a quest (status, tasks)
 */
router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  validateBody([rules.enum('status', ['inactive', 'active', 'completed'], false)]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const updates = req.body;
    const quest = await simulatorService.updateQuest(req.user!.id, id, updates);
    res.json({ quest });

    return;
  })
);

/**
 * POST /api/simulator/quests/:id/complete
 * Mark a quest as completed and claim rewards
 */
router.post(
  '/:id/complete',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.number('xp_reward', false, 0, 1000),
    rules.number('coins_reward', false, 0, 500),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const { xp_reward, coins_reward } = req.body;
    const quest = await simulatorService.completeQuest(
      req.user!.id,
      id,
      xp_reward || 300,
      coins_reward || 60
    );
    res.json({ quest });

    return;
  })
);

export default router;

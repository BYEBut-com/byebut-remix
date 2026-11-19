/**
 * ByeBut Backend - Medals of Honor Routes
 *
 * CRUD for achievement medals and family milestones with proper validation and error handling.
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
 * GET /api/simulator/medals
 * List all medals for the current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const medals = await simulatorService.getMedals(req.user!.id);
    res.json({ medals });
  })
);

/**
 * POST /api/simulator/medals/:id/progress
 * Increment progress for a medal
 */
router.post(
  '/:id/progress',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const medal = await simulatorService.progressMedal(req.user!.id, id);
    res.json({ medal });

    return;
  })
);

/**
 * POST /api/simulator/medals/:id/claim
 * Claim rewards from an unlocked medal
 */
router.post(
  '/:id/claim',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const medal = await simulatorService.claimMedal(req.user!.id, id);
    res.json({ medal });

    return;
  })
);

export default router;

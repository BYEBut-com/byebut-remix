/**
 * ByeBut Backend - Family Messages Routes
 *
 * CRUD for encouragement notes from parents to kids with proper validation and error handling.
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
 * GET /api/simulator/messages
 * List all family messages for the current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const messages = await simulatorService.getMessages(req.user!.id);
    res.json({ messages });
  })
);

/**
 * POST /api/simulator/messages
 * Create a new encouragement message
 */
router.post(
  '/',
  validateBody([
    rules.enum('sender_role', ['padre', 'hijo'], false),
    rules.string('title', true, 1, 100),
    rules.string('text', true, 1, 500),
    rules.string('badge', false, 0, 50),
    rules.number('coin_bonus', false, 0, 100),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { sender_role, title, text, badge, coin_bonus } = req.body;
    const message = await simulatorService.createMessage(req.user!.id, {
      sender_role: sender_role || 'padre',
      title: title.trim(),
      text: text.trim(),
      badge,
      coin_bonus,
    });
    res.status(201).json({ message });
  })
);

/**
 * POST /api/simulator/messages/:id/claim
 * Claim coins from a message
 */
router.post(
  '/:id/claim',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const message = await simulatorService.claimMessageCoins(req.user!.id, id);
    res.json({ message });

    return;
  })
);

/**
 * POST /api/simulator/messages/:id/reply
 * Reply to a message
 */
router.post(
  '/:id/reply',
  validateParams([rules.uuid('id')]),
  validateBody([rules.string('reply', true, 1, 500)]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const { reply } = req.body;
    const message = await simulatorService.replyToMessage(req.user!.id, id, reply.trim());
    res.json({ message });

    return;
  })
);

export default router;

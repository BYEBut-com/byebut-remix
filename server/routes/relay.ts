/**
 * ByeBut Backend - Relay Routes
 *
 * Blind relay session management with proper authentication and validation.
 * Uses service layer for business logic and repository for data access.
 *
 * Endpoints:
 *   POST /api/relay/session       - Create a new relay session
 *   GET  /api/relay/session/:id/stats - Get session statistics
 *   POST /api/relay/session/:id/close - Close a relay session
 *   GET  /api/relay/sessions       - List active sessions for user
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, schemas } from '../middleware/validation.js';
import { relayService } from '../services/relayService.js';

const router = express.Router();

// All relay routes require authentication
router.use(requireAuth);

/**
 * POST /api/relay/session
 * Create a new relay session between devices
 */
router.post(
  '/session',
  validateBody(schemas.createRelaySession),
  asyncHandler(async (req: Request, res: Response) => {
    const { device_ids, expires_at } = req.body;
    const userId = req.user!.id;

    const session = await relayService.createSession(userId, {
      device_ids,
      expires_at: expires_at ? new Date(expires_at) : undefined,
    });

    res.status(201).json(session);
  })
);

/**
 * GET /api/relay/session/:id/stats
 * Get statistics for a relay session
 */
router.get(
  '/session/:id/stats',
  validateParams(schemas.relaySessionParams),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const userId = req.user!.id;

    const stats = await relayService.getSessionStats(userId, id);

    return res.json(stats);
  })
);

/**
 * POST /api/relay/session/:id/close
 * Close a relay session
 */
router.post(
  '/session/:id/close',
  validateParams(schemas.relaySessionParams),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const userId = req.user!.id;

    const result = await relayService.closeSession(userId, id);

    return res.json(result);
  })
);

/**
 * GET /api/relay/sessions
 * List all active relay sessions for the current user
 */
router.get(
  '/sessions',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const sessions = await relayService.listActiveSessions(userId);

    res.json({ sessions });
  })
);

export default router;

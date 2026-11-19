/**
 * ByeBut Backend - Family State Routes
 *
 * Manages family state, members, and simulator initialization.
 * All routes require authentication.
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as simulatorService from '../services/simulatorService.js';

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/simulator/state
 * Get the current family state (XP, coins, settings)
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const state = await simulatorService.getFamilyState(req.user!.id);
    res.json({ state });
  } catch (error) {
    console.error('[State] Get error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get family state' });
  }
});

/**
 * PUT /api/simulator/state
 * Update family state (settings, avatar, curfew)
 */
router.put('/', async (req: Request, res: Response) => {
  try {
    const updates = req.body || {};
    const state = await simulatorService.updateFamilyState(req.user!.id, updates);
    res.json({ state });
  } catch (error) {
    console.error('[State] Update error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update family state' });
  }
});

/**
 * POST /api/simulator/state/initialize
 * Initialize simulator data for the user (creates default challenges, habits, medals, members)
 */
router.post('/initialize', async (req: Request, res: Response) => {
  try {
    await simulatorService.initializeSimulatorData(req.user!.id);
    const state = await simulatorService.getFamilyState(req.user!.id);
    res.json({ message: 'Simulator initialized successfully', state });
  } catch (error) {
    console.error('[State] Initialize error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to initialize simulator' });
  }
});

/**
 * GET /api/simulator/members
 * List all family members
 */
router.get('/members', async (req: Request, res: Response) => {
  try {
    const members = await simulatorService.getFamilyMembers(req.user!.id);
    res.json({ members });
  } catch (error) {
    console.error('[Members] List error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list family members' });
  }
});

/**
 * PUT /api/simulator/members/:id
 * Update a family member
 */
router.put('/members/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as Record<string, string>;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const updates = req.body || {};
    const member = await simulatorService.updateFamilyMember(req.user!.id, id, updates);
    res.json({ member });
  } catch (error) {
    console.error('[Members] Update error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update family member' });
  }

  return;
});

/**
 * GET /api/simulator/transactions
 * List XP and Coins transaction history
 */
router.get('/transactions', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const transactions = await simulatorService.getTransactions(req.user!.id, limit);
    res.json({ transactions });
  } catch (error) {
    console.error('[Transactions] List error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list transactions' });
  }
});

export default router;

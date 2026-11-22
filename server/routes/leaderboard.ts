/**
 * ByeBut Backend - Leaderboard Routes
 *
 * Public leaderboards showing top families by XP and coins with proper validation and error handling.
 * No authentication required for viewing (read-only).
 */

import express, { Request, Response } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateQuery, rules } from '../middleware/validation.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

/**
 * GET /api/leaderboard
 * Get top families by family XP
 */
router.get(
  '/',
  validateQuery([rules.number('limit', false, 1, 100), rules.number('offset', false, 0, 10000)]),
  asyncHandler(async (req: Request, res: Response) => {
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = parseInt(req.query.offset as string) || 0;

    const { data, error } = await supabaseAdmin
      .from('family_state')
      .select(
        `
        user_id,
        family_xp,
        kid_coins,
        updated_at,
        profiles!inner (
          email,
          created_at
        )
      `
      )
      .order('family_xp', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    // Anonymize emails for privacy
    const leaderboard = (data || []).map((entry: any) => ({
      rank: offset + (data || []).indexOf(entry) + 1,
      family_xp: entry.family_xp,
      kid_coins: entry.kid_coins,
      updated_at: entry.updated_at,
      // Show only first part of email for privacy
      family_identifier: entry.users.email.split('@')[0].substring(0, 8) + '***',
    }));

    res.json({ leaderboard, total: data?.length || 0 });
  })
);

/**
 * GET /api/leaderboard/coins
 * Get top families by kid coins
 */
router.get(
  '/coins',
  validateQuery([rules.number('limit', false, 1, 100), rules.number('offset', false, 0, 10000)]),
  asyncHandler(async (req: Request, res: Response) => {
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = parseInt(req.query.offset as string) || 0;

    const { data, error } = await supabaseAdmin
      .from('family_state')
      .select(
        `
        user_id,
        family_xp,
        kid_coins,
        updated_at,
        profiles!inner (
          email,
          created_at
        )
      `
      )
      .order('kid_coins', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    // Anonymize emails for privacy
    const leaderboard = (data || []).map((entry: any) => ({
      rank: offset + (data || []).indexOf(entry) + 1,
      family_xp: entry.family_xp,
      kid_coins: entry.kid_coins,
      updated_at: entry.updated_at,
      family_identifier: entry.users.email.split('@')[0].substring(0, 8) + '***',
    }));

    res.json({ leaderboard, total: data?.length || 0 });
  })
);

export default router;

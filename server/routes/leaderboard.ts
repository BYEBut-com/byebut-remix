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

const LEADERBOARD_SELECT = `
  user_id,
  family_xp,
  kid_coins,
  updated_at,
  profiles!inner (
    email,
    created_at
  )
`;

// El embed `profiles!inner` vuelve como objeto (many-to-one); por las dudas
// se tolera array. `users` no existe en el payload — era el bug del 500.
function profileEmail(entry: any): string | null {
  const prof = Array.isArray(entry?.profiles) ? entry.profiles[0] : entry?.profiles;
  return typeof prof?.email === 'string' ? prof.email : null;
}

function anonymize(email: string | null, userId: string | null): string {
  if (email) return (email.split('@')[0] ?? '').substring(0, 8) + '***';
  return userId ? `user-${userId.slice(0, 8)}***` : 'anon***';
}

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

    const { data, error, count } = await supabaseAdmin
      .from('family_state')
      .select(LEADERBOARD_SELECT, { count: 'exact' })
      .order('family_xp', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const rows = data || [];
    const leaderboard = rows.map((entry: any, idx: number) => ({
      rank: offset + idx + 1,
      family_xp: entry.family_xp,
      kid_coins: entry.kid_coins,
      updated_at: entry.updated_at,
      // Show only first part of email for privacy
      family_identifier: anonymize(profileEmail(entry), entry.user_id ?? null),
    }));

    res.json({ leaderboard, total: count ?? rows.length });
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

    const { data, error, count } = await supabaseAdmin
      .from('family_state')
      .select(LEADERBOARD_SELECT, { count: 'exact' })
      .order('kid_coins', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const rows = data || [];
    const leaderboard = rows.map((entry: any, idx: number) => ({
      rank: offset + idx + 1,
      family_xp: entry.family_xp,
      kid_coins: entry.kid_coins,
      updated_at: entry.updated_at,
      family_identifier: anonymize(profileEmail(entry), entry.user_id ?? null),
    }));

    res.json({ leaderboard, total: count ?? rows.length });
  })
);

export default router;

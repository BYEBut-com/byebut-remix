/**
 * Inactive Rewards Routes
 *
 * Endpoints for inactive rewards tracking and statistics.
 * Displays how screen time savings generate discount credits for the next bill.
 *
 * Task: Semana 2 - Integrar motor de Inactive Rewards al panel de usuario
 * Spec: La familia ve en vivo cómo ahorrar tiempo de pantalla genera créditos de descuento
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../../services/logger';
import { supabaseAdmin } from '../../lib/supabase-server';
import { AuthenticatedRequest } from '../../middleware/auth';

const router = Router();

// ============================================
// TYPES & CONSTANTS
// ============================================

interface InactiveRewardsResult {
  user_id: string;
  period_type: 'daily' | 'weekly' | 'monthly';
  total_bye_earned: number;
  total_inactive_seconds: number;
  total_inactive_hours: number;
  estimated_discount_usd: number;
  transaction_count: number;
  recent_transactions: Array<{
    id: string;
    amount_bye: number;
    created_at: string;
    reference_id?: string;
  }>;
}

// Reward formula from device-agent/inactive_rewards.py:
// 30 seconds inactivity = 0.00001 $BYE
const SECONDS_PER_REWARD_UNIT = 30;
const BYE_PER_REWARD_UNIT = 0.00001;

// ============================================
// VALIDATION SCHEMAS
// ============================================

const InactiveRewardsQuerySchema = z.object({
  period: z.enum(['daily', 'weekly', 'monthly']).default('daily'),
});

type InactiveRewardsQuery = z.infer<typeof InactiveRewardsQuerySchema>;

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Calculate inactive seconds from $BYE amount
 * Formula: inactive_seconds = (amount_bye / BYE_PER_REWARD_UNIT) * SECONDS_PER_REWARD_UNIT
 */
function calculateInactiveSeconds(amountBye: number): number {
  return (amountBye / BYE_PER_REWARD_UNIT) * SECONDS_PER_REWARD_UNIT;
}

/**
 * Get date range based on period
 */
function getDateRange(period: 'daily' | 'weekly' | 'monthly'): { start: Date; end: Date } {
  const end = new Date();
  const start = new Date(end);

  switch (period) {
    case 'daily':
      start.setHours(0, 0, 0, 0); // Start of today
      break;
    case 'weekly':
      start.setDate(start.getDate() - 7); // 7 days ago
      break;
    case 'monthly':
      start.setMonth(start.getMonth() - 1); // 1 month ago
      break;
  }

  return { start, end };
}

/**
 * Get estimated USD discount from $BYE amount
 * Uses the bye_token_pricing table for conversion
 */
async function getEstimatedDiscountUsd(amountBye: number): Promise<number> {
  try {
    const { data: pricing } = await supabaseAdmin
      .from('bye_token_pricing')
      .select('price_usd')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (pricing && pricing.price_usd) {
      return amountBye * pricing.price_usd;
    }

    // Fallback: assume $0.10 per $BYE if no pricing data
    return amountBye * 0.1;
  } catch (error) {
    logger.error('Failed to get pricing for discount calculation:', error);
    // Fallback: assume $0.10 per $BYE
    return amountBye * 0.1;
  }
}

// ============================================
// GET INACTIVE REWARDS ENDPOINT
// ============================================

/**
 * GET /api/dashboard/inactive-rewards
 *
 * Query Parameters:
 * - period: 'daily' | 'weekly' | 'monthly' (default: 'daily')
 *
 * Returns:
 * - total_bye_earned: total $BYE earned in period
 * - total_inactive_seconds: total inactive time in seconds
 * - total_inactive_hours: total inactive time in hours
 * - estimated_discount_usd: estimated USD discount for next bill
 * - transaction_count: number of reward transactions
 * - recent_transactions: array of recent reward transactions
 *
 * Auth: User must be authenticated
 */
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Validate query parameters
    const parsed = InactiveRewardsQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      const issues = parsed.error.issues;
      logger.debug(`Invalid inactive rewards query: ${JSON.stringify(issues)}`);
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid query parameters',
        details: issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const { period } = parsed.data as InactiveRewardsQuery;

    // 1. Verify user authentication
    const userId = (req.user as any)?.id;
    if (!userId) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User not authenticated',
      });
    }

    logger.debug(`Getting inactive rewards: user=${userId}, period=${period}`);

    // 2. Calculate date range
    const { start, end } = getDateRange(period);

    // 3. Query bye_token_transactions for wellness_achievement rewards
    const { data: transactions, error: txError } = await supabaseAdmin
      .from('bye_token_transactions')
      .select('id, amount_bye, created_at, reference_id')
      .eq('user_id', userId)
      .eq('reason', 'wellness_achievement')
      .gte('created_at', start.toISOString())
      .lte('created_at', end.toISOString())
      .order('created_at', { ascending: false });

    if (txError) {
      logger.error('Failed to query inactive rewards:', txError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve inactive rewards',
      });
    }

    // 4. Calculate totals
    const totalByeEarned = (transactions || []).reduce(
      (sum, tx) => sum + Number(tx.amount_bye),
      0
    );
    const totalInactiveSeconds = calculateInactiveSeconds(totalByeEarned);
    const totalInactiveHours = totalInactiveSeconds / 3600;
    const estimatedDiscountUsd = await getEstimatedDiscountUsd(totalByeEarned);

    // 5. Build response
    const result: InactiveRewardsResult = {
      user_id: userId,
      period_type: period,
      total_bye_earned: Math.round(totalByeEarned * 1000000) / 1000000, // 6 decimal places
      total_inactive_seconds: Math.round(totalInactiveSeconds),
      total_inactive_hours: Math.round(totalInactiveHours * 100) / 100, // 2 decimal places
      estimated_discount_usd: Math.round(estimatedDiscountUsd * 100) / 100, // 2 decimal places
      transaction_count: transactions?.length || 0,
      recent_transactions: (transactions || []).slice(0, 10).map((tx) => ({
        id: tx.id,
        amount_bye: Number(tx.amount_bye),
        created_at: tx.created_at,
        reference_id: tx.reference_id,
      })),
    };

    logger.info(
      `Inactive rewards for user ${userId}: ${result.total_bye_earned} $BYE (${result.total_inactive_hours}h inactive)`
    );

    return res.status(200).json(result);
  } catch (error) {
    logger.error('Inactive rewards endpoint error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to retrieve inactive rewards',
    });
  }
});

export default router;

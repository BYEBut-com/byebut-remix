/**
 * Carbon Stats Routes
 *
 * Endpoints for carbon footprint tracking and statistics.
 *
 * Task: 3.3 Implement carbon stats endpoint
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 Carbon Tracking API
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../../services/logger';
import { supabaseAdmin } from '../../lib/supabase-server';
import { cacheGet, cacheSet, cacheDelete, buildCacheKey } from '../../lib/redis';
import { AuthenticatedRequest } from '../../middleware/auth';
import { validate } from '../../schemas/dashboard';

const router = Router();

// ============================================
// TYPES & CONSTANTS
// ============================================

interface CarbonStatsResult {
  account_id: string;
  member_id?: string;
  device_id?: string;
  period_type: 'daily' | 'weekly' | 'monthly' | 'yearly';
  total_co2_saved_kg: number;
  total_duration_seconds: number;
  activity_breakdown: Record<string, number>;
  efficiency_score: number;
  daily_data?: Array<{
    date: string;
    co2_saved_kg: number;
  }>;
  device_breakdown?: Array<{
    device_id: string;
    device_name: string;
    co2_saved_kg: number;
  }>;
}

// Baseline efficiency: 0.01 kg CO₂ saved per hour per device (typical user)
const EFFICIENCY_BASELINE = 0.01; // kg CO₂/hour

// ============================================
// VALIDATION SCHEMAS
// ============================================

const CarbonStatsQuerySchema = z.object({
  account_id: z.string().uuid('account_id must be a valid UUID'),
  period: z.enum(['daily', 'weekly', 'monthly', 'yearly']).default('daily'),
  member_id: z.string().uuid().optional(),
  device_id: z.string().optional(),
  start_date: z.string().datetime().optional(),
  end_date: z.string().datetime().optional(),
}).refine(
  (data) => !data.start_date || !data.end_date || new Date(data.end_date) >= new Date(data.start_date),
  { message: 'end_date must be after or equal to start_date' }
);

type CarbonStatsQuery = z.infer<typeof CarbonStatsQuerySchema>;

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Calculate efficiency score (0-100)
 * 
 * Formula:
 * - Get total CO₂ saved and total duration
 * - Calculate CO₂ per hour: total_co2 / (total_duration_seconds / 3600)
 * - Score = min(100, (user_rate / baseline_rate) * 100)
 * 
 * Example:
 * - User saves 0.02 kg in 2 hours = 0.01 kg/hour
 * - Baseline is 0.01 kg/hour
 * - Score = min(100, (0.01 / 0.01) * 100) = 100
 */
function calculateEfficiencyScore(
  totalCo2Kg: number,
  totalDurationSeconds: number
): number {
  if (totalDurationSeconds === 0) return 0;

  const durationHours = totalDurationSeconds / 3600;
  const co2PerHour = totalCo2Kg / durationHours;

  // Score is relative to baseline, capped at 100
  const score = Math.min(100, (co2PerHour / EFFICIENCY_BASELINE) * 100);

  return Math.round(score);
}

/**
 * Calculate date range boundaries for period
 */
function getDateRangeBoundaries(
  period: 'daily' | 'weekly' | 'monthly' | 'yearly',
  startDate?: Date,
  endDate?: Date
): { start: Date; end: Date } {
  const end = endDate || new Date();
  const start = new Date(end);

  switch (period) {
    case 'daily':
      start.setDate(start.getDate() - 1);
      break;
    case 'weekly':
      start.setDate(start.getDate() - 7);
      break;
    case 'monthly':
      start.setMonth(start.getMonth() - 1);
      break;
    case 'yearly':
      start.setFullYear(start.getFullYear() - 1);
      break;
  }

  return { start: startDate || start, end };
}

/**
 * Build activity breakdown from carbon logs
 */
async function buildActivityBreakdown(
  accountId: string,
  memberId?: string,
  deviceId?: string,
  startDate?: Date,
  endDate?: Date
): Promise<Record<string, number>> {
  let query = supabaseAdmin
    .from('carbon_logs')
    .select('activity_type, co2_saved_kg')
    .eq('account_id', accountId);

  if (memberId) {
    query = query.eq('member_id', memberId);
  }

  if (deviceId) {
    query = query.eq('device_id', deviceId);
  }

  if (startDate) {
    query = query.gte('logged_at', startDate.toISOString());
  }

  if (endDate) {
    query = query.lte('logged_at', endDate.toISOString());
  }

  const { data, error } = await query;

  if (error) {
    logger.error('Failed to build activity breakdown:', error);
    return {};
  }

  const breakdown: Record<string, number> = {};

  (data || []).forEach((log) => {
    const activityType = log.activity_type || 'unknown';
    breakdown[activityType] = (breakdown[activityType] || 0) + log.co2_saved_kg;
  });

  return breakdown;
}

/**
 * Build device breakdown from carbon logs
 */
async function buildDeviceBreakdown(
  accountId: string,
  memberId?: string,
  startDate?: Date,
  endDate?: Date
): Promise<Array<{ device_id: string; device_name: string; co2_saved_kg: number }>> {
  let query = supabaseAdmin
    .from('carbon_logs')
    .select('device_id, co2_saved_kg, devices_unified(device_id, device_name)')
    .eq('account_id', accountId);

  if (memberId) {
    query = query.eq('member_id', memberId);
  }

  if (startDate) {
    query = query.gte('logged_at', startDate.toISOString());
  }

  if (endDate) {
    query = query.lte('logged_at', endDate.toISOString());
  }

  const { data, error } = await query;

  if (error) {
    logger.error('Failed to build device breakdown:', error);
    return [];
  }

  const breakdown: Record<string, { device_name: string; co2_saved_kg: number }> = {};

  (data || []).forEach((log) => {
    const deviceId = log.device_id;
    const deviceName = (log.devices_unified as any)?.device_name || deviceId;

    if (!breakdown[deviceId]) {
      breakdown[deviceId] = {
        device_name: deviceName,
        co2_saved_kg: 0,
      };
    }

    breakdown[deviceId].co2_saved_kg += log.co2_saved_kg;
  });

  return Object.entries(breakdown).map(([deviceId, data]) => ({
    device_id: deviceId,
    device_name: data.device_name,
    co2_saved_kg: data.co2_saved_kg,
  }));
}

// ============================================
// GET CARBON STATS ENDPOINT
// ============================================

/**
 * GET /api/dashboard/carbon/stats
 *
 * Query Parameters:
 * - account_id: UUID (required)
 * - period: 'daily' | 'weekly' | 'monthly' | 'yearly' (default: 'daily')
 * - member_id?: UUID (optional, filter by member)
 * - device_id?: string (optional, filter by device)
 * - start_date?: ISO datetime (optional)
 * - end_date?: ISO datetime (optional)
 *
 * Returns:
 * - total_co2_saved_kg: total CO₂ saved in period
 * - total_duration_seconds: total duration of activities
 * - activity_breakdown: { activity_type: co2_kg }
 * - device_breakdown: [{ device_id, device_name, co2_kg }]
 * - efficiency_score: 0-100
 * - daily_data?: time series of CO₂ savings
 *
 * Cache: Redis key byebut:carbon:stats:{accountId}:{period}, TTL 5 min (300 s)
 * Auth: User must be member of account (403 if not)
 */
router.get('/stats', async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Validate query parameters
    const parsed = CarbonStatsQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      const issues = parsed.error.issues;
      logger.debug(`Invalid carbon stats query: ${JSON.stringify(issues)}`);
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid query parameters',
        details: issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const {
      account_id,
      period,
      member_id,
      device_id,
      start_date,
      end_date,
    } = parsed.data as CarbonStatsQuery;

    logger.debug(`Getting carbon stats: account=${account_id}, period=${period}, member=${member_id}, device=${device_id}`);

    // 1. Verify user has access to account
    const userId = (req.user as any)?.id;
    if (!userId) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User not authenticated',
      });
    }

    const { data: membership, error: membershipError } = await supabaseAdmin
      .from('account_members')
      .select('member_role')
      .eq('account_id', account_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (membershipError || !membership) {
      logger.warn(`User ${userId} does not have access to account ${account_id}`);
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You do not have access to this account',
      });
    }

    // 2. Check Redis cache
    const cacheKey = buildCacheKey(
      'carbon:stats',
      `${account_id}:${period}${member_id ? `:${member_id}` : ''}${device_id ? `:${device_id}` : ''}`
    );

    const cached = await cacheGet<CarbonStatsResult>(cacheKey).catch(() => null);
    if (cached) {
      logger.debug(`✓ Cache HIT: ${cacheKey}`);
      return res.status(200).json(cached);
    }

    logger.debug(`✗ Cache MISS: ${cacheKey}`);

    // 3. Calculate date boundaries
    const { start, end } = getDateRangeBoundaries(
      period,
      start_date ? new Date(start_date) : undefined,
      end_date ? new Date(end_date) : undefined
    );

    // 4. Query carbon_stats table for aggregated data
    let query = supabaseAdmin
      .from('carbon_stats')
      .select('total_co2_saved_kg, total_duration_seconds, activity_breakdown')
      .eq('account_id', account_id)
      .eq('period_type', period)
      .gte('period_start', start.toISOString())
      .lte('period_start', end.toISOString());

    if (member_id) {
      query = query.eq('member_id', member_id);
    }

    if (device_id) {
      query = query.eq('device_id', device_id);
    }

    const { data: stats, error: statsError } = await query;

    if (statsError) {
      logger.error('Failed to query carbon stats:', statsError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve carbon statistics',
      });
    }

    // 5. Aggregate multiple stat records if any
    const totalCo2Kg = (stats || []).reduce((sum, stat) => sum + stat.total_co2_saved_kg, 0);
    const totalDurationSeconds = (stats || []).reduce((sum, stat) => sum + stat.total_duration_seconds, 0);

    const aggregatedActivityBreakdown: Record<string, number> = {};
    (stats || []).forEach((stat) => {
      const breakdown = stat.activity_breakdown || {};
      Object.entries(breakdown).forEach(([activity, value]) => {
        aggregatedActivityBreakdown[activity] = (aggregatedActivityBreakdown[activity] || 0) + (value as number);
      });
    });

    // 6. Calculate efficiency score
    const efficiencyScore = calculateEfficiencyScore(totalCo2Kg, totalDurationSeconds);

    // 7. Build activity and device breakdowns
    const activityBreakdown = Object.keys(aggregatedActivityBreakdown).length > 0
      ? aggregatedActivityBreakdown
      : await buildActivityBreakdown(account_id, member_id, device_id, start, end);

    const deviceBreakdown = !device_id
      ? await buildDeviceBreakdown(account_id, member_id, start, end)
      : [];

    // 8. Build response
    const result: CarbonStatsResult = {
      account_id,
      ...(member_id && { member_id }),
      ...(device_id && { device_id }),
      period_type: period,
      total_co2_saved_kg: Math.round(totalCo2Kg * 1000000) / 1000000, // 6 decimal places
      total_duration_seconds: totalDurationSeconds,
      activity_breakdown: activityBreakdown,
      efficiency_score: efficiencyScore,
      ...(deviceBreakdown.length > 0 && { device_breakdown: deviceBreakdown }),
    };

    // 9. Cache for 5 minutes
    await cacheSet(cacheKey, result, 300).catch((err) => {
      logger.error(`Failed to cache carbon stats: ${err}`);
    });

    return res.status(200).json(result);
  } catch (error) {
    logger.error('Carbon stats endpoint error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to retrieve carbon statistics',
    });
  }
});

// ============================================
// VALIDATION SCHEMAS FOR LEADERBOARD
// ============================================

const CarbonLeaderboardQuerySchema = z.object({
  account_id: z.string().uuid('account_id must be a valid UUID'),
  scope: z.enum(['family', 'global']).default('family'),
  period: z.enum(['weekly', 'monthly', 'all_time']).default('weekly'),
});

type CarbonLeaderboardQuery = z.infer<typeof CarbonLeaderboardQuerySchema>;

interface LeaderboardEntry {
  rank: number;
  member_id: string;
  member_name: string;
  co2_saved_kg: number;
  avatar_url?: string;
}

interface LeaderboardResponse {
  rankings: LeaderboardEntry[];
  user_rank: number | null;
  user_co2_saved_kg: number;
}

/**
 * Get period start date based on period type
 */
function getPeriodStartDate(period: 'weekly' | 'monthly' | 'all_time'): Date {
  const now = new Date();

  switch (period) {
    case 'weekly':
      // Start of current week (Monday)
      const day = now.getUTCDay();
      const diff = day === 0 ? -6 : 1 - day;
      now.setUTCDate(now.getUTCDate() + diff);
      now.setUTCHours(0, 0, 0, 0);
      return now;

    case 'monthly':
      // Start of current month
      now.setUTCDate(1);
      now.setUTCHours(0, 0, 0, 0);
      return now;

    case 'all_time':
      // Return epoch (covers all time)
      return new Date('1970-01-01');
  }
}

// ============================================
// GET CARBON LEADERBOARD ENDPOINT
// ============================================

/**
 * GET /api/dashboard/carbon/leaderboard
 *
 * Query Parameters:
 * - account_id: UUID (required)
 * - scope: 'family' | 'global' (default: 'family')
 * - period: 'weekly' | 'monthly' | 'all_time' (default: 'weekly')
 *
 * Returns:
 * - rankings: [{ rank, member_id, member_name, co2_saved_kg, avatar_url }]
 * - user_rank: current user's rank
 * - user_co2_saved_kg: current user's CO₂ saved
 *
 * Behavior:
 * - scope='family': rankings within the specified account (family)
 * - scope='global': rankings across all accounts (omit account_id filter)
 * - RLS isolation: only accounts user is member of are included
 *
 * Cache: Redis key byebut:carbon:leaderboard:{accountId}:{period}:{scope}, TTL 5 min (300 s)
 * Auth: User must be member of account (403 if not in family scope)
 *
 * Task: 3.4 Implement carbon leaderboard endpoint
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 Carbon Tracking API
 * Requirements: 6.9
 */
router.get('/leaderboard', async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Validate query parameters
    const parsed = CarbonLeaderboardQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      const issues = parsed.error.issues;
      logger.debug(`Invalid carbon leaderboard query: ${JSON.stringify(issues)}`);
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid query parameters',
        details: issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const {
      account_id,
      scope,
      period,
    } = parsed.data as CarbonLeaderboardQuery;

    logger.debug(`Getting carbon leaderboard: account=${account_id}, scope=${scope}, period=${period}`);

    // 1. Verify user authentication
    const userId = (req.user as any)?.id;
    if (!userId) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User not authenticated',
      });
    }

    // 2. For family scope, verify user has access to account
    if (scope === 'family') {
      const { data: membership, error: membershipError } = await supabaseAdmin
        .from('account_members')
        .select('member_role')
        .eq('account_id', account_id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .single();

      if (membershipError || !membership) {
        logger.warn(`User ${userId} does not have access to account ${account_id}`);
        return res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have access to this account',
        });
      }
    }

    // 3. Check Redis cache
    const cacheKey = buildCacheKey(
      'carbon:leaderboard',
      `${scope === 'family' ? account_id : 'global'}:${period}`
    );

    const cached = await cacheGet<LeaderboardResponse>(cacheKey).catch(() => null);
    if (cached) {
      logger.debug(`✓ Cache HIT: ${cacheKey}`);
      return res.status(200).json(cached);
    }

    logger.debug(`✗ Cache MISS: ${cacheKey}`);

    // 4. Get period start date
    const periodStart = getPeriodStartDate(period);

    // 5. Query carbon_stats for rankings
    let query = supabaseAdmin
      .from('carbon_stats')
      .select(
        `
        member_id,
        total_co2_saved_kg,
        account_members(
          id,
          display_name,
          avatar_url,
          account_members.user_id
        )
        `
      )
      .gte('period_start', periodStart.toISOString())
      .is('device_id', null); // Aggregate by member, not device-specific

    // Apply scope filter
    if (scope === 'family') {
      query = query.eq('account_id', account_id);
    } else {
      // Global scope: get user's accessible accounts
      // Query only accounts where user is active member
      const { data: userAccounts, error: accountsError } = await supabaseAdmin
        .from('account_members')
        .select('account_id')
        .eq('user_id', userId)
        .eq('status', 'active');

      if (accountsError) {
        logger.error('Failed to fetch user accounts:', accountsError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to retrieve user accounts',
        });
      }

      const accessibleAccountIds = (userAccounts || []).map((am) => am.account_id);
      if (accessibleAccountIds.length === 0) {
        // User has no accounts, return empty leaderboard
        const emptyResponse: LeaderboardResponse = {
          rankings: [],
          user_rank: null,
          user_co2_saved_kg: 0,
        };
        await cacheSet(cacheKey, emptyResponse, 300).catch(() => {});
        return res.status(200).json(emptyResponse);
      }

      query = query.in('account_id', accessibleAccountIds);
    }

    const { data: stats, error: statsError } = await query;

    if (statsError) {
      logger.error('Failed to query carbon stats for leaderboard:', statsError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve leaderboard rankings',
      });
    }

    // 6. Aggregate by member_id (sum CO₂ across all periods and devices)
    const memberAggregates: Record<
      string,
      {
        total_co2_kg: number;
        member_name: string;
        avatar_url?: string;
      }
    > = {};

    (stats || []).forEach((stat: any) => {
      const memberId = stat.member_id;
      if (!memberId) return; // Skip records without member_id

      if (!memberAggregates[memberId]) {
        const memberInfo = stat.account_members as any;
        memberAggregates[memberId] = {
          total_co2_kg: 0,
          member_name: memberInfo?.display_name || `Member ${memberId.substring(0, 8)}`,
          avatar_url: memberInfo?.avatar_url,
        };
      }

      memberAggregates[memberId].total_co2_kg += stat.total_co2_saved_kg || 0;
    });

    // 7. Convert to sorted rankings
    const rankings: LeaderboardEntry[] = Object.entries(memberAggregates)
      .map(([memberId, data]) => ({
        rank: 0, // Will be set below
        member_id: memberId,
        member_name: data.member_name,
        co2_saved_kg: Math.round(data.total_co2_kg * 1000000) / 1000000, // 6 decimals
        ...(data.avatar_url && { avatar_url: data.avatar_url }),
      }))
      .sort((a, b) => b.co2_saved_kg - a.co2_saved_kg)
      .map((entry, index) => ({
        ...entry,
        rank: index + 1,
      }));

    // 8. Find current user's member record and rank
    const { data: userMembers, error: userMembersError } = await supabaseAdmin
      .from('account_members')
      .select('id, account_id')
      .eq('user_id', userId)
      .eq('status', 'active');

    if (userMembersError) {
      logger.error('Failed to fetch user member records:', userMembersError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve user rank',
      });
    }

    // Find which member_id belongs to current user
    let userMemberId: string | null = null;
    if (scope === 'family') {
      // Filter to members of the specified account
      const userMemberInAccount = (userMembers || []).find(
        (m) => m.account_id === account_id
      );
      userMemberId = userMemberInAccount?.id || null;
    } else {
      // Global scope: use first member (primary account)
      userMemberId = (userMembers && userMembers.length > 0) ? userMembers[0].id : null;
    }

    // Find user's rank and CO₂
    const userRanking = userMemberId
      ? rankings.find((r) => r.member_id === userMemberId)
      : null;

    const userCo2SavedKg = userRanking?.co2_saved_kg ?? 0;
    const userRank = userRanking?.rank ?? null;

    // 9. Build response
    const response: LeaderboardResponse = {
      rankings,
      user_rank: userRank,
      user_co2_saved_kg: userCo2SavedKg,
    };

    // 10. Cache for 5 minutes
    await cacheSet(cacheKey, response, 300).catch((err) => {
      logger.error(`Failed to cache leaderboard: ${err}`);
    });

    return res.status(200).json(response);
  } catch (error) {
    logger.error('Carbon leaderboard endpoint error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to retrieve leaderboard',
    });
  }
});

// ============================================
// POST CARBON LOG (from device agent)
// ============================================

/**
 * POST /api/dashboard/carbon/log
 *
 * Log carbon footprint activity (called by device agent).
 *
 * Body:
 * - device_id: string
 * - activity_type: 'screen_off' | 'low_brightness' | 'wifi_off' | 'sleep_mode' | 'cloud_sync_optimized' | 'efficient_usage'
 * - duration_seconds: number
 * - timestamp: ISO datetime
 *
 * Returns:
 * - success: boolean
 * - co2_saved_kg: calculated CO₂ saved
 * - calculation_factors: object with multipliers used
 *
 * Note: Implementation left for future task (Task 3.2)
 */
router.post('/log', async (req: AuthenticatedRequest, res: Response) => {
  try {
    logger.debug('Carbon log endpoint called');

    // Placeholder: Returns 501 Not Implemented
    return res.status(501).json({
      error: 'Not Implemented',
      message: 'Carbon log endpoint not yet implemented (Task 3.2)',
    });
  } catch (error) {
    logger.error('Carbon log endpoint error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to log carbon activity',
    });
  }
});

export default router;

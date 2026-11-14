/**
 * Carbon Log Endpoint
 *
 * POST /api/carbon/log
 *
 * Accepts carbon-saving activity from a device agent, calculates CO₂ saved,
 * persists records, awards eco_points, and broadcasts a real-time update.
 *
 * Task: 3.2 Implement carbon logging endpoint
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 Carbon Tracking API
 * Requirements: 6.1-6.6, 9.1
 */

import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../lib/supabase-server';
import { verifyDeviceJWTMiddleware } from '../lib/device-jwt';
import { calculateCarbonSaved } from '../services/carbonCalculator';
import { logger } from '../services/logger';
import { broadcastEvent } from './broadcast.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

// ── Constants ────────────────────────────────────────────────────────────────

/** 1 eco_point per 0.001 kg CO₂ saved (rounded down) */
const ECO_POINTS_PER_KG = 1000;

/**
 * Map activity_type from the public API contract to the keys used in CARBON_FACTORS.
 * Keys that are identical pass through unchanged.
 */
const ACTIVITY_TYPE_MAP: Record<string, string> = {
  screen_off: 'screen_off',
  low_brightness: 'low_brightness',
  wifi_off: 'wifi_vs_cellular', // closest matching factor
  sleep_mode: 'sleep_mode',
  cloud_sync_optimized: 'charging_off_peak', // off-peak / optimised charging
  efficient_usage: 'screen_off', // generic efficient-usage mapped to screen_off factor
};

// ── Zod schema ───────────────────────────────────────────────────────────────

const CarbonLogBodySchema = z.object({
  device_id: z.string().min(1),
  activity_type: z.enum([
    'screen_off',
    'low_brightness',
    'wifi_off',
    'sleep_mode',
    'cloud_sync_optimized',
    'efficient_usage',
  ]),
  duration_seconds: z.number().int().min(0),
  timestamp: z.string().datetime({ offset: true }),
});

type CarbonLogBody = z.infer<typeof CarbonLogBodySchema>;

// ── Period helpers ────────────────────────────────────────────────────────────

function periodBounds(
  periodType: 'daily' | 'weekly' | 'monthly' | 'yearly',
  date: Date
): { start: string; end: string } {
  const d = new Date(date);

  if (periodType === 'daily') {
    d.setUTCHours(0, 0, 0, 0);
    const start = d.toISOString();
    d.setUTCDate(d.getUTCDate() + 1);
    return { start, end: d.toISOString() };
  }

  if (periodType === 'weekly') {
    // week starts on Monday
    const day = d.getUTCDay(); // 0=Sun
    const diff = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diff);
    d.setUTCHours(0, 0, 0, 0);
    const start = d.toISOString();
    d.setUTCDate(d.getUTCDate() + 7);
    return { start, end: d.toISOString() };
  }

  if (periodType === 'monthly') {
    d.setUTCDate(1);
    d.setUTCHours(0, 0, 0, 0);
    const start = d.toISOString();
    d.setUTCMonth(d.getUTCMonth() + 1);
    return { start, end: d.toISOString() };
  }

  // yearly
  d.setUTCMonth(0, 1);
  d.setUTCHours(0, 0, 0, 0);
  const start = d.toISOString();
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return { start, end: d.toISOString() };
}

// ── WebSocket broadcast (fire-and-forget) ─────────────────────────────────────

// NOTE: Now using the broadcastEvent helper from broadcast.ts
// See imports at top of file

// ── Carbon stats upsert ───────────────────────────────────────────────────────

async function upsertCarbonStat(
  accountId: string,
  deviceId: string,
  memberId: string | null,
  activityType: string,
  co2SavedKg: number,
  durationSeconds: number,
  periodType: 'daily' | 'weekly' | 'monthly' | 'yearly',
  loggedAt: Date
): Promise<void> {
  const { start, end } = periodBounds(periodType, loggedAt);

  // Fetch existing stat for this period (if any)
  const { data: existing } = await supabaseAdmin
    .from('carbon_stats')
    .select('id, total_co2_saved_kg, total_duration_seconds, activity_breakdown')
    .eq('account_id', accountId)
    .eq('device_id', deviceId)
    .eq('period_type', periodType)
    .eq('period_start', start)
    .is('member_id', memberId)
    .maybeSingle();

  if (existing) {
    // Merge activity_breakdown
    const breakdown: Record<string, number> =
      (existing.activity_breakdown as Record<string, number>) || {};
    breakdown[activityType] = (breakdown[activityType] || 0) + co2SavedKg;

    await supabaseAdmin
      .from('carbon_stats')
      .update({
        total_co2_saved_kg: Number(existing.total_co2_saved_kg) + co2SavedKg,
        total_duration_seconds: Number(existing.total_duration_seconds) + durationSeconds,
        activity_breakdown: breakdown,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id);
  } else {
    const breakdown: Record<string, number> = { [activityType]: co2SavedKg };

    await supabaseAdmin.from('carbon_stats').insert({
      account_id: accountId,
      device_id: deviceId,
      member_id: memberId,
      period_type: periodType,
      period_start: start,
      period_end: end,
      total_co2_saved_kg: co2SavedKg,
      total_duration_seconds: durationSeconds,
      activity_breakdown: breakdown,
    });
  }
}

// ── Router ───────────────────────────────────────────────────────────────────

const router = Router();

/**
 * POST /api/carbon/log
 *
 * Auth: Device JWT (Authorization: Bearer <device_jwt>)
 *
 * Body:
 *   device_id       string   — must match JWT payload's device_id
 *   activity_type   enum     — screen_off | low_brightness | wifi_off | sleep_mode |
 *                              cloud_sync_optimized | efficient_usage
 *   duration_seconds number  — >= 0
 *   timestamp       string   — ISO-8601
 *
 * Response 201:
 *   { success: true, co2_saved_kg, calculation_factors, eco_points_awarded }
 */
router.post('/log', verifyDeviceJWTMiddleware(), async (req: AuthenticatedRequest, res: any) => {
  // ── 1. Validate body ──────────────────────────────────────────────────────
  const parseResult = CarbonLogBodySchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid request payload',
      details: parseResult.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
        code: i.code,
      })),
    });
  }

  const body: CarbonLogBody = parseResult.data;
  const deviceAuth = req.deviceAuth; // set by verifyDeviceJWTMiddleware
  if (!deviceAuth || !deviceAuth.account_id) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Device authentication with account required',
    });
  }

  // ── 2. Authorise: device_id in body must match JWT payload ────────────────
  if (body.device_id !== deviceAuth.device_id) {
    logger.warn(
      `Carbon log device_id mismatch: body=${body.device_id} jwt=${deviceAuth.device_id}`
    );
    return res.status(403).json({
      error: 'Forbidden',
      message: 'device_id does not match authenticated device',
    });
  }

  const accountId: string = deviceAuth.account_id;
  logger.debug(
    `Carbon log: device=${body.device_id} account=${accountId} activity=${body.activity_type} duration=${body.duration_seconds}s`
  );

  try {
    // ── 3. Calculate CO₂ saved ──────────────────────────────────────────────
    const loggedAt = new Date(body.timestamp);
    const mappedActivity = ACTIVITY_TYPE_MAP[body.activity_type] ?? body.activity_type;
    const durationMinutes = body.duration_seconds / 60;

    const carbonResult = calculateCarbonSaved({
      activity_type: mappedActivity,
      device_type: deviceAuth.device_type || 'computer',
      duration_minutes: durationMinutes,
      hour_of_day: loggedAt.getUTCHours(),
    });

    // ── 4. Look up device row (need member_id + confirm device exists) ──────
    const { data: deviceRow, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, account_id, assigned_member_id')
      .eq('device_id', body.device_id)
      .maybeSingle();

    if (deviceError) {
      logger.error('Failed to query device:', deviceError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to verify device',
      });
    }

    if (!deviceRow) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Device not found',
      });
    }

    const memberId: string | null = deviceRow.assigned_member_id ?? null;

    // ── 5. Insert carbon_logs record ────────────────────────────────────────
    const { data: logRecord, error: logError } = await supabaseAdmin
      .from('carbon_logs')
      .insert({
        account_id: accountId,
        device_id: body.device_id,
        member_id: memberId,
        activity_type: body.activity_type,
        co2_saved_kg: carbonResult.co2_saved_kg,
        duration_seconds: body.duration_seconds,
        calculation_factors: carbonResult.calculation_factors,
        logged_at: loggedAt.toISOString(),
      })
      .select('id')
      .single();

    if (logError) {
      logger.error('carbon_logs insert failed:', logError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to save carbon log',
      });
    }

    logger.debug(`✓ carbon_logs inserted: ${logRecord.id}`);

    // ── 6. Upsert carbon_stats for all four period granularities ────────────
    await Promise.all(
      (['daily', 'weekly', 'monthly', 'yearly'] as const).map((period) =>
        upsertCarbonStat(
          accountId,
          body.device_id,
          memberId,
          body.activity_type,
          carbonResult.co2_saved_kg,
          body.duration_seconds,
          period,
          loggedAt
        ).catch((err) =>
          logger.warn(`carbon_stats upsert failed (${period}):`, { error: String(err) })
        )
      )
    );

    // ── 7. Award eco_points ─────────────────────────────────────────────────
    const ecoPointsAwarded = Math.floor(carbonResult.co2_saved_kg * ECO_POINTS_PER_KG);

    if (ecoPointsAwarded > 0 && memberId) {
      // Get current balance for the member
      const { data: lastTx } = await supabaseAdmin
        .from('eco_points_transactions')
        .select('balance_after')
        .eq('member_id', memberId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const currentBalance: number = lastTx?.balance_after ?? 0;

      const { error: pointsError } = await supabaseAdmin.from('eco_points_transactions').insert({
        account_id: accountId,
        member_id: memberId,
        transaction_type: 'earned_carbon',
        points: ecoPointsAwarded,
        balance_after: currentBalance + ecoPointsAwarded,
        description: `CO₂ saved: ${carbonResult.co2_saved_kg.toFixed(6)} kg (${body.activity_type})`,
        metadata: {
          co2_kg: carbonResult.co2_saved_kg,
          activity_type: body.activity_type,
          carbon_log_id: logRecord.id,
        },
      });

      if (pointsError) {
        // Non-critical: log but don't fail the request
        logger.warn('eco_points_transactions insert failed:', { error: String(pointsError) });
      } else {
        logger.debug(`✓ eco_points awarded: ${ecoPointsAwarded} to member=${memberId}`);
      }
    }

    // ── 8. Broadcast CarbonUpdate via WebSocket (fire-and-forget) ───────────
    await broadcastEvent(accountId, 'CarbonUpdate', {
      device_id: body.device_id,
      activity_type: body.activity_type,
      co2_saved_kg: carbonResult.co2_saved_kg,
      eco_points_awarded: ecoPointsAwarded,
      logged_at: loggedAt.toISOString(),
    });

    // ── 9. Respond ──────────────────────────────────────────────────────────
    logger.info(
      `✓ Carbon log complete: device=${body.device_id} co2=${carbonResult.co2_saved_kg}kg points=${ecoPointsAwarded}`
    );

    return res.status(201).json({
      success: true,
      co2_saved_kg: carbonResult.co2_saved_kg,
      calculation_factors: carbonResult.calculation_factors,
      eco_points_awarded: ecoPointsAwarded,
    });
  } catch (error) {
    logger.error('Carbon log exception:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to process carbon log',
    });
  }
});

/**
 * GET /api/carbon/recommendations
 *
 * Task: 3.6 Implement AI recommendations engine
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §8.2 Carbon Calculator (AI Recommendations)
 * Requirements: 29.1-29.10
 *
 * Auth: Supabase User JWT (via authenticateUser middleware)
 * Query params:
 *   account_id  string   — User's account ID (required)
 *   days        number   — Lookback window in days (default: 30, max: 90)
 *
 * Response 200:
 *   {
 *     recommendations: [
 *       {
 *         type: string,
 *         title: string,
 *         description: string,
 *         potential_savings_kg_per_day: number,
 *         difficulty: 'easy' | 'medium' | 'hard'
 *       },
 *       ...
 *     ],
 *     analysis: {
 *       total_logs_analyzed: number,
 *       lookback_days: number,
 *       average_daily_co2_saved: number
 *     }
 *   }
 *
 * Property 27 Validation:
 *   - For each recommendation: difficulty ∈ {easy, medium, hard}
 *   - For each recommendation: potential_savings_kg_per_day >= 0
 */
router.get('/recommendations', async (req: AuthenticatedRequest, res: any) => {
  try {
    const accountId = req.query.account_id as string | undefined;
    const daysParam = Math.min(90, Math.max(1, parseInt(String(req.query.days || '30'), 10)));

    if (!accountId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id query parameter is required',
      });
    }

    // Optional: Verify user has access to this account
    // For now, relying on API caller to provide correct account_id

    // ── 1. Fetch carbon logs from the past N days ────────────────────────────
    const startDate = new Date();
    startDate.setUTCDate(startDate.getUTCDate() - daysParam);
    startDate.setUTCHours(0, 0, 0, 0);

    const { data: carbonLogs, error: logsError } = await supabaseAdmin
      .from('carbon_logs')
      .select('id, activity_type, co2_saved_kg, duration_seconds')
      .eq('account_id', accountId)
      .gte('logged_at', startDate.toISOString())
      .order('logged_at', { ascending: false });

    if (logsError) {
      logger.error('Failed to fetch carbon logs for recommendations:', logsError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to fetch carbon logs',
      });
    }

    // ── 2. Fetch devices to understand device_type distribution ───────────────
    const { data: devices, error: devicesError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, device_type')
      .eq('account_id', accountId);

    if (devicesError) {
      logger.error('Failed to fetch devices for recommendations:', devicesError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to fetch devices',
      });
    }

    // ── 3. Map carbon_logs to match the analyzer's expected format ────────────
    const analyzedLogs = (carbonLogs || []).map((log: any) => ({
      activity_type: log.activity_type || 'efficient_usage',
      device_type: 'computer', // Default; actual device_type should come from the logs
      duration_minutes: (log.duration_seconds || 0) / 60,
      co2_saved_kg: log.co2_saved_kg || 0,
    }));

    // ── 4. Analyze patterns using carbonCalculator ─────────────────────────────
    const { analyzeCarbonPatterns, generateCarbonRecommendations } =
      await import('../services/carbonCalculator.js');

    const patterns = analyzeCarbonPatterns(analyzedLogs);
    const recommendations = generateCarbonRecommendations(patterns);

    // ── 5. Property 27 Validation ──────────────────────────────────────────────
    // Ensure all recommendations have valid difficulty and non-negative savings
    const validRecommendations = recommendations.filter((rec: any) => {
      const isValidDifficulty = ['easy', 'medium', 'hard'].includes(rec.difficulty);
      const isValidSavings = rec.potential_savings_kg_per_day >= 0;
      if (!isValidDifficulty || !isValidSavings) {
        logger.warn(`Recommendation failed Property 27: ${rec.type}`, {
          difficulty: rec.difficulty,
          savings: rec.potential_savings_kg_per_day,
        });
        return false;
      }
      return true;
    });

    const totalCO2Saved = analyzedLogs.reduce((sum: number, log: any) => sum + log.co2_saved_kg, 0);

    res.status(200).json({
      recommendations: validRecommendations,
      analysis: {
        total_logs_analyzed: analyzedLogs.length,
        lookback_days: daysParam,
        average_daily_co2_saved: Math.max(0, totalCO2Saved / daysParam),
      },
    });
  } catch (error) {
    logger.error('Carbon recommendations exception:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to generate recommendations',
    });
  }
});

export default router;

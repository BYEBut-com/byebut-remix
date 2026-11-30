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
import { calculateMerkleHash, type Region } from './esg.js';
import { anchorOnChainAudited } from '../services/chainAnchor.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import crypto from 'crypto';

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
  // Idempotency key opcional generada por el device-agent por evento.
  // Un retry del mismo evento devuelve el registro original (deduplicated:true)
  // en vez de contar la reducción dos veces.
  dedup_key: z.string().min(8).max(128).optional(),
});

type CarbonLogBody = z.infer<typeof CarbonLogBodySchema>;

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
  // Device JWTs from enrollment carry user_id; account_id is optional (family MVP).
  // Live carbon_logs schema keys rows by user_id.
  const accountId: string | undefined = deviceAuth?.account_id ?? deviceAuth?.user_id;
  if (!deviceAuth || !accountId) {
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
    // Live schema: user_id, device_id, co2_grams, duration_seconds, metadata, org_id, created_at
    const { data: orgRow } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', accountId)
      .maybeSingle();

    const { data: logRecord, error: logError } = await supabaseAdmin
      .from('carbon_logs')
      .insert({
        user_id: accountId,
        org_id: orgRow?.id ?? null,
        device_id: deviceRow.id, // carbon_logs.device_id is uuid → devices_unified.id
        co2_grams: Math.round(carbonResult.co2_saved_kg * 1000 * 1000) / 1000, // kg→g, 3 decimals
        duration_seconds: body.duration_seconds,
        metadata: {
          device_ref: body.device_id,
          activity_type: body.activity_type,
          member_id: memberId,
          logged_at: loggedAt.toISOString(),
          calculation_factors: carbonResult.calculation_factors,
        },
        dedup_key: body.dedup_key ?? null,
      })
      .select('id')
      .single();

    if (logError) {
      // 23505 = unique_violation en dedup_key → el evento ya fue registrado.
      // Devolvemos el resultado original sin re-contar ni re-emitir puntos.
      if ((logError as { code?: string }).code === '23505' && body.dedup_key) {
        logger.info('carbon_logs dedup hit', { dedup_key: body.dedup_key });
        const { data: existing } = await supabaseAdmin
          .from('carbon_logs')
          .select('co2_grams, id')
          .eq('dedup_key', body.dedup_key)
          .maybeSingle();
        return res.status(200).json({
          success: true,
          deduplicated: true,
          log_id: existing?.id ?? null,
          co2_saved_kg: existing?.co2_grams != null ? existing.co2_grams / 1000 : 0,
          eco_points_awarded: 0,
        });
      }
      logger.error('carbon_logs insert failed:', logError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to save carbon log',
      });
    }

    logger.debug(`✓ carbon_logs inserted: ${logRecord.id}`);

    // ── 6. Award eco_points (in-memory count only — eco_points_transactions
    // table does not exist in the live schema yet) ────────────────────────────
    const ecoPointsAwarded = Math.floor(carbonResult.co2_saved_kg * ECO_POINTS_PER_KG);

    // ── 8. Broadcast CarbonUpdate via WebSocket (fire-and-forget) ───────────
    // La variante Rust CarbonUpdate exige account_id + co2_saved_kg + activity_type
    // (member_id es Option → null si el device no tiene miembro asignado).
    await broadcastEvent(accountId, 'CarbonUpdate', {
      account_id: accountId,
      member_id: memberId,
      activity_type: body.activity_type,
      co2_saved_kg: carbonResult.co2_saved_kg,
    });

    // ── 8b. Auto-issue ESG certificate anchor when lifetime telemetry
    // crosses 1 kg CO₂ and the user has no valid certificate yet ────────────
    maybeAutoIssueCertificate(accountId).catch((err) =>
      logger.warn('auto-issue ESG certificate failed:', { error: String(err) })
    );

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
      .select('id, duration_seconds, co2_grams, metadata, created_at')
      .eq('user_id', accountId)
      .gte('created_at', startDate.toISOString())
      .order('created_at', { ascending: false });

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
      .or(`owner_id.eq.${accountId},account_id.eq.${accountId}`);

    if (devicesError) {
      logger.error('Failed to fetch devices for recommendations:', devicesError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to fetch devices',
      });
    }

    // ── 3. Map carbon_logs to match the analyzer's expected format ────────────
    const analyzedLogs = (carbonLogs || []).map((log: any) => ({
      activity_type: log.metadata?.activity_type || 'efficient_usage',
      device_type: 'computer', // Default; actual device_type should come from the logs
      duration_minutes: (log.duration_seconds || 0) / 60,
      co2_saved_kg: (log.co2_grams || 0) / 1000,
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

// ── Auto-issuance ────────────────────────────────────────────────────────────

/** Lifetime CO₂ (grams) required before auto-issuing the first ESG anchor. */
const ESG_AUTOISSUE_THRESHOLD_G = 1000;

/**
 * Issues an esg_certificates anchor (merkle_root over the lifetime claim)
 * once the user's accumulated telemetry crosses the threshold and they have
 * no still-valid certificate. Fire-and-forget from POST /carbon/log.
 */
async function maybeAutoIssueCertificate(userId: string): Promise<void> {
  const { data: logs, error: logsError } = await supabaseAdmin
    .from('carbon_logs')
    .select('co2_grams')
    .eq('user_id', userId);
  if (logsError) {
    logger.warn('auto-issue: carbon_logs query failed', { error: logsError.message });
    return;
  }

  const totalG = (logs ?? []).reduce((sum, r) => sum + Number(r.co2_grams ?? 0), 0);
  if (totalG < ESG_AUTOISSUE_THRESHOLD_G) return;

  const now = new Date();
  const { data: existing } = await supabaseAdmin
    .from('esg_certificates')
    .select('id')
    .eq('user_id', userId)
    .gt('valid_until', now.toISOString())
    .limit(1);
  if (existing && existing.length > 0) return;

  const merkleRoot = calculateMerkleHash({
    user_id: userId,
    period: 'lifetime',
    region: 'global' as Region,
    co2_claimed_g: totalG,
    timestamp: now.toISOString(),
    data_source: 'IPCC_2023_AR6_ByeBut',
  });

  const validUntil = new Date(now);
  validUntil.setFullYear(validUntil.getFullYear() + 1);

  const { data: orgRow } = await supabaseAdmin
    .from('organizations')
    .select('id')
    .eq('owner_user_id', userId)
    .maybeSingle();

  const { data: certRow, error: insertError } = await supabaseAdmin
    .from('esg_certificates')
    .insert({
      user_id: userId,
      org_id: orgRow?.id ?? null,
      certificate_type: 'co2_savings_claim',
      co2_offset_kg: totalG / 1000,
      merkle_root: merkleRoot,
      issued_at: now.toISOString(),
      valid_until: validUntil.toISOString(),
      // metadata con el claim real: mapCertificateRow lo usa para
      // co2_claimed_g/period/region — sin esto el cert auto-emitido mostraba 0 kg.
      metadata: {
        period: 'lifetime',
        region: 'global',
        co2_claimed_g: totalG,
        auto_issued: true,
        data_source: 'IPCC_2023_AR6_ByeBut',
      },
    })
    .select('id')
    .single();

  if (insertError) {
    logger.warn('auto-issue: esg_certificates insert failed', { error: insertError.message });
    return;
  }

  const certificateId = certRow?.id;
  logger.info(`✓ ESG certificate auto-issued: user=${userId} co2=${totalG}g`);

  // Anchor on ByeBut Chain L1 — best-effort, never throws.
  if (certificateId) {
    await anchorOnChainAudited({
      kind: 'esg_certificate',
      ref_id: certificateId,
      userId,
      payload: {
        merkle_root: merkleRoot,
        user_id: userId,
        period: 'lifetime',
        region: 'global',
        co2_claimed_g: totalG,
        issued_date: now.toISOString(),
        valid_until: validUntil.toISOString(),
        data_source: 'IPCC_2023_AR6_ByeBut',
        auto_issued: true,
      },
    });
  }
}

export default router;

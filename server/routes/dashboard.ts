/**
 * Dashboard Stats Route
 *
 * GET /api/v1/dashboard/stats
 *
 * Returns aggregate stats for the authenticated user's dashboard overview:
 * - Total and online device counts (from devices_unified)
 * - Placeholder values for screen time, carbon, and eco points
 *   (real aggregation for these comes in task 2.18-2.20)
 *
 * Auth: requireAuth middleware (Supabase JWT)
 * DB:   pg pool direct (devices_unified — canonical table)
 * Error policy: never 500 for missing optional data — return 0 defaults
 */

import { Router, type Request, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { pool } from '../services/dbPool.js';
import { logger } from '../services/logger.js';

const router = Router();

/**
 * GET /stats
 * Returns dashboard aggregate stats for the authenticated user.
 */
router.get(
  '/stats',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as AuthenticatedRequest).user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'User not found in token' });
    }

    // Device counts — devices_unified is the canonical table; RLS enforced at DB level
    let totalDevices = 0;
    let onlineDevices = 0;

    try {
      const result = await pool.query<{ total_devices: string; online_devices: string }>(
        `SELECT
           COUNT(*) AS total_devices,
           COUNT(CASE WHEN last_heartbeat > NOW() - INTERVAL '5 minutes' THEN 1 END) AS online_devices
         FROM devices_unified
         WHERE owner_id = $1`,
        [userId]
      );

      totalDevices = parseInt(result.rows[0]?.total_devices ?? '0', 10);
      onlineDevices = parseInt(result.rows[0]?.online_devices ?? '0', 10);
    } catch (err) {
      // Non-fatal: devices_unified may not yet have the last_seen column in all envs.
      // Fall back to 0 — graceful degradation.
      logger.warn('[DashboardStats] Failed to query devices_unified', {
        user_id: userId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Screen time, carbon, eco points — real aggregation in tasks 2.18-2.20.
    // Returning structured 0-defaults so the frontend shape is stable today.
    return res.json({
      devices: {
        total: totalDevices,
        online: onlineDevices,
      },
      screenTime: {
        todayMinutes: 0,
        weeklyAverageMinutes: 0,
      },
      carbon: {
        weekKg: 0,
        monthKg: 0,
      },
      ecoPoints: {
        balance: 0,
        rank: null,
      },
    });
  })
);

export default router;

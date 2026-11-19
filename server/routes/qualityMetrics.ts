/**
 * Quality Metrics Routes
 *
 * Endpoints for quality score calculations and analysis
 *
 * Endpoints:
 *   GET  /api/quality-metrics/:deviceId         - Get quality score for a device
 *   GET  /api/quality-metrics/:deviceId/trends - Get quality trends over time
 *   GET  /api/quality-metrics/:deviceId/breakdown - Get detailed breakdown
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateParams, rules } from '../middleware/validation.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import {
  calculateQualityScore,
  getQualityTrends,
  QualityScore,
} from '../services/qualityMetricsService.js';
import { requireChildDeviceOwnership } from '../services/accessControl.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/quality-metrics/:deviceId
 * Get quality score for a specific device and time period
 * Query params:
 *   startDate: ISO date string (default: 7 days ago)
 *   endDate: ISO date string (default: now)
 */
router.get(
  '/:deviceId',
  validateParams([rules.string('deviceId', true, 1, 255)]),
  asyncHandler(async (req: Request, res: Response) => {
    const deviceId = req.params.deviceId as string;
    const user = req.user as any;

    // Default to last 7 days
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);

    // Override with query params if provided
    if (req.query.startDate) {
      startDate.setTime(Date.parse(req.query.startDate as string));
    }
    if (req.query.endDate) {
      endDate.setTime(Date.parse(req.query.endDate as string));
    }

    try {
      const childDevice = await requireChildDeviceOwnership(user.id, deviceId);

      const qualityScore = await calculateQualityScore(childDevice.id, startDate, endDate);

      res.status(200).json({
        device_id: deviceId,
        period: {
          start_date: startDate.toISOString(),
          end_date: endDate.toISOString(),
        },
        quality_score: qualityScore,
      });
    } catch (error) {
      res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: 'Failed to calculate quality score',
      });
    }
  })
);

/**
 * GET /api/quality-metrics/:deviceId/trends
 * Get quality score trends over multiple days
 * Query params:
 *   days: number of days (default: 7)
 */
router.get(
  '/:deviceId/trends',
  validateParams([rules.string('deviceId', true, 1, 255)]),
  asyncHandler(async (req: Request, res: Response) => {
    const deviceId = req.params.deviceId as string;
    const user = req.user as any;
    const days = parseInt(req.query.days as string) || 7;

    try {
      const childDevice = await requireChildDeviceOwnership(user.id, deviceId);

      const trends = await getQualityTrends(childDevice.id, days);

      res.status(200).json({
        device_id: deviceId,
        days,
        trends,
      });
    } catch (error) {
      res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: 'Failed to get quality trends',
      });
    }
  })
);

/**
 * GET /api/quality-metrics/:deviceId/breakdown
 * Get detailed breakdown of quality metrics by app category
 */
router.get(
  '/:deviceId/breakdown',
  validateParams([rules.string('deviceId', true, 1, 255)]),
  asyncHandler(async (req: Request, res: Response) => {
    const deviceId = req.params.deviceId as string;
    const user = req.user as any;

    // Default to last 7 days
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);

    try {
      const childDevice = await requireChildDeviceOwnership(user.id, deviceId);

      // Fetch detailed session data
      const { data: sessions, error } = await supabaseAdmin
        .from('screen_time_sessions')
        .select('*')
        .eq('child_device_id', childDevice.id)
        .gte('start_time', startDate.toISOString())
        .lte('end_time', endDate.toISOString())
        .order('start_time', { ascending: true });

      if (error) {
        return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      }

      // Group by app category
      const categoryBreakdown: Record<string, { minutes: number; sessions: number }> = {
        productive: { minutes: 0, sessions: 0 },
        non_productive: { minutes: 0, sessions: 0 },
        neutral: { minutes: 0, sessions: 0 },
      };

      const appBreakdown: Record<string, { minutes: number; sessions: number; category: string }> =
        {};

      for (const session of sessions || []) {
        const appName = session.app_name || 'unknown';
        const duration = session.duration_minutes || 0;

        // Import categorizeApp function from qualityMetricsService
        // For now, use simple categorization
        let category = 'neutral';
        const lowerAppName = appName.toLowerCase();

        if (
          ['vscode', 'intellij', 'word', 'excel', 'docs', 'notion'].some((k) =>
            lowerAppName.includes(k)
          )
        ) {
          category = 'productive';
        } else if (
          ['instagram', 'facebook', 'twitter', 'tiktok', 'youtube', 'netflix'].some((k) =>
            lowerAppName.includes(k)
          )
        ) {
          category = 'non_productive';
        }

        const categoryStats = categoryBreakdown[category];
        if (categoryStats) {
          categoryStats.minutes += duration;
          categoryStats.sessions += 1;
        }

        if (!appBreakdown[appName]) {
          appBreakdown[appName] = { minutes: 0, sessions: 0, category };
        }
        appBreakdown[appName].minutes += duration;
        appBreakdown[appName].sessions += 1;
      }

      res.status(200).json({
        device_id: deviceId,
        period: {
          start_date: startDate.toISOString(),
          end_date: endDate.toISOString(),
        },
        category_breakdown: categoryBreakdown,
        app_breakdown: appBreakdown,
      });
    } catch (error) {
      res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: 'Failed to get quality breakdown',
      });
    }

    return;
  })
);

export default router;

/**
 * ByeBut Backend - Screen Time Routes
 *
 * Endpoints for tracking and reporting screen time on child devices.
 * Device agents report screen time sessions, parents can view daily summaries and history.
 *
 * Endpoints:
 *   POST   /api/screen-time/session                - Report a screen time session
 *   GET    /api/screen-time/{device_id}/today      - Get today's screen time for a device
 *   GET    /api/screen-time/{device_id}/history    - Get screen time history for a device
 *   GET    /api/screen-time/{device_id}/summary    - Get daily summary for a device
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.ts';
import { asyncHandler, NotFoundError, UnauthorizedError } from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import { logger } from '../services/logger.js';

const router = express.Router();

/**
 * POST /api/screen-time/session
 * Report a screen time session from a device agent.
 * Requires device authentication (device token).
 * 
 * Body: {
 *   device_id: string,
 *   start_time: string (ISO 8601),
 *   end_time: string (ISO 8601),
 *   duration_minutes: number,
 *   active_window?: string,
 *   app_name?: string
 * }
 */
router.post(
  '/session',
  requireDeviceAuth,
  validateBody([
    rules.string('device_id', true, 1, 255),
    rules.string('start_time', true),
    rules.string('end_time', true),
    rules.number('duration_minutes', true, 1),
    rules.string('active_window', false, 0, 255),
    rules.string('app_name', false, 0, 100),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const device = req.device as any;
    const { device_id, start_time, end_time, duration_minutes, active_window, app_name } = req.body;

    // Verify device_id matches JWT claim
    if (device.device_id !== device_id) {
      throw new UnauthorizedError('Device ID mismatch');
    }

    // Get child device ID from device_id
    const { data: childDevice, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('id')
      .eq('device_id', device_id)
      .single();

    if (deviceError || !childDevice) {
      logger.error('[ScreenTime] Child device not found', deviceError, { device_id });
      throw new NotFoundError('Child device not found');
    }

    // Insert screen time session
    const { data: session, error: sessionError } = await supabaseAdmin
      .from('screen_time_sessions')
      .insert({
        child_device_id: childDevice.id,
        start_time: new Date(start_time).toISOString(),
        end_time: new Date(end_time).toISOString(),
        duration_minutes,
        active_window: active_window || null,
        app_name: app_name || null,
      })
      .select()
      .single();

    if (sessionError) {
      logger.error('[ScreenTime] Failed to insert session', sessionError, { device_id });
      throw new Error('Failed to record screen time session');
    }

    logger.info('[ScreenTime] Session recorded', {
      device_id,
      duration_minutes,
      app_name,
    });

    res.status(201).json({
      success: true,
      session_id: session.id,
      message: 'Screen time session recorded successfully',
    });
  })
);

/**
 * GET /api/screen-time/:device_id/today
 * Get today's screen time for a specific device.
 * Requires parent authentication.
 */
router.get(
  '/:device_id/today',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { device_id } = req.params;
    const user = req.user as any;
    const today = new Date().toISOString().split('T')[0];

    // Get child device ID and verify ownership
    const { data: childDevice, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('id, parent_user_id')
      .eq('device_id', device_id)
      .single();

    if (deviceError || !childDevice) {
      throw new NotFoundError('Child device not found');
    }

    // Verify ownership
    if (childDevice.parent_user_id !== user.id) {
      throw new UnauthorizedError('You do not have permission to view this device');
    }

    // Get today's screen time summary
    const { data: summary, error: summaryError } = await supabaseAdmin
      .from('screen_time_daily_summary')
      .select('*')
      .eq('child_device_id', childDevice.id)
      .eq('date', today)
      .single();

    if (summaryError && summaryError.code !== 'PGRST116') {
      logger.error('[ScreenTime] Failed to fetch daily summary', summaryError);
      throw new Error('Failed to fetch screen time data');
    }

    // Get today's sessions
    const { data: sessions, error: sessionsError } = await supabaseAdmin
      .from('screen_time_sessions')
      .select('*')
      .eq('child_device_id', childDevice.id)
      .gte('start_time', today)
      .order('start_time', { ascending: true });

    if (sessionsError) {
      logger.error('[ScreenTime] Failed to fetch sessions', sessionsError);
      throw new Error('Failed to fetch screen time sessions');
    }

    res.status(200).json({
      date: today,
      total_minutes: summary?.total_minutes || 0,
      session_count: summary?.session_count || 0,
      daily_limit_minutes: summary?.daily_limit_minutes || null,
      limit_exceeded: summary?.limit_exceeded || false,
      sessions: sessions || [],
    });
  })
);

/**
 * GET /api/screen-time/:device_id/history
 * Get screen time history for a specific device.
 * Requires parent authentication.
 * 
 * Query params:
 *   days: number (default: 7) - Number of days to fetch
 */
router.get(
  '/:device_id/history',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { device_id } = req.params;
    const user = req.user as any;
    const days = parseInt(req.query.days as string) || 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString().split('T')[0];

    // Get child device ID and verify ownership
    const { data: childDevice, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('id, parent_user_id')
      .eq('device_id', device_id)
      .single();

    if (deviceError || !childDevice) {
      throw new NotFoundError('Child device not found');
    }

    // Verify ownership
    if (childDevice.parent_user_id !== user.id) {
      throw new UnauthorizedError('You do not have permission to view this device');
    }

    // Get daily summaries for the specified period
    const { data: summaries, error: summariesError } = await supabaseAdmin
      .from('screen_time_daily_summary')
      .select('*')
      .eq('child_device_id', childDevice.id)
      .gte('date', startDateStr)
      .order('date', { ascending: false });

    if (summariesError) {
      logger.error('[ScreenTime] Failed to fetch history', summariesError);
      throw new Error('Failed to fetch screen time history');
    }

    // Calculate statistics
    const totalMinutes = summaries?.reduce((sum, s) => sum + (s.total_minutes || 0), 0) || 0;
    const avgMinutesPerDay = summaries?.length > 0 ? Math.round(totalMinutes / summaries.length) : 0;
    const limitExceededDays = summaries?.filter(s => s.limit_exceeded).length || 0;

    res.status(200).json({
      device_id,
      period: {
        start_date: startDateStr,
        end_date: new Date().toISOString().split('T')[0],
        days,
      },
      statistics: {
        total_minutes: totalMinutes,
        avg_minutes_per_day: avgMinutesPerDay,
        limit_exceeded_days: limitExceededDays,
        total_sessions: summaries?.reduce((sum, s) => sum + (s.session_count || 0), 0) || 0,
      },
      daily_data: summaries || [],
    });
  })
);

/**
 * GET /api/screen-time/:device_id/summary
 * Get daily summary for a specific device on a specific date.
 * Requires parent authentication.
 * 
 * Query params:
 *   date: string (ISO 8601 date, default: today)
 */
router.get(
  '/:device_id/summary',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { device_id } = req.params;
    const user = req.user as any;
    const date = (req.query.date as string) || new Date().toISOString().split('T')[0];

    // Get child device ID and verify ownership
    const { data: childDevice, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('id, parent_user_id')
      .eq('device_id', device_id)
      .single();

    if (deviceError || !childDevice) {
      throw new NotFoundError('Child device not found');
    }

    // Verify ownership
    if (childDevice.parent_user_id !== user.id) {
      throw new UnauthorizedError('You do not have permission to view this device');
    }

    // Get daily summary
    const { data: summary, error: summaryError } = await supabaseAdmin
      .from('screen_time_daily_summary')
      .select('*')
      .eq('child_device_id', childDevice.id)
      .eq('date', date)
      .single();

    if (summaryError && summaryError.code !== 'PGRST116') {
      logger.error('[ScreenTime] Failed to fetch summary', summaryError);
      throw new Error('Failed to fetch screen time summary');
    }

    // Get sessions for the day
    const { data: sessions, error: sessionsError } = await supabaseAdmin
      .from('screen_time_sessions')
      .select('*')
      .eq('child_device_id', childDevice.id)
      .gte('start_time', date)
      .lt('start_time', new Date(new Date(date).getTime() + 24 * 60 * 60 * 1000).toISOString())
      .order('start_time', { ascending: true });

    if (sessionsError) {
      logger.error('[ScreenTime] Failed to fetch sessions', sessionsError);
      throw new Error('Failed to fetch screen time sessions');
    }

    res.status(200).json({
      date,
      total_minutes: summary?.total_minutes || 0,
      session_count: summary?.session_count || 0,
      daily_limit_minutes: summary?.daily_limit_minutes || null,
      limit_exceeded: summary?.limit_exceeded || false,
      sessions: sessions || [],
    });
  })
);

export default router;

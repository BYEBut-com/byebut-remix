/**
 * Curfew Engine Routes
 *
 * Endpoints:
 *   GET  /api/curfew/rules              - Get curfew rules for user
 *   POST /api/curfew/rules              - Create curfew rule
 *   PUT  /api/curfew/rules/:id          - Update curfew rule
 *   DELETE /api/curfew/rules/:id        - Delete curfew rule
 *   POST /api/curfew/overrides          - Create temporary override
 *   GET  /api/curfew/overrides          - Get active overrides
 *   DELETE /api/curfew/overrides/:id    - Cancel override
 *   GET  /api/curfew/status/:deviceId   - Get curfew status for device
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { auditLog, extractIp } from '../services/auditLogger.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/curfew/rules
 * Get all curfew rules for the current user
 */
router.get(
  '/rules',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const { data: rules, error } = await supabaseAdmin
        .from('curfew_rules')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      }

      res.status(200).json({
        rules: rules || [],
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch curfew rules' });
    }

    return;
  })
);

/**
 * POST /api/curfew/rules
 * Create a new curfew rule
 * Body: { deviceId, dayOfWeek, startTime, endTime, timezone }
 */
router.post(
  '/rules',
  validateBody([
    rules.string('deviceId', true, 1, 255),
    rules.enum(
      'dayOfWeek',
      ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
      true
    ),
    rules.string('startTime', true, 5, 5), // HH:MM format
    rules.string('endTime', true, 5, 5), // HH:MM format
    rules.string('timezone', false, 1, 50),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { deviceId, dayOfWeek, startTime, endTime, timezone } = req.body;

    try {
      // Verify device ownership
      const { data: device } = await supabaseAdmin
        .from('devices_unified')
        .select('id')
        .eq('id', deviceId)
        .eq('owner_id', userId)
        .single();

      if (!device) {
        return res
          .status(404)
          .json({ error: 'DEVICE_NOT_FOUND', message: 'Device not found or not owned by user' });
      }

      const { data: rule, error } = await supabaseAdmin
        .from('curfew_rules')
        .insert({
          user_id: userId,
          device_id: deviceId,
          day_of_week: dayOfWeek,
          start_time: startTime,
          end_time: endTime,
          timezone: timezone || 'America/Montevideo',
          is_active: true,
        })
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'curfew_rule_created',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { deviceId, dayOfWeek, startTime, endTime },
      });

      res.status(201).json({
        message: 'Curfew rule created successfully',
        rule,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create curfew rule' });
    }

    return;
  })
);

/**
 * PUT /api/curfew/rules/:id
 * Update a curfew rule
 */
router.put(
  '/rules/:id',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.string('startTime', false, 5, 5),
    rules.string('endTime', false, 5, 5),
    rules.string('timezone', false, 1, 50),
    rules.boolean('isActive', false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    const { startTime, endTime, timezone, isActive } = req.body;

    try {
      // Verify rule ownership
      const { data: existingRule } = await supabaseAdmin
        .from('curfew_rules')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .single();

      if (!existingRule) {
        return res.status(404).json({ error: 'RULE_NOT_FOUND', message: 'Curfew rule not found' });
      }

      const updateData: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      if (startTime !== undefined) updateData.start_time = startTime;
      if (endTime !== undefined) updateData.end_time = endTime;
      if (timezone !== undefined) updateData.timezone = timezone;
      if (isActive !== undefined) updateData.is_active = isActive;

      const { data: rule, error } = await supabaseAdmin
        .from('curfew_rules')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'curfew_rule_updated',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { ruleId: id },
      });

      res.status(200).json({
        message: 'Curfew rule updated successfully',
        rule,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update curfew rule' });
    }

    return;
  })
);

/**
 * DELETE /api/curfew/rules/:id
 * Delete a curfew rule
 */
router.delete(
  '/rules/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      // Verify rule ownership
      const { data: existingRule } = await supabaseAdmin
        .from('curfew_rules')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .single();

      if (!existingRule) {
        return res.status(404).json({ error: 'RULE_NOT_FOUND', message: 'Curfew rule not found' });
      }

      const { error } = await supabaseAdmin.from('curfew_rules').delete().eq('id', id);

      if (error) {
        return res.status(400).json({ error: 'DELETE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'curfew_rule_deleted',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { ruleId: id },
      });

      res.status(200).json({
        message: 'Curfew rule deleted successfully',
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to delete curfew rule' });
    }

    return;
  })
);

/**
 * POST /api/curfew/overrides
 * Create a temporary curfew override
 * Body: { deviceId, reason, expiresAt }
 */
router.post(
  '/overrides',
  validateBody([
    rules.string('deviceId', true, 1, 255),
    rules.string('reason', true, 1, 255),
    rules.string('expiresAt', true, 20, 50), // ISO datetime string
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { deviceId, reason, expiresAt } = req.body;

    try {
      // Verify device ownership
      const { data: device } = await supabaseAdmin
        .from('devices_unified')
        .select('id')
        .eq('id', deviceId)
        .eq('owner_id', userId)
        .single();

      if (!device) {
        return res
          .status(404)
          .json({ error: 'DEVICE_NOT_FOUND', message: 'Device not found or not owned by user' });
      }

      const { data: override, error } = await supabaseAdmin
        .from('curfew_overrides')
        .insert({
          user_id: userId,
          device_id: deviceId,
          reason,
          expires_at: expiresAt,
          is_active: true,
        })
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'curfew_override_created',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { deviceId, reason, expiresAt },
      });

      res.status(201).json({
        message: 'Curfew override created successfully',
        override,
      });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to create curfew override' });
    }

    return;
  })
);

/**
 * GET /api/curfew/overrides
 * Get active curfew overrides for the current user
 */
router.get(
  '/overrides',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const { data: overrides, error } = await supabaseAdmin
        .from('curfew_overrides')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });

      if (error) {
        return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      }

      res.status(200).json({
        overrides: overrides || [],
      });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch curfew overrides' });
    }

    return;
  })
);

/**
 * DELETE /api/curfew/overrides/:id
 * Cancel a curfew override
 */
router.delete(
  '/overrides/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      // Verify override ownership
      const { data: existingOverride } = await supabaseAdmin
        .from('curfew_overrides')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .single();

      if (!existingOverride) {
        return res
          .status(404)
          .json({ error: 'OVERRIDE_NOT_FOUND', message: 'Curfew override not found' });
      }

      const { error } = await supabaseAdmin
        .from('curfew_overrides')
        .update({ is_active: false })
        .eq('id', id);

      if (error) {
        return res.status(400).json({ error: 'CANCEL_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'curfew_override_cancelled',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { overrideId: id },
      });

      res.status(200).json({
        message: 'Curfew override cancelled successfully',
      });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to cancel curfew override' });
    }

    return;
  })
);

/**
 * GET /api/curfew/status/:deviceId
 * Get current curfew status for a specific device
 */
router.get(
  '/status/:deviceId',
  validateParams([rules.string('deviceId', true, 1, 255)]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { deviceId } = req.params as Record<string, string>;

    try {
      // Verify device ownership
      const { data: device } = await supabaseAdmin
        .from('devices_unified')
        .select('id')
        .eq('id', deviceId)
        .eq('owner_id', userId)
        .single();

      if (!device) {
        return res
          .status(404)
          .json({ error: 'DEVICE_NOT_FOUND', message: 'Device not found or not owned by user' });
      }

      // Get current day of week
      const now = new Date();
      const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const currentDay = days[now.getDay()];

      // Get active curfew rules for this device and day
      const { data: rules } = await supabaseAdmin
        .from('curfew_rules')
        .select('*')
        .eq('device_id', deviceId)
        .eq('day_of_week', currentDay)
        .eq('is_active', true);

      // Get active overrides
      const { data: overrides } = await supabaseAdmin
        .from('curfew_overrides')
        .select('*')
        .eq('device_id', deviceId)
        .eq('is_active', true)
        .gt('expires_at', new Date().toISOString());

      const currentTime = now.getHours() * 60 + now.getMinutes();
      let inCurfew = false;
      let nextCurfewStart = null;
      let nextCurfewEnd = null;

      if (rules && rules.length > 0) {
        // Check if current time is within any curfew window
        for (const rule of rules) {
          const [startH, startM] = rule.start_time.split(':').map(Number);
          const [endH, endM] = rule.end_time.split(':').map(Number);
          const startMinutes = startH * 60 + startM;
          const endMinutes = endH * 60 + endM;

          if (currentTime >= startMinutes && currentTime <= endMinutes) {
            inCurfew = true;
            nextCurfewEnd = rule.end_time;
          } else if (currentTime < startMinutes) {
            if (
              !nextCurfewStart ||
              startMinutes <
                parseInt(nextCurfewStart.split(':')[0]) * 60 +
                  parseInt(nextCurfewStart.split(':')[1])
            ) {
              nextCurfewStart = rule.start_time;
            }
          }
        }
      }

      // Check if override is active
      const overrideActive = overrides && overrides.length > 0;

      res.status(200).json({
        deviceId,
        currentDay,
        currentTime: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        inCurfew: inCurfew && !overrideActive,
        overrideActive,
        nextCurfewStart,
        nextCurfewEnd,
        rules: rules || [],
        activeOverrides: overrides || [],
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get curfew status' });
    }

    return;
  })
);

export default router;

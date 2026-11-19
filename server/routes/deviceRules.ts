/**
 * Device Rules Routes
 *
 * Endpoints for managing device rules (FASE 5 - Advanced Family Management)
 *
 * Endpoints:
 *   GET    /api/device-rules/:deviceId    - List rules for a device
 *   POST   /api/device-rules              - Create new device rule
 *   GET    /api/device-rules/:id          - Get rule details
 *   PUT    /api/device-rules/:id          - Update rule
 *   DELETE /api/device-rules/:id          - Delete rule
 *   POST   /api/device-rules/:id/activate - Activate rule
 *   POST   /api/device-rules/:id/deactivate - Deactivate rule
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { getWebSocketServer } from '../services/websocketServer.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/device-rules/:deviceId
 * List device rules for a specific device
 */
router.get(
  '/:deviceId',
  validateParams([rules.string('deviceId', true, 1, 255)]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { deviceId } = req.params as Record<string, string>;

    try {
      // Verify device ownership
      const { data: device } = await supabaseAdmin
        .from('child_devices')
        .select('id')
        .eq('id', deviceId)
        .eq('parent_user_id', userId)
        .single();

      if (!device) {
        return res
          .status(404)
          .json({ error: 'DEVICE_NOT_FOUND', message: 'Device not found or not owned by user' });
      }

      const { data: rules, error } = await supabaseAdmin
        .from('device_rules')
        .select('*')
        .eq('child_device_id', deviceId)
        .order('priority', { ascending: false });

      if (error) {
        return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      }

      res.status(200).json({
        rules: rules || [],
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch device rules' });
    }

    return;
  })
);

/**
 * POST /api/device-rules
 * Create a new device rule
 */
router.post(
  '/',
  validateBody([
    rules.string('child_device_id', true, 1, 255),
    rules.enum(
      'rule_type',
      [
        'screen_time_limit',
        'app_category_block',
        'website_filter',
        'time_based_restriction',
        'content_filtering',
      ],
      true
    ),
    rules.number('priority', false, 1, 100),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { child_device_id, rule_type, rule_config, priority, schedule, exceptions } = req.body;

    try {
      // Verify device ownership
      const { data: device } = await supabaseAdmin
        .from('child_devices')
        .select('id')
        .eq('id', child_device_id)
        .eq('parent_user_id', userId)
        .single();

      if (!device) {
        return res
          .status(404)
          .json({ error: 'DEVICE_NOT_FOUND', message: 'Device not found or not owned by user' });
      }

      const { data: rule, error } = await supabaseAdmin
        .from('device_rules')
        .insert({
          child_device_id,
          rule_type,
          rule_config: rule_config || {},
          priority: priority || 50,
          schedule: schedule || {
            days_of_week: [
              'monday',
              'tuesday',
              'wednesday',
              'thursday',
              'friday',
              'saturday',
              'sunday',
            ],
            start_time: '00:00',
            end_time: '23:59',
            timezone: 'America/Montevideo',
          },
          exceptions: exceptions || [],
          is_active: true,
          is_enforced: true,
        })
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'device_rule_created',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { child_device_id, rule_type },
      });

      // Notificación instantánea vía WebSocket para sync inmediato de políticas
      try {
        const wsServer = getWebSocketServer();
        if (wsServer) {
          wsServer.sendToUser(userId, {
            type: 'device_policy_update',
            data: {
              childDeviceId: child_device_id,
              action:
                rule_type === 'curfew'
                  ? 'bedtime_mode'
                  : rule_type === 'screen_time_limit'
                    ? 'screen_time_limit'
                    : 'policy_updated',
              rule,
              timestamp: new Date().toISOString(),
            },
          });
        }
      } catch (wsErr) {
        logger.warn('[DeviceRules] Failed to send WS notification on rule creation', {
          error: wsErr,
        });
      }

      res.status(201).json({
        message: 'Device rule created successfully',
        rule,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create device rule' });
    }

    return;
  })
);

/**
 * PUT /api/device-rules/:id
 * Update device rule
 */
router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.object('rule_config', false),
    rules.number('priority', false, 1, 100),
    rules.boolean('is_active', false),
    rules.boolean('is_enforced', false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    const { rule_config, priority, schedule, exceptions, is_active, is_enforced } = req.body;

    try {
      // Get existing rule
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from('device_rules')
        .select('*')
        .eq('id', id)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'RULE_NOT_FOUND', message: 'Device rule not found' });
      }

      // Verify user owns the device
      const { data: device, error: deviceError } = await supabaseAdmin
        .from('child_devices')
        .select('id')
        .eq('id', existing.child_device_id)
        .eq('parent_user_id', userId)
        .single();

      if (deviceError || !device) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      }

      // Update rule
      const updateData: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      if (rule_config !== undefined) updateData.rule_config = rule_config;
      if (priority !== undefined) updateData.priority = priority;
      if (schedule !== undefined) updateData.schedule = schedule;
      if (exceptions !== undefined) updateData.exceptions = exceptions;
      if (is_active !== undefined) updateData.is_active = is_active;
      if (is_enforced !== undefined) updateData.is_enforced = is_enforced;

      const { data: rule, error } = await supabaseAdmin
        .from('device_rules')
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
        eventType: 'device_rule_updated',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { ruleId: id },
      });

      res.status(200).json({
        message: 'Device rule updated successfully',
        rule,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update device rule' });
    }

    return;
  })
);

/**
 * DELETE /api/device-rules/:id
 * Delete device rule
 */
router.delete(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      // Get existing rule
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from('device_rules')
        .select('*')
        .eq('id', id)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'RULE_NOT_FOUND', message: 'Device rule not found' });
      }

      // Verify user owns the device
      const { data: device, error: deviceError } = await supabaseAdmin
        .from('child_devices')
        .select('id')
        .eq('id', existing.child_device_id)
        .eq('parent_user_id', userId)
        .single();

      if (deviceError || !device) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      }

      const { error } = await supabaseAdmin.from('device_rules').delete().eq('id', id);

      if (error) {
        return res.status(400).json({ error: 'DELETE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'device_rule_deleted',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { ruleId: id },
      });

      res.status(200).json({
        message: 'Device rule deleted successfully',
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to delete device rule' });
    }

    return;
  })
);

/**
 * POST /api/device-rules/:id/activate
 * Activate device rule
 */
router.post(
  '/:id/activate',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      // Get existing rule
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from('device_rules')
        .select('*')
        .eq('id', id)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'RULE_NOT_FOUND', message: 'Device rule not found' });
      }

      // Verify user owns the device
      const { data: device, error: deviceError } = await supabaseAdmin
        .from('child_devices')
        .select('id')
        .eq('id', existing.child_device_id)
        .eq('parent_user_id', userId)
        .single();

      if (deviceError || !device) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      }

      const { data: rule, error } = await supabaseAdmin
        .from('device_rules')
        .update({ is_active: true, is_enforced: true, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'ACTIVATE_FAILED', message: error.message });
      }

      res.status(200).json({
        message: 'Device rule activated successfully',
        rule,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to activate device rule' });
    }

    return;
  })
);

/**
 * POST /api/device-rules/:id/deactivate
 * Deactivate device rule
 */
router.post(
  '/:id/deactivate',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      // Get existing rule
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from('device_rules')
        .select('*')
        .eq('id', id)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'RULE_NOT_FOUND', message: 'Device rule not found' });
      }

      // Verify user owns the device
      const { data: device, error: deviceError } = await supabaseAdmin
        .from('child_devices')
        .select('id')
        .eq('id', existing.child_device_id)
        .eq('parent_user_id', userId)
        .single();

      if (deviceError || !device) {
        return res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      }

      const { data: rule, error } = await supabaseAdmin
        .from('device_rules')
        .update({ is_active: false, is_enforced: false, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'DEACTIVATE_FAILED', message: error.message });
      }

      res.status(200).json({
        message: 'Device rule deactivated successfully',
        rule,
      });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to deactivate device rule' });
    }

    return;
  })
);

export default router;

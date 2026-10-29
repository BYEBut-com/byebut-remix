/**
 * ByeBut Backend - Enforcement Schedules Routes
 *
 * Configurable enforcement schedules for child devices.
 * All routes require authentication.
 *
 * Endpoints:
 *   GET    /api/schedules/:deviceId          - List schedules for device
 *   POST   /api/schedules                   - Create schedule
 *   PUT    /api/schedules/:id               - Update schedule
 *   DELETE /api/schedules/:id               - Delete schedule
 *   POST   /api/schedules/:id/activate      - Activate schedule
 *   POST   /api/schedules/:id/deactivate    - Deactivate schedule
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/schedules/:deviceId
 * List enforcement schedules for a device
 */
router.get('/:deviceId', async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.params;
    const userId = req.user!.id;

    // Verify user owns this device
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', deviceId)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Device not found' });
      return;
    }

    const { data: schedules, error } = await supabaseAdmin
      .from('enforcement_schedules')
      .select('*')
      .eq('child_device_id', deviceId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[Schedules] Fetch error:', error);
      res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ schedules: schedules || [] });
  } catch (error) {
    console.error('[Schedules] Get schedules error:', error);
    logger.error('Schedules fetch failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get schedules' });
  }
});

/**
 * POST /api/schedules
 * Create enforcement schedule
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const {
      child_device_id,
      name,
      schedule_type,
      start_time,
      end_time,
      days_of_week,
      enforcement_action,
      timezone = 'UTC',
      exceptions = [],
    } = req.body || {};

    const userId = req.user!.id;

    // Validate required fields
    if (
      !child_device_id ||
      !name ||
      !schedule_type ||
      !start_time ||
      !end_time ||
      !enforcement_action
    ) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Missing required fields' });
      return;
    }

    // Verify user owns this device
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', child_device_id)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Device not found' });
      return;
    }

    const { data: schedule, error } = await supabaseAdmin
      .from('enforcement_schedules')
      .insert({
        child_device_id,
        name,
        schedule_type,
        start_time,
        end_time,
        days_of_week,
        enforcement_action,
        timezone,
        exceptions,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      console.error('[Schedules] Create error:', error);
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    logger.info('Enforcement schedule created', {
      scheduleId: schedule.id,
      deviceId: child_device_id,
      userId,
    });

    res.status(201).json({ schedule });
  } catch (error) {
    console.error('[Schedules] Create schedule error:', error);
    logger.error('Schedule creation failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create schedule' });
  }
});

/**
 * PUT /api/schedules/:id
 * Update enforcement schedule
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};
    const userId = req.user!.id;

    // Get existing schedule
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('enforcement_schedules')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Schedule not found' });
      return;
    }

    // Verify user owns the device
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', existing.child_device_id)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    // Update schedule
    const { data: schedule, error } = await supabaseAdmin
      .from('enforcement_schedules')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('[Schedules] Update error:', error);
      res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
      return;
    }

    logger.info('Enforcement schedule updated', { scheduleId: id, userId });

    res.status(200).json({ schedule });
  } catch (error) {
    console.error('[Schedules] Update schedule error:', error);
    logger.error('Schedule update failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update schedule' });
  }
});

/**
 * DELETE /api/schedules/:id
 * Delete enforcement schedule
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Get existing schedule
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('enforcement_schedules')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Schedule not found' });
      return;
    }

    // Verify user owns the device
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', existing.child_device_id)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    const { error } = await supabaseAdmin.from('enforcement_schedules').delete().eq('id', id);

    if (error) {
      console.error('[Schedules] Delete error:', error);
      res.status(400).json({ error: 'DELETE_FAILED', message: error.message });
      return;
    }

    logger.info('Enforcement schedule deleted', { scheduleId: id, userId });

    res.status(200).json({ message: 'Schedule deleted successfully' });
  } catch (error) {
    console.error('[Schedules] Delete schedule error:', error);
    logger.error('Schedule deletion failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to delete schedule' });
  }
});

/**
 * POST /api/schedules/:id/activate
 * Activate schedule
 */
router.post('/:id/activate', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Get existing schedule
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('enforcement_schedules')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Schedule not found' });
      return;
    }

    // Verify user owns the device
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', existing.child_device_id)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    const { data: schedule, error } = await supabaseAdmin
      .from('enforcement_schedules')
      .update({ is_active: true })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('[Schedules] Activate error:', error);
      res.status(400).json({ error: 'ACTIVATE_FAILED', message: error.message });
      return;
    }

    logger.info('Enforcement schedule activated', { scheduleId: id, userId });

    res.status(200).json({ schedule });
  } catch (error) {
    console.error('[Schedules] Activate schedule error:', error);
    logger.error('Schedule activation failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to activate schedule' });
  }
});

/**
 * POST /api/schedules/:id/deactivate
 * Deactivate schedule
 */
router.post('/:id/deactivate', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Get existing schedule
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('enforcement_schedules')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Schedule not found' });
      return;
    }

    // Verify user owns the device
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', existing.child_device_id)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    const { data: schedule, error } = await supabaseAdmin
      .from('enforcement_schedules')
      .update({ is_active: false })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('[Schedules] Deactivate error:', error);
      res.status(400).json({ error: 'DEACTIVATE_FAILED', message: error.message });
      return;
    }

    logger.info('Enforcement schedule deactivated', { scheduleId: id, userId });

    res.status(200).json({ schedule });
  } catch (error) {
    console.error('[Schedules] Deactivate schedule error:', error);
    logger.error('Schedule deactivation failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to deactivate schedule' });
  }
});

export default router;

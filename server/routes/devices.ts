/**
 * ⚠️ DEPRECATED - LEGACY ROUTES
 * 
 * This file is DEPRECATED. Use devices-unified.ts instead.
 * 
 * MIGRATION GUIDE:
 *   - OLD: POST /api/devices/register
 *   - NEW: POST /api/v1/devices/register
 * 
 * Family device registration and management with proper architecture.
 * Uses service layer for business logic and repository for data access.
 * All routes require authentication.
 *
 * Endpoints:
 *   POST /api/devices/register              - Register a new device
 *   GET  /api/devices                       - List user's devices
 *   GET  /api/devices/:id                    - Get device details
 *   PUT  /api/devices/:id                    - Update device
 *   POST /api/devices/:id/pause              - Pause device (parent action)
 *   POST /api/devices/:id/resume             - Resume paused device
 *   DELETE /api/devices/:id                  - Unregister device
 *   GET  /api/devices/:id/enforcement-status - Get enforcement state for device
 *   POST /api/devices/generate-pairing-code - Generate QR code for device pairing
 *   POST /api/devices/complete-pairing      - Complete device pairing with code
 *   POST /api/devices/:id/heartbeat          - Device heartbeat endpoint
 *   POST /api/devices/:id/status-report     - Device status report
 *   POST /api/devices/:id/commands          - Create command for device
 *   GET  /api/devices/:id/commands          - List device commands
 *   POST /api/devices/commands/:id/ack      - Acknowledge command execution
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import { deviceService } from '../services/deviceService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import crypto from 'crypto';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * POST /api/devices/register
 * Register a new device for the family
 */
router.post(
  '/register',
  validateBody([
    rules.string('device_id', true, 1, 255),
    rules.string('device_name', false, 1, 100),
    rules.enum('device_type', ['android', 'ios', 'web', 'desktop'], false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { device_id, device_name, device_type } = req.body;
    const userId = req.user!.id;

    const result = await deviceService.registerDevice(userId, {
      device_id,
      device_name,
      device_type,
    });

    const statusCode = (result as any).message === 'Device updated' ? 200 : 201;
    res.status(statusCode).json(result);
  })
);

/**
 * GET /api/devices
 * List all devices for the current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const result = await deviceService.listDevices(userId);
    res.json(result);
  })
);

/**
 * GET /api/devices/:id
 * Get device by ID
 */
router.get(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const userId = req.user!.id;
    const result = await deviceService.getDevice(userId, id);
    res.json(result);
  })
);

/**
 * PUT /api/devices/:id
 * Update device info
 */
router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.string('device_name', false, 1, 100),
    rules.enum('device_type', ['android', 'ios', 'web', 'desktop'], false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const userId = req.user!.id;
    const { device_name, device_type, is_active } = req.body;
    const result = await deviceService.updateDevice(userId, id, {
      device_name,
      device_type,
      is_active,
    });
    res.json(result);
  })
);

/**
 * POST /api/devices/:id/pause
 * Pause a device (parent-initiated internet pause)
 */
router.post(
  '/:id/pause',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const userId = req.user!.id;
    const result = await deviceService.pauseDevice(userId, id);
    res.json(result);
  })
);

/**
 * POST /api/devices/:id/resume
 * Resume a paused device
 */
router.post(
  '/:id/resume',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const userId = req.user!.id;
    const result = await deviceService.resumeDevice(userId, id);
    res.json(result);
  })
);

/**
 * DELETE /api/devices/:id
 * Unregister device
 */
router.delete(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const userId = req.user!.id;
    const result = await deviceService.unregisterDevice(userId, id);
    res.json(result);
  })
);

/**
 * GET /api/devices/:id/enforcement-status
 * Returns the current enforcement state for a device
 *
 * Response:
 *   is_paused      — device explicitly paused by parent
 *   curfew_active  — within a curfew window (based on curfew_rules if configured)
 *   until          — timestamp when the current enforcement ends (or null)
 *   enforcement_type — "signal_only" for now (no OS-level block)
 */
router.get(
  '/:id/enforcement-status',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const userId = req.user!.id;
    const result = await deviceService.getEnforcementStatus(userId, id);
    res.json(result);
  })
);

/**
 * POST /api/devices/generate-pairing-code
 * Generate a QR code for device pairing
 * Body: { device_name?, device_type? }
 */
router.post(
  '/generate-pairing-code',
  validateBody([
    rules.string('device_name', false, 1, 100),
    rules.enum('device_type', ['android', 'ios', 'web', 'desktop'], false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { device_name, device_type } = req.body;

    // Generate a unique pairing code
    const pairingCode = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

    // Store pairing code in database (using verification_codes table)
    // This is a temporary solution - ideally would have a dedicated pairing_codes table
    const { data: pairingData, error: pairingError } = await supabaseAdmin
      .from('verification_codes')
      .insert({
        email: `pairing-${pairingCode}@byebut.internal`,
        code: pairingCode,
        purpose: 'device_pairing',
        user_id: userId,
        expires_at: expiresAt,
        metadata: {
          device_name: device_name || 'New Device',
          device_type: device_type || 'android',
        },
      })
      .select()
      .single();

    if (pairingError) {
      res.status(400).json({ error: 'PAIRING_FAILED', message: pairingError.message });
      return;
    }

    // Generate QR code URL format
    const qrData = JSON.stringify({
      code: pairingCode,
      userId,
      expiresAt,
    });

    res.status(200).json({
      pairingCode,
      qrData,
      expiresAt,
      deviceName: device_name || 'New Device',
      deviceType: device_type || 'android',
      note: 'Scan this QR code with the ByeBut device app to complete pairing',
    });
  })
);

/**
 * POST /api/devices/complete-pairing
 * Complete device pairing with code
 * Body: { pairingCode, deviceId }
 */
router.post(
  '/complete-pairing',
  validateBody([
    rules.string('pairingCode', true, 32, 32),
    rules.string('deviceId', true, 1, 255),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { pairingCode, deviceId } = req.body;

    // Verify pairing code
    const { data: pairingData, error: pairingError } = await supabaseAdmin
      .from('verification_codes')
      .select('*')
      .eq('code', pairingCode)
      .eq('purpose', 'device_pairing')
      .eq('user_id', userId)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .single();

    if (pairingError || !pairingData) {
      res.status(400).json({ error: 'INVALID_CODE', message: 'Invalid or expired pairing code' });
      return;
    }

    // Extract device metadata from pairing code
    const deviceMetadata = pairingData.metadata as Record<string, any> || {};
    const device_name = deviceMetadata.device_name || 'Paired Device';
    const device_type = deviceMetadata.device_type || 'android';

    // Register the device
    const result = await deviceService.registerDevice(userId, {
      device_id: deviceId,
      device_name,
      device_type,
    });

    // Mark pairing code as used
    await supabaseAdmin
      .from('verification_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', pairingData.id);

    const statusCode = (result as any).message === 'Device updated' ? 200 : 201;
    res.status(statusCode).json({
      ...result,
      message: 'Device paired successfully',
    });
  })
);

/**
 * POST /api/devices/:id/heartbeat
 * Device heartbeat endpoint - called by device agent periodically
 * Body: { batteryLevel?, networkStatus?, appVersion? }
 */
router.post(
  '/:id/heartbeat',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const { batteryLevel, networkStatus, appVersion } = req.body;

    // Update device last_seen_at and status
    const { data: device, error: updateError } = await supabaseAdmin
      .from('devices_unified')
      .update({
        last_heartbeat: new Date().toISOString(),
        metadata: {
          battery_level: batteryLevel !== undefined ? batteryLevel : null,
          network_status: networkStatus || null,
          app_version: appVersion || null,
        },
        status: 'online',
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      res.status(400).json({ error: 'HEARTBEAT_FAILED', message: updateError.message });
      return;
    }

    // Check if device has pending commands
    const { data: commands } = await supabaseAdmin
      .from('device_commands')
      .select('*')
      .eq('device_id', id)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    res.status(200).json({
      message: 'Heartbeat received',
      device: {
        id: device.id,
        lastSeenAt: device.last_seen_at,
        isOnline: device.is_online,
      },
      pendingCommands: commands || [],
    });
  })
);

/**
 * POST /api/devices/:id/status-report
 * Detailed device status report from agent
 * Body: { status, batteryLevel, networkStatus, appVersion, uptime?, memoryUsage? }
 */
router.post(
  '/:id/status-report',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.enum('status', ['active', 'paused', 'error', 'offline'], true),
    rules.number('batteryLevel', false, 0, 100),
    rules.string('networkStatus', false, 1, 50),
    rules.string('appVersion', false, 1, 50),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const { status, batteryLevel, networkStatus, appVersion, uptime, memoryUsage } = req.body;

    // Update device with detailed status
    const { data: device, error: updateError } = await supabaseAdmin
      .from('devices_unified')
      .update({
        status: status === 'active' ? 'online' : 'offline',
        last_heartbeat: new Date().toISOString(),
        metadata: {
          battery_level: batteryLevel !== undefined ? batteryLevel : null,
          network_status: networkStatus || null,
          app_version: appVersion || null,
          uptime: uptime || null,
          memory_usage: memoryUsage || null,
        },
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      res.status(400).json({ error: 'STATUS_REPORT_FAILED', message: updateError.message });
      return;
    }

    res.status(200).json({
      message: 'Status report received',
      device: {
        id: device.id,
        status: device.status,
        lastSeenAt: device.last_seen_at,
        isOnline: device.is_online,
      },
    });
  })
);

/**
 * POST /api/devices/:id/commands
 * Create a command for device enforcement
 * Body: { commandType, parameters?, scheduledAt? }
 */
router.post(
  '/:id/commands',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.enum('commandType', ['pause', 'resume', 'block', 'unblock', 'update_schedule', 'force_sync'], true),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const userId = req.user!.id;
    const { commandType, parameters, scheduledAt } = req.body;

    // Verify device ownership
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('id', id)
      .eq('owner_id', userId)
      .single();

    if (deviceError || !device) {
      res.status(404).json({ error: 'DEVICE_NOT_FOUND', message: 'Device not found or not owned by user' });
      return;
    }

    // Create command
    const { data: command, error: commandError } = await supabaseAdmin
      .from('device_commands')
      .insert({
        device_id: id,
        command_type: commandType,
        parameters: parameters || {},
        scheduled_at: scheduledAt || null,
        status: 'pending',
        created_by: userId,
      })
      .select()
      .single();

    if (commandError) {
      res.status(400).json({ error: 'COMMAND_FAILED', message: commandError.message });
      return;
    }

    res.status(201).json({
      message: 'Command created successfully',
      command: {
        id: command.id,
        commandType: command.command_type,
        status: command.status,
        scheduledAt: command.scheduled_at,
        createdAt: command.created_at,
      },
    });
  })
);

/**
 * GET /api/devices/:id/commands
 * List device commands
 */
router.get(
  '/:id/commands',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const userId = req.user!.id;

    // Verify device ownership
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('id')
      .eq('id', id)
      .eq('owner_id', userId)
      .single();

    if (deviceError || !device) {
      res.status(404).json({ error: 'DEVICE_NOT_FOUND', message: 'Device not found or not owned by user' });
      return;
    }

    // Fetch commands
    const { data: commands, error: commandsError } = await supabaseAdmin
      .from('device_commands')
      .select('*')
      .eq('device_id', id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (commandsError) {
      res.status(400).json({ error: 'COMMANDS_FETCH_FAILED', message: commandsError.message });
      return;
    }

    res.status(200).json({
      commands: commands || [],
    });
  })
);

/**
 * POST /api/devices/commands/:id/ack
 * Acknowledge command execution (called by device agent)
 * Body: { success, result?, error? }
 */
router.post(
  '/commands/:id/ack',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.boolean('success', true),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as Record<string, string>;
    const { success, result, error: commandError } = req.body;

    // Update command status
    const { data: command, error: updateError } = await supabaseAdmin
      .from('device_commands')
      .update({
        status: success ? 'completed' : 'failed',
        executed_at: new Date().toISOString(),
        result: result || null,
        error: commandError || null,
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      res.status(400).json({ error: 'ACK_FAILED', message: updateError.message });
      return;
    }

    res.status(200).json({
      message: 'Command acknowledged',
      command: {
        id: command.id,
        status: command.status,
        executedAt: command.executed_at,
      },
    });
  })
);

export default router;

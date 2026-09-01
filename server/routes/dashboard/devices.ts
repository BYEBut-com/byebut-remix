/**
 * Devices API Routes
 * 
 * Endpoints for device management and heartbeat.
 * 
 * Task: 1.13 Create API route structure
 * Routes: 2.8 Device heartbeat (also uses device JWT)
 */

import { Router } from 'express';
import { verifyDeviceJWTMiddleware } from '../../lib/device-jwt';
import { logger } from '../../services/logger';

const router = Router();

// ============================================
// LIST DEVICES
// ============================================

/**
 * GET /api/dashboard/devices?account_id=:id
 * 
 * List all devices in account
 * 
 * Returns:
 * - Array of devices with status (online/offline), last_seen, device_type
 */
router.get('/', async (req, res) => {
  try {
    const accountId = req.query.account_id as string;
    const userId = (req as any).user?.id;

    if (!accountId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id query param is required',
      });
    }

    logger.debug(`Listing devices for account=${accountId}`);

    // TODO: Implement device listing
    // 1. Query devices_unified for this account
    // 2. Include status, last_seen, type
    // 3. Return devices array
    res.status(200).json({
      message: 'Device listing not yet implemented',
      todo: 'Implement in task 2.8',
      accountId,
      devices: [],
    });
  } catch (error) {
    logger.error('Device listing failed:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to list devices',
    });
  }
});

// ============================================
// GET DEVICE DETAILS
// ============================================

/**
 * GET /api/dashboard/devices/:device_id
 * 
 * Get device details
 * 
 * Returns:
 * - device_id, account_id, device_type, status
 * - last_seen, created_at, metadata
 * - screen_time (today, weekly)
 */
router.get('/:device_id', async (req, res) => {
  try {
    const deviceId = req.params.device_id;
    const userId = (req as any).user?.id;

    logger.debug(`Getting device=${deviceId}`);

    // TODO: Implement device details
    res.status(200).json({
      message: 'Device details not yet implemented',
      todo: 'Implement in task 2.8',
      deviceId,
    });
  } catch (error) {
    logger.error('Get device failed:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to get device details',
    });
  }
});

// ============================================
// UPDATE DEVICE
// ============================================

/**
 * PUT /api/dashboard/devices/:device_id
 * 
 * Update device (rename, assigned member, metadata)
 * 
 * Body:
 * - device_name: string (optional)
 * - assigned_member_id: UUID (optional)
 * - metadata: JSONB (optional)
 * 
 * Returns: Updated device
 */
router.put('/:device_id', async (req, res) => {
  try {
    const deviceId = req.params.device_id;
    const { device_name, assigned_member_id, metadata } = req.body;

    logger.debug(`Updating device=${deviceId}`);

    // TODO: Implement device update
    res.status(200).json({
      message: 'Device update not yet implemented',
      todo: 'Implement in task 2.8',
      deviceId,
    });
  } catch (error) {
    logger.error('Device update failed:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to update device',
    });
  }
});

// ============================================
// DELETE DEVICE
// ============================================

/**
 * DELETE /api/dashboard/devices/:device_id
 * 
 * Unregister device
 * 
 * Returns: Success message
 */
router.delete('/:device_id', async (req, res) => {
  try {
    const deviceId = req.params.device_id;

    logger.debug(`Deleting device=${deviceId}`);

    // TODO: Implement device deletion
    res.status(200).json({
      message: 'Device deletion not yet implemented',
      todo: 'Implement in task 2.8',
      deviceId,
    });
  } catch (error) {
    logger.error('Device deletion failed:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to delete device',
    });
  }
});

// ============================================
// DEVICE HEARTBEAT
// ============================================

/**
 * POST /api/dashboard/devices/heartbeat
 * 
 * Device sends heartbeat with telemetry data
 * 
 * Auth: Requires Device JWT in Authorization header
 * 
 * Body:
 * - screen_time_minutes: number
 * - battery_percent: number
 * - active_apps: string[]
 * - activity: string (current activity)
 * - carbon_activity: { type: string, duration_minutes: number } (optional)
 * 
 * Returns: Next heartbeat interval
 */
router.post('/heartbeat', verifyDeviceJWTMiddleware(), async (req, res) => {
  try {
    const deviceAuth = (req as any).deviceAuth;
    const { screen_time_minutes, battery_percent, active_apps, activity, carbon_activity } = req.body;

    logger.debug(`Heartbeat from device=${deviceAuth.device_id}`);

    // TODO: Implement device heartbeat
    // 1. Update devices_unified (last_seen, status=online)
    // 2. Buffer/store telemetry data
    // 3. Process carbon_activity if provided
    // 4. Return next heartbeat interval + any commands
    res.status(200).json({
      message: 'Device heartbeat not yet implemented',
      todo: 'Implement in task 2.8',
      deviceId: deviceAuth.device_id,
      nextHeartbeatSeconds: 60,
    });
  } catch (error) {
    logger.error('Device heartbeat failed:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to process device heartbeat',
    });
  }
});

export default router;

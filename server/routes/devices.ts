/**
 * ByeBut Backend - Devices Routes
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
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import { deviceService } from '../services/deviceService.js';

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

export default router;

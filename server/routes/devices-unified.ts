/**
 * ByeBut Backend - Devices Unified Routes
 * 
 * RESTful endpoints for unified device management (devices_unified table).
 * Replaces legacy /child-devices and /smart-tv routes.
 * 
 * Endpoints:
 * - POST /api/v1/devices/register - Register or update device (upsert)
 * - POST /api/v1/devices/heartbeat - Device heartbeat (update last_heartbeat)
 * - GET /api/v1/devices/list - List user's devices with filters
 * - GET /api/v1/devices/:device_id - Get single device by ID
 */

import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  DeviceRegistrationSchema,
  DeviceListQuerySchema,
} from '../schemas/device.js';
import {
  registerDevice,
  listUserDevices,
  getDeviceById,
  DeviceRegistrationError,
} from '../services/deviceRegistration.js';

const router = Router();

/**
 * POST /api/v1/devices/register
 * 
 * Register a new device or update existing device (upsert).
 * Requires authentication via JWT token.
 * 
 * Request body:
 * {
 *   device_id: string (required),
 *   device_type: 'laptop' | 'tv' | 'tablet' | 'phone' | 'other' (required),
 *   device_name?: string,
 *   storage_mode?: 'local' | 'cloud' | 'hybrid' (default: 'cloud'),
 *   metadata?: Record<string, any>,
 *   agent_version?: string,
 *   os_info?: string,
 *   hardware_info?: Record<string, any>,
 * }
 * 
 * Response:
 * - 201 Created: Device registered successfully (new device)
 * - 200 OK: Device updated successfully (existing device)
 * - 400 Bad Request: Validation error
 * - 401 Unauthorized: Missing or invalid JWT token
 * - 403 Forbidden: Attempting to register device for another user
 * - 409 Conflict: Device already registered to another user
 * - 500 Internal Server Error: Database error
 */
router.post('/register', requireAuth, async (req: Request, res: Response) => {
  try {
    // Validate request body with Zod
    const validationResult = DeviceRegistrationSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: validationResult.error.errors,
      });
      return;
    }

    const input = validationResult.data;
    const userId = req.user!.id; // Guaranteed by requireAuth middleware

    // Register device (service handles upsert logic)
    const device = await registerDevice(input, userId);

    // Determine if it's a new registration or update
    // (In practice, Supabase upsert doesn't distinguish, so we return 200)
    res.status(200).json({
      message: 'Device registered successfully',
      device,
    });
  } catch (error) {
    if (error instanceof DeviceRegistrationError) {
      res.status(error.statusCode).json({
        error: error.code,
        message: error.message,
      });
      return;
    }

    console.error('[POST /devices/register] Unexpected error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    });
  }
});

/**
 * POST /api/v1/devices/heartbeat
 * 
 * Device heartbeat - updates last_heartbeat timestamp.
 * Called periodically by device agents to signal they're still active.
 * 
 * Request body:
 * {
 *   device_id: string (required),
 *   status?: 'online' | 'offline' | 'locked' | 'suspended',
 *   battery_level?: number (0-100),
 *   metadata?: Record<string, any>,
 * }
 * 
 * Response:
 * - 200 OK: Heartbeat received and recorded
 * - 400 Bad Request: Validation error
 * - 401 Unauthorized: Missing or invalid JWT token
 * - 404 Not Found: Device not found or not owned by user
 * - 500 Internal Server Error: Database error
 */
router.post('/heartbeat', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { device_id, status, battery_level, metadata } = req.body;

    // Validate device_id
    if (!device_id || typeof device_id !== 'string') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'device_id is required and must be a string',
      });
      return;
    }

    // Get device and verify ownership
    const device = await getDeviceById(device_id, userId);
    if (!device) {
      res.status(404).json({
        error: 'DEVICE_NOT_FOUND',
        message: `Device ${device_id} not found or not owned by you`,
      });
      return;
    }

    // Import supabaseAdmin
    const { supabaseAdmin } = await import('../services/supabaseClient.js');

    // Update device heartbeat
    const updatePayload: any = {
      last_heartbeat: new Date().toISOString(),
    };

    // Optional updates
    if (status) {
      updatePayload.status = status;
    }

    // Merge metadata
    if (battery_level !== undefined || metadata) {
      const existingMetadata = device.metadata || {};
      updatePayload.metadata = {
        ...existingMetadata,
        ...(battery_level !== undefined && { battery_level }),
        ...(metadata && metadata),
      };
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('devices_unified')
      .update(updatePayload)
      .eq('device_id', device_id)
      .eq('user_id', userId)
      .select()
      .single();

    if (updateError) {
      console.error('[POST /devices/heartbeat] Update error:', updateError);
      res.status(400).json({
        error: 'HEARTBEAT_FAILED',
        message: updateError.message,
      });
      return;
    }

    res.status(200).json({
      message: 'Heartbeat received',
      device: {
        id: updated.device_id,
        status: updated.status,
        last_heartbeat: updated.last_heartbeat,
        metadata: updated.metadata,
      },
    });
  } catch (error) {
    console.error('[POST /devices/heartbeat] Unexpected error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    });
  }
});

/**
 * GET /api/v1/devices/list
 * 
 * List all devices for the authenticated user.
 * Supports filtering by status and device_type.
 * 
 * Query parameters:
 * - status?: 'online' | 'offline' | 'locked' | 'suspended'
 * - device_type?: 'laptop' | 'tv' | 'tablet' | 'phone' | 'other'
 * - limit?: number (1-100, default 50)
 * - offset?: number (default 0)
 * 
 * Response:
 * - 200 OK: Array of devices
 * - 401 Unauthorized: Missing or invalid JWT token
 * - 500 Internal Server Error: Database error
 */
router.get('/list', requireAuth, async (req: Request, res: Response) => {
  try {
    // Validate query parameters with Zod
    const validationResult = DeviceListQuerySchema.safeParse(req.query);
    
    if (!validationResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        details: validationResult.error.errors,
      });
      return;
    }

    const { status, device_type, limit, offset } = validationResult.data;
    const userId = req.user!.id;

    // List devices (service handles RLS)
    const devices = await listUserDevices(
      userId,
      { status, device_type },
      limit,
      offset
    );

    res.status(200).json({
      devices,
      count: devices.length,
      limit,
      offset,
    });
  } catch (error) {
    if (error instanceof DeviceRegistrationError) {
      res.status(error.statusCode).json({
        error: error.code,
        message: error.message,
      });
      return;
    }

    console.error('[GET /devices/list] Unexpected error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    });
  }
});

/**
 * GET /api/v1/devices/:device_id
 * 
 * Get a single device by device_id.
 * Ownership is verified automatically (RLS).
 * 
 * Response:
 * - 200 OK: Device record
 * - 401 Unauthorized: Missing or invalid JWT token
 * - 404 Not Found: Device not found or not owned by user
 * - 500 Internal Server Error: Database error
 */
router.get('/:device_id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { device_id } = req.params;
    const userId = req.user!.id;

    // Get device by ID (service checks ownership)
    const device = await getDeviceById(device_id, userId);

    if (!device) {
      res.status(404).json({
        error: 'DEVICE_NOT_FOUND',
        message: `Device ${device_id} not found or not owned by you`,
      });
      return;
    }

    res.status(200).json({ device });
  } catch (error) {
    if (error instanceof DeviceRegistrationError) {
      res.status(error.statusCode).json({
        error: error.code,
        message: error.message,
      });
      return;
    }

    console.error('[GET /devices/:device_id] Unexpected error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    });
  }
});

export default router;

/**
 * ByeBut Backend - Devices Unified Routes
 *
 * RESTful endpoints for unified device management (devices_unified table).
 * Replaces legacy /child-devices and /smart-tv routes.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Endpoints:
 * - POST /api/v1/devices/register - Register or update device (upsert)
 * - POST /api/v1/devices/heartbeat - Device heartbeat (update last_heartbeat)
 * - GET /api/v1/devices/list - List user's devices with filters
 * - GET /api/v1/devices/:device_id - Get single device by ID
 */

import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import { optionalTenant, getTenantCacheKey } from '../middleware/tenant.js';
import { logger } from '../services/logger.js';
import { DeviceRegistrationSchema, DeviceListQuerySchema } from '../schemas/device.js';
import { TelemetryBatchSchema, TelemetryQuerySchema } from '../schemas/telemetry.js';
import { DeviceCommandRequestSchema, DeviceCommandAckSchema } from '../schemas/deviceCommands.js';
import { enqueueCommand, fetchPendingCommands } from '../services/deviceCommandService.js';
import { ingestTelemetryBatch, queryTelemetry } from '../services/deviceTelemetry.js';
import { nonceStore } from '../services/nonceStore.js';
import crypto from 'node:crypto';
import {
  registerDevice,
  listUserDevices,
  getDeviceById,
  DeviceRegistrationError,
} from '../services/deviceRegistration.js';
import {
  setHeartbeat,
  getCachedDeviceList,
  cacheDeviceList,
  invalidateDeviceListCache,
} from '../services/redisCache.js';
import { hasRemoteStorageConsent } from '../services/storageConsent.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import {
  extractIp,
  logDeviceRegistration,
  logStorageModeChange,
  logDeviceHeartbeat,
} from '../services/auditLogger.js';
import { detectRaceCondition, getDeviceHeartbeatLockKey } from '../services/distributedLock.js';
import { usageLimitCheck, canPerformAction } from '../middleware/usageLimits.js';

// Constants
const API_V1_PREFIX = '/api/v1/devices';
const DEFAULT_STORAGE_MODE = 'cloud';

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
 *   metadata?: Record<string, unknown>,
 *   agent_version?: string,
 *   os_info?: string,
 *   hardware_info?: Record<string, unknown>,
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
router.post('/register', requireAuth, usageLimitCheck, async (req: Request, res: Response) => {
  try {
    // Validate request body with Zod
    const validationResult = DeviceRegistrationSchema.safeParse(req.body);

    if (!validationResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: validationResult.error.issues,
      });
      return;
    }

    const input = validationResult.data;
    const userId = req.user!.id; // Guaranteed by requireAuth middleware

    // Plan limit: solo aplica a devices NUEVOS — re-registrar (upsert) un
    // device_id propio no consume cupo extra.
    const { data: existingDevice } = await supabaseAdmin
      .from('devices_unified')
      .select('id')
      .eq('device_id', input.device_id)
      .eq('owner_id', userId)
      .maybeSingle();

    if (!existingDevice) {
      const actionCheck = canPerformAction(req, 'add_device');
      if (!actionCheck.allowed) {
        res.status(403).json({
          error: 'PLAN_LIMIT',
          message: actionCheck.reason || 'Device limit reached for your plan',
          upsell_available: actionCheck.upsellAvailable === true,
        });
        return;
      }
    }

    // Register device (service handles upsert logic)
    const device = await registerDevice(input, userId);

    // Audit log: device registration success
    await logDeviceRegistration(supabaseAdmin, {
      userId,
      deviceId: input.device_id,
      deviceType: input.device_type,
      storageMode: input.storage_mode || 'cloud',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] || null,
      success: true,
      additionalMetadata: {
        deviceName: input.device_name,
        agentVersion: input.agent_version,
        osInfo: input.os_info,
      },
    });

    // Invalidate device list cache for this user
    await invalidateDeviceListCache(userId);

    // Determine if it's a new registration or update
    // (In practice, Supabase upsert doesn't distinguish, so we return 200)
    res.status(200).json({
      message: 'Device registered successfully',
      device,
    });
  } catch (error) {
    if (error instanceof DeviceRegistrationError) {
      // Audit log: device registration failure
      await logDeviceRegistration(supabaseAdmin, {
        userId: req.user!.id,
        deviceId: req.body.device_id,
        deviceType: req.body.device_type,
        storageMode: req.body.storage_mode || 'cloud',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] || null,
        success: false,
        failureReason: error.message,
      });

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
 * Authentication: Requires Device JWT token (not user JWT).
 *
 * Request body:
 * {
 *   status?: 'online' | 'offline' | 'locked' | 'suspended',
 *   battery_level?: number (0-100),
 *   metadata?: Record<string, any>,
 * }
 *
 * Note: device_id is extracted from JWT token, not body.
 *
 * Strategy:
 * - Writes heartbeat to Redis with 5-minute TTL (fast write)
 * - Optionally updates Postgres async (or via background job)
 * - If Redis is unavailable, falls back to direct Postgres write
 *
 * Response:
 * - 200 OK: Heartbeat received and recorded
 * - 400 Bad Request: Validation error
 * - 401 Unauthorized: Missing or invalid device JWT token
 * - 404 Not Found: Device not found or not owned by user
 * - 500 Internal Server Error: Database error
 */
router.post('/heartbeat', requireDeviceAuth, async (req: Request, res: Response) => {
  try {
    // Extract device info from JWT (attached by requireDeviceAuth middleware)
    const { device_id, user_id, device_uuid } = req.device!;
    const { status, battery_level, metadata } = req.body;

    const { supabaseAdmin } = await import('../services/supabaseClient.js');
    const { data: registeredDevice, error: deviceLookupError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, owner_id')
      .eq('device_id', device_id)
      .single();

    if (deviceLookupError || !registeredDevice) {
      res.status(404).json({
        error: 'DEVICE_NOT_FOUND',
        message: 'Device is not registered in devices_unified',
      });
      return;
    }

    if (registeredDevice.id !== device_uuid || registeredDevice.owner_id !== user_id) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Device token does not match the registered device owner',
      });
      return;
    }

    // Validate optional fields
    if (status && !['online', 'offline', 'locked', 'suspended'].includes(status)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'status must be one of: online, offline, locked, suspended',
      });
      return;
    }

    if (
      battery_level !== undefined &&
      (typeof battery_level !== 'number' || battery_level < 0 || battery_level > 100)
    ) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'battery_level must be a number between 0 and 100',
      });
      return;
    }

    // P2-2: Detect race condition (multiple concurrent heartbeats)
    const lockKey = getDeviceHeartbeatLockKey(device_id);
    const raceConditionDetected = await detectRaceCondition(lockKey);
    if (raceConditionDetected) {
      logger.warn(`[POST /devices/heartbeat] Race condition detected for device ${device_id}`);
      // No fail the request, but log it for monitoring
    }

    // Write heartbeat to Redis (fast path - eventual consistency)
    await setHeartbeat(device_id, {
      user_id,
      status,
      battery_level,
      metadata,
    });

    // OPTIMIZATION: Postgres update is now handled by cron job (eventual consistency)
    // This improves throughput by not blocking on Postgres writes
    // The cron job syncs Redis → Postgres every minute
    //
    // If immediate Postgres consistency is needed, set HEARTBEAT_SYNC_IMMEDIATE=true
    if (process.env.HEARTBEAT_SYNC_IMMEDIATE === 'true') {
      const updatePayload: {
        last_heartbeat: string;
        status: string;
        metadata?: Record<string, unknown>;
      } = {
        last_heartbeat: new Date().toISOString(),
        status: status || 'online',
      };

      // Merge metadata if provided
      if (battery_level !== undefined || metadata) {
        // Fetch current metadata
        const { data: device } = await supabaseAdmin
          .from('devices_unified')
          .select('metadata')
          .eq('device_id', device_id)
          .single();

        const existingMetadata = device?.metadata || {};
        updatePayload.metadata = {
          ...existingMetadata,
          ...(battery_level !== undefined && { battery_level }),
          ...(metadata && metadata),
        };
      }

      // Update Postgres (non-blocking error handling)
      const { error: updateError } = await supabaseAdmin
        .from('devices_unified')
        .update(updatePayload)
        .eq('device_id', device_id)
        .select()
        .single();

      if (updateError) {
        console.error('[POST /devices/heartbeat] Postgres update error (non-fatal):', updateError);
        // Don't fail the request - Redis heartbeat was successful
      }
    }

    const heartbeatTimestamp = new Date().toISOString();
    logger.info('heartbeat_received', { device_id, last_heartbeat: heartbeatTimestamp });

    // Audit log: device heartbeat (fire-and-forget, non-blocking)
    logDeviceHeartbeat(supabaseAdmin, {
      userId: user_id,
      deviceId: device_id,
      status: status || 'online',
      batteryLevel: battery_level,
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] || null,
      success: true,
    }).catch((err) => {
      console.warn('[AuditLog] Failed to log device heartbeat:', err);
    });

    res.status(200).json({
      message: 'Heartbeat received',
      device: {
        id: device_id,
        status: status || 'online',
        last_heartbeat: heartbeatTimestamp,
        metadata: metadata || {},
      },
      cached: true, // Indicates heartbeat was written to Redis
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
const listDevicesHandler = async (req: Request, res: Response) => {
  try {
    // Validate query parameters with Zod
    const validationResult = DeviceListQuerySchema.safeParse(req.query);

    if (!validationResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        details: validationResult.error.issues,
      });
      return;
    }

    const { status, device_type, limit: rawLimit, offset: rawOffset } = validationResult.data;
    const userId = req.user!.id;

    // Apply defaults for limit and offset
    const limit = rawLimit ?? 50;
    const offset = rawOffset ?? 0;

    const filters = { status, device_type };

    // Try cache first (Quick Win #2 + P2-1 Tenant Isolation)
    const cacheKeyBase = `${userId}:${JSON.stringify(filters)}`;
    const cacheKey = req.tenantId ? `${cacheKeyBase}:tenant:${req.tenantId}` : cacheKeyBase;
    const cached = await getCachedDeviceList(userId, filters);
    if (cached) {
      logger.debug(
        `[GET /devices/list] Cache hit for user ${userId}${req.tenantId ? ` (tenant: ${req.tenantId})` : ''}`
      );
      return res.status(200).json({
        devices: cached,
        count: cached.length,
        limit,
        offset,
        cached: true,
      });
    }

    // Cache miss - fetch from database
    const devices = await listUserDevices(userId, filters, limit, offset);

    // Cache the result (fire-and-forget, non-blocking)
    cacheDeviceList(userId, devices, filters).catch((err) => {
      logger.warn('[RedisCache] Failed to cache device list:', err);
    });

    res.status(200).json({
      devices,
      count: devices.length,
      limit,
      offset,
      cached: false,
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

  return;
};

// GET /api/v1/devices y GET /api/v1/devices/list — mismo handler.
// El frontend llama ambos (/mobile usa /api/v1/devices, api.ts /api/devices).
router.get('/list', requireAuth, optionalTenant, listDevicesHandler);
router.get('/', requireAuth, optionalTenant, listDevicesHandler);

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
    const device_id = Array.isArray(req.params.device_id)
      ? req.params.device_id[0]
      : req.params.device_id;
    if (!device_id) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'device_id is required' });
      return;
    }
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

/**
 * PATCH /api/v1/devices/:id/storage-mode
 *
 * Update storage mode (local | cloud | hybrid) for a device.
 * Checks ownership: user must own the device (owner_id === userId).
 */
router.patch('/:id/storage-mode', requireAuth, async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'id is required' });
      return;
    }
    const { storage_mode } = req.body;
    const userId = req.user!.id;

    // Validate storage_mode
    if (!storage_mode || !['local', 'cloud', 'hybrid'].includes(storage_mode)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'storage_mode must be one of: local, cloud, hybrid',
      });
      return;
    }

    if (storage_mode !== 'local' && !(await hasRemoteStorageConsent(userId))) {
      res.status(409).json({
        error: 'CONSENT_REQUIRED',
        message:
          'Active privacy, terms, parental, and data-sharing consent is required for cloud or hybrid storage',
      });
      return;
    }

    const { supabaseAdmin } = await import('../services/supabaseClient.js');

    // Fetch device to check ownership
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    let query = supabaseAdmin.from('devices_unified').select('*');
    if (isUuid) {
      query = query.eq('id', id);
    } else {
      query = query.eq('device_id', id);
    }

    const { data: device, error: fetchError } = await query.maybeSingle();

    if (fetchError) {
      console.error('[PATCH /devices/:id/storage-mode] Fetch error:', fetchError);
      res.status(500).json({
        error: 'DATABASE_ERROR',
        message: 'Failed to retrieve device',
      });
      return;
    }

    if (!device) {
      res.status(404).json({
        error: 'DEVICE_NOT_FOUND',
        message: `Device ${id} not found`,
      });
      return;
    }

    // Check ownership
    if (device.owner_id !== userId) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to modify this device',
      });
      return;
    }

    // Update storage mode
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('devices_unified')
      .update({
        storage_mode,
        updated_at: new Date().toISOString(),
      })
      .eq('id', device.id)
      .select()
      .single();

    if (updateError) {
      console.error('[PATCH /devices/:id/storage-mode] Update error:', updateError);
      res.status(500).json({
        error: 'DATABASE_ERROR',
        message: 'Failed to update storage mode',
      });
      return;
    }

    // Audit log: storage mode change
    await logStorageModeChange(supabaseAdmin, {
      userId,
      deviceId: device.device_id,
      oldMode: device.storage_mode,
      newMode: storage_mode,
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] || null,
      success: true,
    });

    // Invalidate device list cache for this user
    await invalidateDeviceListCache(userId);

    res.status(200).json({
      ok: true,
      success: true,
      storage_mode: updated.storage_mode,
      device: updated,
    });
  } catch (error) {
    console.error('[PATCH /devices/:id/storage-mode] Unexpected error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    });
  }
});

/**
 * POST /api/v1/devices/:device_id/telemetry
 *
 * Wearable Bridge Fase A — ingesta batch de samples de sensores.
 * Auth: Device JWT (requireDeviceAuth). El device_id del path debe
 * coincidir con el del token; el device debe estar registrado y
 * pertenecer al user_id del token.
 *
 * Body: { samples: [{ ts, metric, value, unit?, metadata? }] } — máx 100.
 */
router.post('/:device_id/telemetry', requireDeviceAuth, async (req: Request, res: Response) => {
  try {
    const device_id = Array.isArray(req.params.device_id)
      ? req.params.device_id[0]
      : req.params.device_id;
    if (!device_id) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'device_id is required' });
      return;
    }

    const { device_id: tokenDeviceId, user_id } = req.device!;
    if (tokenDeviceId !== device_id) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Device token does not match the requested device_id',
      });
      return;
    }

    const validation = TelemetryBatchSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid telemetry batch',
        details: validation.error.issues,
      });
      return;
    }

    const now = Date.now();
    const MAX_FUTURE_SKEW_MS = 60_000;
    for (const sample of validation.data.samples) {
      const tsMs = typeof sample.ts === 'number' ? sample.ts : Date.parse(sample.ts);
      if (Number.isNaN(tsMs)) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: `Invalid timestamp for metric ${sample.metric}`,
        });
        return;
      }
      if (tsMs > now + MAX_FUTURE_SKEW_MS) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: `Timestamp too far in the future for metric ${sample.metric}`,
        });
        return;
      }
    }

    const { supabaseAdmin } = await import('../services/supabaseClient.js');
    const { data: registeredDevice, error: deviceLookupError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, owner_id')
      .eq('device_id', device_id)
      .single();

    if (deviceLookupError || !registeredDevice) {
      res.status(404).json({ error: 'DEVICE_NOT_FOUND', message: 'Device is not registered' });
      return;
    }
    if (registeredDevice.owner_id !== user_id) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Device is not owned by this user' });
      return;
    }

    const result = await ingestTelemetryBatch(device_id, user_id, validation.data.samples);
    res.status(201).json({ message: 'Telemetry ingested', ...result });
  } catch (error) {
    console.error('[POST /devices/:device_id/telemetry] Unexpected error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

/**
 * GET /api/v1/devices/:device_id/telemetry
 *
 * Query de telemetria (series temporales). Auth: user JWT.
 * Ownership verificado en el service (device.owner_id === userId).
 *
 * Query: metric?, from?, to? (ISO), limit? (default 500, max 1000).
 */
router.get('/:device_id/telemetry', requireAuth, async (req: Request, res: Response) => {
  try {
    const device_id = Array.isArray(req.params.device_id)
      ? req.params.device_id[0]
      : req.params.device_id;
    if (!device_id) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'device_id is required' });
      return;
    }

    const validation = TelemetryQuerySchema.safeParse(req.query);
    if (!validation.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        details: validation.error.issues,
      });
      return;
    }

    const rows = await queryTelemetry(device_id, req.user!.id, validation.data);
    if (rows === null) {
      res.status(404).json({
        error: 'DEVICE_NOT_FOUND',
        message: `Device ${device_id} not found or not owned by you`,
      });
      return;
    }

    res.status(200).json({ device_id, samples: rows, count: rows.length });
  } catch (error) {
    console.error('[GET /devices/:device_id/telemetry] Unexpected error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

/**
 * POST /api/v1/devices/:device_id/commands
 *
 * Arita Fase 3 — encola un comando server→device (actuate/navigate/gesture/
 * emergency_stop + comandos de gestión). Auth: user JWT + ownership.
 * El dispositivo lo recoge con GET .../commands/pending (device JWT) y
 * confirma con POST .../commands/:command_id/ack.
 *
 * Body: { command, params?, ttl_seconds? }
 */
router.post('/:device_id/commands', requireAuth, async (req: Request, res: Response) => {
  try {
    const device_id = Array.isArray(req.params.device_id)
      ? req.params.device_id[0]
      : req.params.device_id;
    if (!device_id) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'device_id is required' });
      return;
    }

    const validation = DeviceCommandRequestSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid command',
        details: validation.error.issues,
      });
      return;
    }

    const { data: device, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, owner_id, device_type')
      .eq('device_id', device_id)
      .single();

    if (deviceError || !device) {
      res.status(404).json({ error: 'DEVICE_NOT_FOUND', message: 'Device is not registered' });
      return;
    }
    if (device.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Device is not owned by this user' });
      return;
    }

    const { command, params, ttl_seconds } = validation.data;
    const result = await enqueueCommand(device.id, command, params ?? {}, req.user!.id, {
      ...(ttl_seconds ? { ttl_seconds } : {}),
    });

    res.status(201).json({
      message: 'Command enqueued',
      device_id,
      device_type: device.device_type,
      command: result.command,
    });
  } catch (error) {
    console.error('[POST /devices/:device_id/commands] Unexpected error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

/**
 * GET /api/v1/devices/:device_id/commands/pending
 *
 * Arita Fase 3 — el dispositivo (robot/wearable) consulta sus comandos
 * pendientes. Auth: Device JWT (requireDeviceAuth). El device_id del path
 * debe coincidir con el del token.
 */
router.get(
  '/:device_id/commands/pending',
  requireDeviceAuth,
  async (req: Request, res: Response) => {
    try {
      const device_id = Array.isArray(req.params.device_id)
        ? req.params.device_id[0]
        : req.params.device_id;
      const { device_id: tokenDeviceId, user_id } = req.device!;
      if (tokenDeviceId !== device_id) {
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Device token does not match the requested device_id',
        });
        return;
      }

      const { data: device, error: deviceError } = await supabaseAdmin
        .from('devices_unified')
        .select('id, owner_id')
        .eq('device_id', device_id)
        .single();

      if (deviceError || !device) {
        res.status(404).json({ error: 'DEVICE_NOT_FOUND', message: 'Device is not registered' });
        return;
      }
      if (device.owner_id !== user_id) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Device is not owned by this user' });
        return;
      }

      const commands = await fetchPendingCommands(device.id);
      res.status(200).json({ device_id, commands, count: commands.length });
    } catch (error) {
      console.error('[GET /devices/:device_id/commands/pending] Unexpected error:', error);
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

/**
 * POST /api/v1/devices/:device_id/commands/:command_id/ack
 *
 * Arita Fase 3 — el dispositivo confirma ejecución de un comando.
 * Auth: Device JWT. Se verifica que el comando pertenece al device_id
 * (uuid interno) antes de marcar acked/failed.
 *
 * Body: { success: boolean, error?: string }
 */
router.post(
  '/:device_id/commands/:command_id/ack',
  requireDeviceAuth,
  async (req: Request, res: Response) => {
    try {
      const device_id = Array.isArray(req.params.device_id)
        ? req.params.device_id[0]
        : req.params.device_id;
      const command_id = Array.isArray(req.params.command_id)
        ? req.params.command_id[0]
        : req.params.command_id;
      const { device_id: tokenDeviceId, user_id } = req.device!;
      if (tokenDeviceId !== device_id) {
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Device token does not match the requested device_id',
        });
        return;
      }

      const validation = DeviceCommandAckSchema.safeParse(req.body);
      if (!validation.success) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Invalid ack',
          details: validation.error.issues,
        });
        return;
      }

      const { data: device, error: deviceError } = await supabaseAdmin
        .from('devices_unified')
        .select('id, owner_id, metadata')
        .eq('device_id', device_id)
        .single();

      if (deviceError || !device) {
        res.status(404).json({ error: 'DEVICE_NOT_FOUND', message: 'Device is not registered' });
        return;
      }
      if (device.owner_id !== user_id) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Device is not owned by this user' });
        return;
      }

      const { success, error: ackError, timestamp, nonce, signature } = validation.data;
      const ackStatus = success ? 'acked' : 'failed';

      // Firma Ed25519 del ack — misma canonical que childDevices:
      // device_id|timestamp|nonce|command_id|status|sha256(error_msg).
      // Si el device registró public_key en metadata, la firma es OBLIGATORIA.
      const publicKeyHex = (device.metadata as Record<string, unknown> | null)?.public_key as
        string | undefined;
      if (publicKeyHex) {
        if (!timestamp || !nonce || !signature) {
          res.status(401).json({
            error: 'SIGNATURE_REQUIRED',
            message:
              'Device has a registered public_key — ack must be Ed25519-signed (timestamp, nonce, signature)',
          });
          return;
        }
        if (nonceStore.checkAndInsert(device_id, nonce)) {
          res.status(409).json({ error: 'NONCE_REPLAY', message: 'Nonce already used' });
          return;
        }
        const errorHash = ackError
          ? crypto.createHash('sha256').update(ackError).digest('hex')
          : '';
        const canonical = `${device_id}|${timestamp}|${nonce}|${command_id}|${ackStatus}|${errorHash}`;
        try {
          const publicKeyDer = Buffer.from(publicKeyHex, 'hex');
          if (publicKeyDer.length !== 32) throw new Error('bad key len');
          const publicKey = crypto.createPublicKey({
            key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), publicKeyDer]),
            format: 'der',
            type: 'spki',
          });
          const ok = crypto.verify(
            null,
            Buffer.from(canonical, 'utf8'),
            publicKey,
            Buffer.from(signature, 'hex')
          );
          if (!ok) {
            res
              .status(401)
              .json({
                error: 'UNAUTHORIZED_SIGNATURE',
                message: 'Ed25519 signature verification failed',
              });
            return;
          }
        } catch {
          res
            .status(401)
            .json({
              error: 'UNAUTHORIZED_SIGNATURE',
              message: 'Ed25519 signature verification failed',
            });
          return;
        }
      }
      const { data: updated, error: updateError } = await supabaseAdmin
        .from('device_commands')
        .update({
          status: success ? 'acked' : 'failed',
          acked_at: new Date().toISOString(),
          executed_at: new Date().toISOString(),
          ...(ackError ? { error_message: ackError } : {}),
        })
        .eq('id', command_id)
        .eq('device_id', device.id)
        .in('status', ['pending', 'sent', 'delivered'])
        .select('id, status')
        .maybeSingle();

      if (updateError) {
        console.error('[POST commands/:id/ack] update failed:', updateError);
        res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to record ack' });
        return;
      }
      if (!updated) {
        res
          .status(404)
          .json({ error: 'COMMAND_NOT_FOUND', message: 'Command not found or already finalized' });
        return;
      }

      res.status(200).json({ ok: true, command_id, status: updated.status });
    } catch (error) {
      console.error('[POST /devices/:device_id/commands/:command_id/ack] Unexpected error:', error);
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

export default router;

/**
 * ByeBut Backend - Child Devices Routes
 *
 * Endpoints for managing child devices (devices owned by minors that parents can control).
 * Device agents use these endpoints to register, poll for enforcement rules, and report heartbeats.
 *
 * Endpoints:
 *   POST   /api/child-devices/register              - Register a new child device agent
 *   GET    /api/child-devices/list                  - List child devices for authenticated parent
 *   GET    /api/child-devices/{id}                  - Get child device details
 *   POST   /api/child-devices/{id}/link             - Link a device to parent account (by registration code)
 *   POST   /api/child-devices/{id}/pause            - Pause internet for a child device
 *   POST   /api/child-devices/{id}/resume           - Resume internet for a child device
 *   POST   /api/child-devices/{id}/heartbeat        - Device agent heartbeat
 *   POST   /api/child-devices/{id}/reconcile        - Force reconcile device state (parent only)
 *   GET    /api/enforcement/rules                   - Get enforcement rules for a device (for device agents)
 *   POST   /api/child-devices/{id}/screen-time      - Report screen time session
 *   GET    /api/child-devices/{id}/screen-time/today - Get today's screen time
 *   GET    /api/child-devices/{id}/screen-time/history - Get screen time history
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import {
  asyncHandler,
  ConflictError,
  UnauthorizedError,
  NotFoundError,
} from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { logger } from '../services/logger.js';
import { invalidateOrganizationCache } from '../services/dashboardAnalytics.js';
import crypto from 'crypto';
import { processHeartbeat, invalidateToken } from '../services/unlockTokenService.js';
import { hasActiveLockDeviceDecision } from '../services/swarmDecisionStore.js';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { nonceStore } from '../services/nonceStore.js';
import type { SignedHeartbeatRequest, SignedAckRequest } from '../types/deviceAgent.js';
import {
  enqueueCommand,
  fetchPendingCommands,
  ackCommand,
  cancelPendingCommands,
} from '../services/deviceCommandService.js';
import { getWebSocketServer } from '../services/websocketServer.js';
import type { DeviceCommandType } from '../types/deviceAgent.js';
import type { LogContext } from '../services/logger.js';
import { randomInt } from 'node:crypto';

const router = express.Router();

// ============================================================================
// CONSTANTS
// ============================================================================

const VALID_PLATFORMS = ['windows', 'mac', 'android', 'ios'];

// ============================================================================
// RATE LIMITING
// ============================================================================

/**
 * Heartbeat rate-limiter — per-device sliding window.
 *
 * Limits:
 *   - 10 requests / 60 s per device_id  (normal agent poll cadence ~30 s → headroom × 3)
 *   - Falls back to IP when device_id is missing (e.g. unauthenticated probe)
 *
 * On limit breach the handler emits a structured log so ops can detect
 * flood-attack patterns per device without scanning raw access logs.
 */
const HEARTBEAT_WINDOW_MS = 60 * 1000; // 1 minute
const HEARTBEAT_MAX = 10; // max heartbeats per window

const heartbeatRateLimiter = rateLimit({
  windowMs: HEARTBEAT_WINDOW_MS,
  max: HEARTBEAT_MAX,
  standardHeaders: true, // RateLimit-* headers (RFC draft 7)
  legacyHeaders: false, // no X-RateLimit-* legacy headers
  keyGenerator: (req: Request): string => {
    // Prefer device_id from URL param — more precise than IP for mobile/NAT clients.
    // If the param is absent (e.g. malformed route), fall back to IP using ipKeyGenerator.
    const deviceId = req.params?.['device_id'];
    return typeof deviceId === 'string' && deviceId.length > 0
      ? `hb:${deviceId}`
      : `hb:ip:${ipKeyGenerator(req.ip ?? '')}`;
  },
  handler: (req: Request, res: Response): void => {
    const deviceId = (req.params?.['device_id'] as string) ?? 'unknown';
    logger.warn('[HeartbeatRateLimit] Flood detected — heartbeat rate limit exceeded', {
      deviceId,
      event: 'heartbeat.rate_limit_exceeded',
      ip: req.ip,
      window: `${HEARTBEAT_WINDOW_MS / 1000}s`,
      max: HEARTBEAT_MAX,
    } satisfies LogContext);
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: `Too many heartbeat requests. Maximum ${HEARTBEAT_MAX} per ${HEARTBEAT_WINDOW_MS / 1000}s.`,
    });
  },
});

// Strict rate limiter for pairing code attempts (5 attempts per 15 min per IP)
const pairingRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  message: {
    error: 'TOO_MANY_PAIRING_ATTEMPTS',
    message: 'Demasiados intentos de vinculación. Por favor intenta de nuevo en 15 minutos.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ============================================================================
// HELPERS
// ============================================================================

function hashDeviceToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ============================================================================
// SIGNATURE VERIFICATION
// ============================================================================

/** Maximum allowed clock skew between device and server (milliseconds). */
const MAX_TIMESTAMP_SKEW_MS = 60_000; // 60 seconds

/**
 * Reconstruct the canonical message and verify the Ed25519 signature for heartbeat.
 *
 * Canonical format (UTF-8):
 *   device_id + "|" + timestamp_unix_ms + "|" + nonce + "|" + sha256(telemetry_json)
 *
 * telemetry_json = JSON with keys in lexicographic order (matches Rust output).
 *
 * @returns null on success, or an error-code string on failure.
 */
function verifyHeartbeatSignature(
  body: SignedHeartbeatRequest,
  publicKeyHex: string
): 'UNAUTHORIZED_SIGNATURE' | 'MISSING_PUBLIC_KEY' | null {
  if (!publicKeyHex) return 'MISSING_PUBLIC_KEY';

  try {
    // Keep the canonical telemetry keys lexicographically ordered for Python and Rust clients.
    const { telemetry } = body;
    const telemetryJson = JSON.stringify({
      agent_version: telemetry.agent_version,
      ...(telemetry.current_activity !== undefined && {
        current_activity: telemetry.current_activity,
      }),
      pending_commands: telemetry.pending_commands,
      ...(telemetry.screen_content_summary !== undefined && {
        screen_content_summary: telemetry.screen_content_summary,
      }),
      status: telemetry.status,
    });
    const telemetryHash = crypto.createHash('sha256').update(telemetryJson).digest('hex');

    const canonical = `${body.device_id}|${body.timestamp}|${body.nonce}|${telemetryHash}`;

    // Import the raw 32-byte public key from hex
    const publicKeyDer = Buffer.from(publicKeyHex, 'hex');
    if (publicKeyDer.length !== 32) return 'UNAUTHORIZED_SIGNATURE';

    const publicKey = crypto.createPublicKey({
      key: Buffer.concat([
        // SubjectPublicKeyInfo DER prefix for Ed25519 (RFC 8410)
        Buffer.from('302a300506032b6570032100', 'hex'),
        publicKeyDer,
      ]),
      format: 'der',
      type: 'spki',
    });

    const signatureBytes = Buffer.from(body.signature, 'hex');
    if (signatureBytes.length !== 64) return 'UNAUTHORIZED_SIGNATURE';

    const ok = crypto.verify(
      null, // Ed25519 does not use a hash algorithm parameter
      Buffer.from(canonical, 'utf8'),
      publicKey,
      signatureBytes
    );

    return ok ? null : 'UNAUTHORIZED_SIGNATURE';
  } catch {
    return 'UNAUTHORIZED_SIGNATURE';
  }
}

/**
 * Reconstruct the canonical message and verify the Ed25519 signature for command ack.
 *
 * Canonical format (UTF-8):
 *   device_id + "|" + timestamp_unix_ms + "|" + nonce + "|" + command_id + "|" + status + "|" + sha256(error_msg)
 *
 * @param body - The signed ack request body
 * @param publicKeyHex - The device's Ed25519 public key in hex
 * @param commandId - The command ID being acknowledged
 * @returns null on success, or an error-code string on failure.
 */
function verifyAckSignature(
  body: SignedAckRequest,
  publicKeyHex: string,
  commandId: string
): 'UNAUTHORIZED_SIGNATURE' | 'MISSING_PUBLIC_KEY' | null {
  if (!publicKeyHex) return 'MISSING_PUBLIC_KEY';

  try {
    // Calculate sha256(error_msg) if error exists, empty string otherwise
    const errorHash = body.error
      ? crypto.createHash('sha256').update(body.error).digest('hex')
      : '';

    // Canonical message: device_id|timestamp|nonce|command_id|status|sha256(error_msg)
    const canonical = `${body.device_id}|${body.timestamp}|${body.nonce}|${commandId}|${body.status}|${errorHash}`;

    // Import the raw 32-byte public key from hex
    const publicKeyDer = Buffer.from(publicKeyHex, 'hex');
    if (publicKeyDer.length !== 32) return 'UNAUTHORIZED_SIGNATURE';

    const publicKey = crypto.createPublicKey({
      key: Buffer.concat([
        // SubjectPublicKeyInfo DER prefix for Ed25519 (RFC 8410)
        Buffer.from('302a300506032b6570032100', 'hex'),
        publicKeyDer,
      ]),
      format: 'der',
      type: 'spki',
    });

    const signatureBytes = Buffer.from(body.signature, 'hex');
    if (signatureBytes.length !== 64) return 'UNAUTHORIZED_SIGNATURE';

    const ok = crypto.verify(
      null, // Ed25519 does not use a hash algorithm parameter
      Buffer.from(canonical, 'utf8'),
      publicKey,
      signatureBytes
    );

    return ok ? null : 'UNAUTHORIZED_SIGNATURE';
  } catch {
    return 'UNAUTHORIZED_SIGNATURE';
  }
}

// ============================================================================
// PUBLIC ENDPOINTS (for device agents)
// ============================================================================

/**
 * POST /api/child-devices/register
 *
 * @deprecated Use POST /api/v1/devices/register instead
 *
 * Register a new child device agent.
 * Does NOT require parent authentication - device registers itself first.
 * Parent later links the device using the registration code.
 *
 * ✅ MIGRATED TO devices_unified (2026-08-27)
 * ⚠️  DEPRECATED: This endpoint is maintained for backward compatibility only.
 *     New implementations should use /api/v1/devices/register
 */
router.post(
  '/register',
  asyncHandler(async (req: Request, res: Response) => {
    logger.warn(
      '[DEPRECATED] POST /api/child-devices/register - Use /api/v1/devices/register instead',
      {
        deprecation_notice: 'This endpoint will be removed in a future version',
        migration_path: '/api/v1/devices/register',
      }
    );

    return res.status(410).json({
      error: 'ENDPOINT_DEPRECATED',
      message:
        'Use authenticated POST /api/v1/devices/register followed by POST /api/v1/auth/device-token',
    });

    /*
     * Legacy registration is intentionally disabled. The canonical flow is
     * authenticated registration in devices_unified followed by the shared
     * device JWT issuer.
     */
    const { device_name, platform, parent_user_id, public_key } = req.body || {};

    logger.info('[ChildDevices] Register request received', {
      device_name,
      platform,
      parent_user_id,
      has_public_key: !!public_key,
      body_keys: Object.keys(req.body || {}),
    });

    // Validate required fields
    if (!platform || !VALID_PLATFORMS.includes(platform)) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'platform is required and must be one of: ' + VALID_PLATFORMS.join(', '),
      });
    }

    // owner_id is NOT NULL in devices_unified — reject early to avoid Postgres 23502
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!parent_user_id || !UUID_RE.test(parent_user_id)) {
      return res.status(400).json({
        error: 'MISSING_PARENT',
        message:
          'parent_user_id (UUID) is required. Pass BYEBUT_PARENT_USER_ID env or --parent-user-id arg to the agent.',
      });
    }

    // Generate device ID (UUID v4)
    const device_id = crypto.randomUUID();

    // Generate device token
    const deviceToken = '';
    const deviceTokenHash = hashDeviceToken(deviceToken);

    // Clean hex public key if provided
    const cleanPublicKey = typeof public_key === 'string' ? public_key.trim().toLowerCase() : null;

    // Map platform to device_type (handle undefined/null platform)
    let device_type: string;
    if (!platform) {
      device_type = 'laptop'; // Default to laptop if platform not specified
    } else if (platform === 'windows' || platform === 'mac') {
      device_type = 'laptop';
    } else if (platform === 'android' || platform === 'ios') {
      device_type = platform; // Keep as is
    } else {
      device_type = 'other';
    }

    // Generate registration code (6-digit)
    const registrationCode = randomInt(100000, 1000000).toString();

    // Insert into devices_unified
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .insert({
        device_id,
        device_type,
        device_name: device_name?.trim() || `${device_type}-${device_id.substring(0, 8)}`,
        owner_id: parent_user_id, // Validated above — never null
        storage_mode: 'cloud', // Default to cloud for consistency with documentation
        status: 'offline', // Will be online after first heartbeat
        metadata: {
          device_token_hash: deviceTokenHash,
          public_key: cleanPublicKey,
          registration_code: registrationCode,
          platform, // Keep original platform for compatibility
        },
      })
      .select()
      .single();

    if (error) {
      logger.error('[ChildDevices] Registration failed', error, {
        device_id,
        platform,
        error_code: error?.code,
      });
      throw new ConflictError('Failed to register device');
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId: data.owner_id,
      eventType: 'child_device_registered',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        device_id,
        device_name,
        device_type,
        platform,
        has_public_key: !!cleanPublicKey,
        registration_code: registrationCode,
      },
    });

    logger.info('[ChildDevices] Device registered with Ed25519 key', {
      device_id,
      device_type,
      registration_code: registrationCode,
      has_public_key: !!cleanPublicKey,
    });

    res.status(201).json({
      device_id: data.device_id,
      device_token: deviceToken, // Return token only once, on registration
      registration_code: registrationCode,
      platform,
      device_type: data.device_type,
      public_key_registered: !!cleanPublicKey,
      message:
        'Device registered successfully. Use the registration code to link this device to your parent account.',
    });
  })
);

/**
 * GET /api/enforcement/rules
 * Get enforcement rules for a device.
 * Requires device authentication (device token).
 * Used by device agents to poll for enforcement rules.
 */
router.get(
  '/enforcement/rules',
  requireDeviceAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const device = req.device!;

    // Fetch child device with enforcement rules
    const { data: childDevice, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select(
        `
        *,
        enforcement_rules (*)
      `
      )
      .eq('device_id', device.device_id)
      .single();

    if (deviceError || !childDevice) {
      logger.error('[ChildDevices] Device not found', deviceError, { device_id: device.device_id });
      throw new NotFoundError('Device not found');
    }

    if (!childDevice.is_active) {
      throw new UnauthorizedError('Device is not active');
    }

    // Get enforcement rules
    const rules = childDevice.enforcement_rules?.[0] || {
      block_all: false,
      allowed_domains: [],
      blocked_domains: [],
    };

    res.status(200).json({
      device_id: childDevice.device_id,
      enforcement_status: childDevice.enforcement_status,
      last_updated: childDevice.last_enforcement_update,
      rules: {
        block_all: rules.block_all,
        allowed_domains: rules.allowed_domains || [],
        blocked_domains: rules.blocked_domains || [],
      },
      heartbeat_interval_seconds: childDevice.heartbeat_interval_seconds,
    });
  })
);

/**
 * POST /api/child-devices/{device_id}/heartbeat
 * Device agent heartbeat to report online status and screen time.
 * Requires device authentication (device token).
 *
 * Security pipeline (in order):
 *   1. JWT device-token validation (requireDeviceAuth middleware)
 *   2. device_id matches JWT claim
 *   3. Timestamp skew <= 60 s
 *   4. Nonce not replayed within 5-minute window
 *   5. Ed25519 signature over canonical payload verified against stored public_key
 *   6. Unlock token mechanism (locked / allowed)
 */
router.post(
  '/:device_id/heartbeat',
  heartbeatRateLimiter,
  requireDeviceAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const device_id = String(req.params.device_id);
    const device = req.device!;
    const body = req.body as SignedHeartbeatRequest;

    // ── 1. device_id matches JWT claim ──────────────────────────────────
    if (device.device_id !== device_id) {
      throw new UnauthorizedError('Device ID mismatch');
    }

    // ── 2. Timestamp skew ────────────────────────────────────────────────
    const skewMs = Math.abs(Date.now() - body.timestamp);
    if (!body.timestamp || skewMs > MAX_TIMESTAMP_SKEW_MS) {
      logger.warn('[ChildDevices] Heartbeat rejected - timestamp skew', {
        deviceId: device_id,
        event: 'heartbeat.rejected.timestamp_skew',
        skewMs,
        maxSkewMs: MAX_TIMESTAMP_SKEW_MS,
      });
      return res.status(401).json({
        error: 'TIMESTAMP_SKEW',
        message: `Timestamp is too far from server time (${Math.round(skewMs / 1000)}s skew, max 60s).`,
      });
    }

    // ── 3. Nonce format sanity check ─────────────────────────────────────
    if (!body.nonce || !/^[0-9a-f]{64}$/.test(body.nonce)) {
      return res.status(401).json({
        error: 'UNAUTHORIZED_SIGNATURE',
        message: 'Invalid nonce format (expected 64 hex chars).',
      });
    }

    // ── 4. Nonce replay check ─────────────────────────────────────────────
    if (nonceStore.checkAndInsert(device_id, body.nonce)) {
      logger.warn('[ChildDevices] Heartbeat rejected - nonce replay', {
        deviceId: device_id,
        event: 'heartbeat.rejected.nonce_replay',
        nonce_prefix: body.nonce.slice(0, 8),
        active_nonces: nonceStore.deviceNonceCount(device_id),
      });
      return res.status(401).json({
        error: 'NONCE_REPLAY',
        message: 'Nonce has already been used. Possible replay attack.',
      });
    }

    // ── 5. Ed25519 signature verification ────────────────────────────────
    // Fetch device from devices_unified (public_key stored in metadata.public_key)
    const { data: device_record, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('device_id', device_id)
      .single();

    if (deviceError || !device_record) {
      logger.error('[ChildDevices] Heartbeat - device not found', deviceError, { device_id });
      throw new NotFoundError('Device not found');
    }

    const publicKey = device_record.metadata?.public_key ?? null;
    const sigError = verifyHeartbeatSignature(body, publicKey);
    if (sigError) {
      logger.warn('[ChildDevices] Heartbeat rejected - signature failure', {
        deviceId: device_id,
        event: `heartbeat.rejected.${sigError.toLowerCase()}`,
        reason: sigError,
        has_public_key: !!publicKey,
      });
      return res.status(401).json({
        error: sigError,
        message:
          sigError === 'MISSING_PUBLIC_KEY'
            ? 'Device has no public key registered. Re-register the device.'
            : 'Ed25519 signature verification failed.',
      });
    }

    if (
      body.telemetry.current_activity !== undefined ||
      body.telemetry.screen_content_summary !== undefined
    ) {
      const metadata = {
        ...(device_record.metadata || {}),
        ...(body.telemetry.current_activity !== undefined && {
          current_activity: body.telemetry.current_activity,
        }),
        ...(body.telemetry.screen_content_summary !== undefined && {
          screen_content_summary: body.telemetry.screen_content_summary,
        }),
      };
      const { error: metadataError } = await supabaseAdmin
        .from('devices_unified')
        .update({ metadata })
        .eq('device_id', device_id);

      if (metadataError) {
        logger.warn('[ChildDevices] Signed activity metadata update failed', {
          deviceId: device_id,
          error: metadataError.message,
        });
      }
    }

    // ── 6. Unlock token / lock decision ──────────────────────────────────
    const hasLockDecision =
      hasActiveLockDeviceDecision(device_record.owner_id || 'default_family', device_id) ||
      device_record.status === 'locked';

    // device_record.id = PK interno de devices_unified (UUID).
    // device_unlock_tokens.device_id tiene FK a devices_unified.id (no a device_id).
    const heartbeatResult = await processHeartbeat(
      device_record.id,
      body.current_token_hash || '',
      device_record.status === 'locked' ? 'paused' : 'active',
      hasLockDecision
    );

    if (heartbeatResult.status === 'locked') {
      logger.warn('[ChildDevices] Heartbeat - device locked', {
        deviceId: device_id,
        event: 'heartbeat.locked',
        reason: heartbeatResult.reason,
      });
      // Incluso en locked entregamos comandos pendientes: el agente puede recibir
      // un "resume" y ejecutarlo sin esperar al próximo ciclo.
      const pendingCommands = await fetchPendingCommands(device_id);
      return res.status(200).json({
        ok: true,
        server_time: new Date().toISOString(),
        status: 'locked',
        reason: heartbeatResult.reason,
        last_heartbeat_at: new Date().toISOString(),
        pending_commands: pendingCommands,
      });
    }

    // ── 7. Record heartbeat using devices_unified function ─────────────────
    // Call the Supabase function update_device_heartbeat
    const { data: updateResult, error: updateError } = await supabaseAdmin.rpc(
      'update_device_heartbeat',
      {
        p_device_id: device_id,
        p_ip_address: extractIp(req),
      }
    );

    if (updateError || !updateResult) {
      logger.error('[ChildDevices] Heartbeat update failed', updateError, { device_id });
      throw new NotFoundError('Device not found or heartbeat update failed');
    }

    // Get device UUID for screen_time_sessions (if that table exists)
    const deviceUUID = device_record.id;

    // Record screen time session if provided
    const { screen_time_minutes, active_window } = (req.body || {}) as {
      screen_time_minutes?: number;
      active_window?: string;
    };
    let screenTimeToday = 0;
    if (screen_time_minutes && screen_time_minutes > 0) {
      const now = new Date();
      const sessionStart = new Date(now.getTime() - screen_time_minutes * 60 * 1000);

      // Try to insert screen time (table may not exist in v2 yet)
      const { error: sessionError } = await supabaseAdmin.from('screen_time_sessions').insert({
        child_device_id: deviceUUID,
        start_time: sessionStart.toISOString(),
        end_time: now.toISOString(),
        duration_minutes: screen_time_minutes,
        active_window: active_window || null,
        app_name: null,
      });

      if (sessionError) {
        // Don't fail the heartbeat if screen_time table doesn't exist
        logger.debug('[ChildDevices] Screen time tracking not available', {
          device_id,
          error: sessionError.message,
        });
      } else {
        // Invalidate cache for this organization
        if (device_record.organization_id) {
          await invalidateOrganizationCache(device_record.organization_id);
        }

        // Get today's total (if table exists)
        const today = new Date().toISOString().split('T')[0];
        const { data: summaryData } = await supabaseAdmin
          .from('screen_time_daily_summary')
          .select('total_minutes')
          .eq('child_device_id', deviceUUID)
          .eq('date', today)
          .single();

        screenTimeToday = summaryData?.total_minutes || 0;
      }
    }
    // Obtener comandos pendientes para este dispositivo
    const pendingCommands = await fetchPendingCommands(device_id);

    await auditLog(supabaseAdmin, {
      userId: device_record.owner_id,
      eventType: 'device_heartbeat_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        device_id,
        token_renewed: !!heartbeatResult.token,
        expires_at: heartbeatResult.expires_at,
        pending_commands_count: pendingCommands.length,
      },
    });

    return res.status(200).json({
      ok: true,
      server_time: new Date().toISOString(),
      status: 'allowed',
      token: heartbeatResult.token,
      expires_at: heartbeatResult.expires_at,
      last_heartbeat_at: device_record.last_heartbeat
        ? new Date(device_record.last_heartbeat).toISOString()
        : new Date().toISOString(),
      screen_time_today: screenTimeToday,
      pending_commands: pendingCommands,
    });
  })
);

// ============================================================================
// ACK DE COMANDOS (autenticación de dispositivo — agente)
// ============================================================================

/**
 * POST /api/child-devices/:device_id/commands/:command_id/ack
 * El agente confirma la ejecución de un comando (exitosa o fallida).
 * Requiere autenticación de dispositivo (device token JWT) + firma Ed25519.
 *
 * Security pipeline (in order):
 *   1. JWT device-token validation (requireDeviceAuth middleware)
 *   2. device_id matches JWT claim
 *   3. Timestamp skew <= 60 s
 *   4. Nonce not replayed within 5-minute window
 *   5. Ed25519 signature over canonical payload verified against stored public_key
 *
 * Body: SignedAckRequest
 * Respuesta 200: { ok: true, status: "acked" | "failed" }
 */
router.post(
  '/:device_id/commands/:command_id/ack',
  requireDeviceAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { device_id, command_id } = req.params as { device_id: string; command_id: string };
    const device = req.device!;
    const body = req.body as SignedAckRequest;

    // ── 1. device_id matches JWT claim ──────────────────────────────────
    if (device.device_id !== device_id) {
      throw new UnauthorizedError('Device ID mismatch');
    }

    // ── 2. Validate body structure ──────────────────────────────────────
    if (!body.device_id || !body.timestamp || !body.nonce || !body.status || !body.signature) {
      return res.status(400).json({
        error: 'INVALID_BODY',
        message: 'Missing required fields: device_id, timestamp, nonce, status, signature',
      });
    }

    if (body.device_id !== device_id) {
      return res.status(400).json({
        error: 'INVALID_BODY',
        message: 'Body device_id does not match URL parameter',
      });
    }

    if (!['applied', 'failed'].includes(body.status)) {
      return res.status(400).json({
        error: 'INVALID_BODY',
        message: 'Status must be "applied" or "failed"',
      });
    }

    // ── 3. Timestamp skew ────────────────────────────────────────────────
    const skewMs = Math.abs(Date.now() - body.timestamp);
    if (skewMs > MAX_TIMESTAMP_SKEW_MS) {
      logger.warn('[ChildDevices] Ack rejected - timestamp skew', {
        device_id,
        command_id,
        timestamp: body.timestamp,
        skewMs,
      });
      return res.status(401).json({
        error: 'TIMESTAMP_SKEW',
        message: `Timestamp is too far from server time (${Math.round(skewMs / 1000)}s skew, max 60s).`,
      });
    }

    // ── 4. Nonce format sanity check ─────────────────────────────────────
    if (!/^[0-9a-f]{64}$/.test(body.nonce)) {
      return res.status(401).json({
        error: 'UNAUTHORIZED_SIGNATURE',
        message: 'Invalid nonce format (expected 64 hex chars).',
      });
    }

    // ── 5. Nonce replay check ─────────────────────────────────────────────
    if (nonceStore.checkAndInsert(device_id, body.nonce)) {
      logger.warn('[ChildDevices] Ack rejected - nonce replay', {
        deviceId: device_id,
        commandId: command_id,
        event: 'ack.rejected.nonce_replay',
        nonce_prefix: body.nonce.slice(0, 8),
        active_nonces: nonceStore.deviceNonceCount(device_id),
      });
      return res.status(401).json({
        error: 'NONCE_REPLAY',
        message: 'Nonce has already been used. Possible replay attack.',
      });
    }

    // ── 6. Fetch device for public key ────────────────────────────────────
    const { data: deviceRecord, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('metadata, owner_id')
      .eq('device_id', device_id)
      .single();

    if (deviceError || !deviceRecord) {
      logger.error('[ChildDevices] Ack - device not found', deviceError, { device_id, command_id });
      throw new NotFoundError('Device not found');
    }

    // ── 7. Ed25519 signature verification ────────────────────────────────
    const publicKey = deviceRecord.metadata?.public_key ?? null;
    const sigError = verifyAckSignature(body, publicKey, command_id);
    if (sigError) {
      logger.warn('[ChildDevices] Ack rejected - signature failure', {
        device_id,
        command_id,
        reason: sigError,
        has_public_key: !!publicKey,
      });
      return res.status(401).json({
        error: sigError,
        message:
          sigError === 'MISSING_PUBLIC_KEY'
            ? 'Device has no public key registered. Re-register the device.'
            : 'Ed25519 signature verification failed.',
      });
    }

    // ── 8. Process ack ───────────────────────────────────────────────────
    const success = body.status === 'applied';
    const result = await ackCommand(command_id, device_id, success, body.error ?? undefined);

    await auditLog(supabaseAdmin, {
      userId: deviceRecord.owner_id,
      eventType: 'device_command_acked',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        device_id,
        command_id,
        status: body.status,
        has_error: !!body.error,
      },
    });

    logger.info('[ChildDevices] Command acked by agent', {
      device_id,
      command_id,
      status: result.status,
    });

    return res.status(200).json({
      ok: true,
      status: result.status,
    });
  })
);

// ============================================================================
// PROTECTED ENDPOINTS (require parent authentication)
// ============================================================================

// All following routes require parent authentication
router.use(requireAuth);

/**
 * POST /api/child-devices/:device_id/commands
 * El padre encola un comando para el agente del dispositivo.
 * Requiere autenticación de padre (requireAuth aplicado arriba).
 *
 * Body: { type: DeviceCommandType, params?: Record<string, unknown> }
 * Respuesta 201: { command: PendingCommand }
 */
router.post(
  '/:device_id/commands',
  validateBody([rules.enum('type', ['pause', 'resume', 'set_curfew', 'unlock'], true)]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { device_id } = req.params as { device_id: string };
    const { type, params = {} } = req.body as {
      type: DeviceCommandType;
      params?: Record<string, unknown>;
    };

    // Verificar que el dispositivo pertenece al padre autenticado
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('device_id, device_name')
      .eq('device_id', device_id)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      throw new NotFoundError('Dispositivo no encontrado o no pertenece a tu cuenta');
    }

    const result = await enqueueCommand(device_id, type, params, userId);

    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'device_command_enqueued',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        device_id,
        command_id: result.command.id,
        command_type: type,
      },
    });

    logger.info('[ChildDevices] Command enqueued by parent', {
      userId,
      device_id,
      command_id: result.command.id,
      type,
    });

    return res.status(201).json({
      command: result.command,
    });
  })
);

/**
 * GET /api/child-devices/list
 * List all child devices for the authenticated parent.
 */
router.get(
  '/list',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    // Set user_id context for RLS
    await supabaseAdmin.rpc('set_config', { key: 'app.user_id', value: userId });

    const { data, error } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      logger.error('[ChildDevices] List failed', error, { userId });
      res.status(400).json({ error: 'LIST_FAILED', message: error.message });
      return;
    }

    res.status(200).json({
      devices: data || [],
      total: data?.length || 0,
    });
  })
);

/**
 * GET /api/child-devices/{id}
 * Get details of a specific child device.
 */
router.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params;

    // Set user_id context for RLS
    await supabaseAdmin.rpc('set_config', { key: 'app.user_id', value: userId });

    const { data, error } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      logger.error('[ChildDevices] Get failed', error, { userId, id });
      throw new NotFoundError('Child device not found');
    }

    res.status(200).json({ device: data });
  })
);

/**
 * POST /api/child-devices/link-by-code
 * Link a device to authenticated parent account using ONLY the 6-character registration code.
 *
 * Hardening:
 *   1. Rate Limited (5 attempts / 15 min) to prevent 6-character brute forcing (~1M combinations)
 *   2. TTL Enforcement (≤ 15 minutes validity from registration)
 *   3. Single-Use Enforcement: Clears registration_code to NULL after successful linking
 */
router.post(
  '/link-by-code',
  pairingRateLimiter,
  validateBody([rules.string('registration_code', true, 6, 20)]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const rawCode = req.body?.registration_code;
    const registrationCode = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';

    if (!registrationCode || registrationCode.length !== 6) {
      throw new UnauthorizedError('El código de vinculación debe tener exactamente 6 caracteres');
    }

    // Find active unlinked device matching registration code
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('registration_code', registrationCode)
      .is('parent_user_id', null)
      .eq('is_active', true)
      .single();

    if (deviceError || !device) {
      logger.warn('[ChildDevices] Link by code failed - invalid or used code', {
        userId,
        registrationCode,
      });
      throw new UnauthorizedError('Código de vinculación inválido o ya utilizado');
    }

    // TTL check (15 minutes expiration)
    const PAIRING_TTL_MS = 15 * 60 * 1000;
    const registeredAt = new Date(device.registered_at).getTime();
    const ageMs = Date.now() - registeredAt;

    if (ageMs > PAIRING_TTL_MS) {
      logger.warn('[ChildDevices] Link by code failed - expired code', {
        userId,
        registrationCode,
        ageMs,
      });
      res.status(400).json({
        error: 'EXPIRED_PAIRING_CODE',
        message:
          'El código de vinculación ha expirado (válido por 15 minutos). Genera uno nuevo abriendo la app del dispositivo.',
      });
      return;
    }

    // Single-Use Enforcement: Link device AND clear registration_code
    const { data: updatedDevice, error: updateError } = await supabaseAdmin
      .from('child_devices')
      .update({
        parent_user_id: userId,
        linked_at: new Date().toISOString(),
        registration_code: null, // Hardening: Single-use, code is invalidated immediately
      })
      .eq('id', device.id)
      .select()
      .single();

    if (updateError || !updatedDevice) {
      logger.error('[ChildDevices] Link by code update failed', updateError, {
        userId,
        deviceId: device.id,
      });
      throw new ConflictError('No se pudo vincular el dispositivo');
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'child_device_linked',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        child_device_id: device.id,
        device_id: device.device_id,
        device_name: device.device_name,
        platform: device.platform,
        ttl_remaining_sec: Math.max(0, Math.floor((PAIRING_TTL_MS - ageMs) / 1000)),
      },
    });

    logger.info('[ChildDevices] Device linked by code successfully', {
      userId,
      child_device_id: device.id,
      device_id: device.device_id,
    });

    res.status(200).json({
      device: updatedDevice,
      message: 'Dispositivo vinculado exitosamente',
    });
  })
);

/**
 * POST /api/child-devices/{id}/link
 * Link a device to the authenticated parent account using registration code and device ID.
 */
router.post(
  '/:id/link',
  validateBody([rules.string('registration_code', true, 6, 20)]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params;
    const { registration_code } = req.body || {};

    // Verify the device exists and the registration code matches
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', id)
      .eq('registration_code', registration_code)
      .single();

    if (deviceError || !device) {
      logger.error('[ChildDevices] Link failed - invalid code', deviceError, {
        userId,
        id,
        registration_code,
      });
      throw new UnauthorizedError('Invalid registration code');
    }

    // Check if already linked
    if (device.parent_user_id) {
      throw new ConflictError('Device is already linked to an account');
    }

    // Link the device to the parent
    const { data: updatedDevice, error: updateError } = await supabaseAdmin
      .from('child_devices')
      .update({
        parent_user_id: userId,
        linked_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError || !updatedDevice) {
      logger.error('[ChildDevices] Link update failed', updateError, { userId, id });
      throw new ConflictError('Failed to link device');
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'child_device_linked',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        child_device_id: id,
        device_id: device.device_id,
        device_name: device.device_name,
      },
    });

    logger.info('[ChildDevices] Device linked', { userId, child_device_id: id });

    res.status(200).json({
      device: updatedDevice,
      message: 'Device linked successfully',
    });
  })
);

/**
 * GET /api/child-devices/:device_id/commands
 * Lista los últimos N comandos de un dispositivo (con estado de ack).
 * Requiere autenticación de padre.
 */
router.get(
  '/:device_id/commands',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { device_id } = req.params;
    const limitParam = req.query['limit'];
    const limit = Math.min(parseInt(typeof limitParam === 'string' ? limitParam : '10', 10), 50);

    // Verificar que el dispositivo pertenece al padre autenticado
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('device_id, device_name, enforcement_status, last_heartbeat_at')
      .eq('device_id', device_id)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      throw new NotFoundError('Dispositivo no encontrado o no pertenece a tu cuenta');
    }

    const { data: commands, error: cmdError } = await supabaseAdmin
      .from('device_commands')
      .select('id, type, status, params, created_at, delivered_at, acked_at, error')
      .eq('device_id', device_id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (cmdError) {
      logger.error('[ChildDevices] Failed to list commands', cmdError, { userId, device_id });
      throw new Error('Error al obtener comandos');
    }

    return res.status(200).json({
      device_id,
      device_name: device.device_name,
      enforcement_status: device.enforcement_status,
      last_seen_at: device.last_heartbeat_at,
      commands: commands || [],
    });
  })
);

/**
 * POST /api/child-devices/{id}/pause
 * Pausa el internet del dispositivo del menor.
 * Encola un comando real 'pause' en device_commands para que el agente Rust lo ejecute.
 * También invalida el unlock token para enforcement inmediato en el heartbeat.
 */
router.post(
  '/:id/pause',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params;

    // Obtener device por id (UUID primario) o por device_id
    const { data: existingDevice, error: fetchError } = await supabaseAdmin
      .from('child_devices')
      .select('id, device_id, device_name, enforcement_status, parent_user_id')
      .or(`id.eq.${id},device_id.eq.${id}`)
      .eq('parent_user_id', userId)
      .single();

    if (fetchError || !existingDevice) {
      logger.error('[ChildDevices] Pause failed - device not found', fetchError, { userId, id });
      throw new NotFoundError('Child device not found');
    }

    // Invalidar unlock token para enforcement inmediato en el próximo heartbeat
    try {
      await invalidateToken(existingDevice.device_id, userId);
    } catch {
      logger.warn('[ChildDevices] Token invalidation failed on pause (non-fatal)', { userId, id });
    }

    // Actualizar enforcement_status en child_devices
    const { data: updatedDevice, error: updateError } = await supabaseAdmin
      .from('child_devices')
      .update({
        enforcement_status: 'paused',
        last_enforcement_update: new Date().toISOString(),
      })
      .or(`id.eq.${id},device_id.eq.${id}`)
      .eq('parent_user_id', userId)
      .select()
      .single();

    if (updateError || !updatedDevice) {
      logger.error('[ChildDevices] Pause update failed', updateError, { userId, id });
      throw new NotFoundError('Child device not found');
    }

    // Encolar comando real para el agente Rust
    const enqueueResult = await enqueueCommand(
      existingDevice.device_id,
      'pause',
      { reason: 'parent_request', timestamp: new Date().toISOString() },
      userId
    );

    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'child_device_paused',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        child_device_id: existingDevice.id,
        device_id: existingDevice.device_id,
        command_id: enqueueResult.command.id,
      },
    });

    logger.info('[ChildDevices] Pause command enqueued for Rust agent', {
      userId,
      child_device_id: existingDevice.id,
      device_id: existingDevice.device_id,
      command_id: enqueueResult.command.id,
    });

    // Notificar inmediatamente vía WebSocket a clientes conectados (Family Dashboard y agentes)
    try {
      const wsServer = getWebSocketServer();
      if (wsServer) {
        wsServer.sendToUser(userId, {
          type: 'device_policy_update',
          data: {
            deviceId: existingDevice.device_id,
            childDeviceId: existingDevice.id,
            action: 'block_now',
            enforcement_status: 'paused',
            timestamp: new Date().toISOString(),
          },
        });
      }
    } catch (wsErr) {
      logger.warn('[ChildDevices] WebSocket notification failed for pause', { error: wsErr });
    }

    return res.status(200).json({
      device: updatedDevice,
      command: enqueueResult.command,
      message: 'Comando pause encolado. El agente lo ejecutará en el próximo heartbeat.',
    });
  })
);

/**
 * POST /api/child-devices/{id}/resume
 * Reanuda el internet del dispositivo del menor.
 * Encola un comando real 'resume' para el agente Rust.
 */
router.post(
  '/:id/resume',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params;

    // Obtener device por id (UUID primario) o por device_id
    const { data: existingDevice, error: fetchError } = await supabaseAdmin
      .from('child_devices')
      .select('id, device_id, device_name, parent_user_id')
      .or(`id.eq.${id},device_id.eq.${id}`)
      .eq('parent_user_id', userId)
      .single();

    if (fetchError || !existingDevice) {
      logger.error('[ChildDevices] Resume failed - device not found', fetchError, { userId, id });
      throw new NotFoundError('Child device not found');
    }

    // Actualizar enforcement_status en child_devices
    const { data: updatedDevice, error: updateError } = await supabaseAdmin
      .from('child_devices')
      .update({
        enforcement_status: 'active',
        last_enforcement_update: new Date().toISOString(),
      })
      .or(`id.eq.${id},device_id.eq.${id}`)
      .eq('parent_user_id', userId)
      .select()
      .single();

    if (updateError || !updatedDevice) {
      logger.error('[ChildDevices] Resume update failed', updateError, { userId, id });
      throw new NotFoundError('Child device not found');
    }

    // Encolar comando real para el agente Rust
    const enqueueResult = await enqueueCommand(
      existingDevice.device_id,
      'resume',
      { reason: 'parent_request', timestamp: new Date().toISOString() },
      userId
    );

    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'child_device_resumed',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        child_device_id: existingDevice.id,
        device_id: existingDevice.device_id,
        command_id: enqueueResult.command.id,
      },
    });

    logger.info('[ChildDevices] Resume command enqueued for Rust agent', {
      userId,
      child_device_id: existingDevice.id,
      device_id: existingDevice.device_id,
      command_id: enqueueResult.command.id,
    });

    // Notificar inmediatamente vía WebSocket a clientes conectados (Family Dashboard y agentes)
    try {
      const wsServer = getWebSocketServer();
      if (wsServer) {
        wsServer.sendToUser(userId, {
          type: 'device_policy_update',
          data: {
            deviceId: existingDevice.device_id,
            childDeviceId: existingDevice.id,
            action: 'resume',
            enforcement_status: 'active',
            timestamp: new Date().toISOString(),
          },
        });
      }
    } catch (wsErr) {
      logger.warn('[ChildDevices] WebSocket notification failed for resume', { error: wsErr });
    }

    return res.status(200).json({
      device: updatedDevice,
      command: enqueueResult.command,
      message: 'Comando resume encolado. El agente lo ejecutará en el próximo heartbeat.',
    });
  })
);

/**
 * DELETE /api/child-devices/{id}
 * Delete (unlink) a child device.
 */
router.delete(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params;

    // Set user_id context for RLS
    await supabaseAdmin.rpc('set_config', { key: 'app.user_id', value: userId });

    // Soft delete by setting is_active = false
    const { data, error } = await supabaseAdmin
      .from('child_devices')
      .update({
        is_active: false,
      })
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      logger.error('[ChildDevices] Delete failed', error, { userId, id });
      throw new NotFoundError('Child device not found');
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'child_device_deleted',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        child_device_id: id,
        device_id: data.device_id,
      },
    });

    logger.info('[ChildDevices] Device deleted', { userId, child_device_id: id });

    res.status(200).json({
      message: 'Device deleted successfully',
    });
  })
);

/**
 * GET /api/child-devices/{id}/screen-time
 * Get screen time data for a child device.
 * Requires parent authentication.
 */
router.get(
  '/:id/screen-time',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params;
    const { date } = req.query || {};

    // Set user_id context for RLS
    await supabaseAdmin.rpc('set_config', { key: 'app.user_id', value: userId });

    // Use today's date if not specified
    const queryDate = date ? String(date) : new Date().toISOString().split('T')[0];

    // Get screen time summary for the date
    const { data: summary, error: summaryError } = await supabaseAdmin
      .from('screen_time_daily_summary')
      .select('*')
      .eq('child_device_id', id)
      .eq('date', queryDate)
      .single();

    if (summaryError && summaryError.code !== 'PGRST116') {
      logger.error('[ChildDevices] Screen time query failed', summaryError, {
        userId,
        id,
        date: queryDate,
      });
      throw new NotFoundError('Child device not found');
    }

    // Get sessions for the date
    const { data: sessions, error: sessionsError } = await supabaseAdmin
      .from('screen_time_sessions')
      .select('*')
      .eq('child_device_id', id)
      .gte('start_time', `${queryDate}T00:00:00Z`)
      .lt('start_time', `${queryDate}T23:59:59Z`)
      .order('start_time', { ascending: true });

    if (sessionsError) {
      logger.error('[ChildDevices] Sessions query failed', sessionsError, {
        userId,
        id,
        date: queryDate,
      });
    }

    res.status(200).json({
      device_id: id,
      date: queryDate,
      total_minutes: summary?.total_minutes || 0,
      session_count: summary?.session_count || 0,
      daily_limit_minutes: summary?.daily_limit_minutes || null,
      limit_exceeded: summary?.limit_exceeded || false,
      sessions: sessions || [],
    });
  })
);

/**
 * POST /api/child-devices/{id}/add-extra-time
 * Add 30 minutes of extra time to the daily screen time limit.
 * Requires parent authentication.
 */
router.post(
  '/:id/add-extra-time',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params;
    const EXTRA_MINUTES = 30;

    // Set user_id context for RLS
    await supabaseAdmin.rpc('set_config', { key: 'app.user_id', value: userId });

    // Verify the device belongs to the user
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('*')
      .eq('id', id)
      .single();

    if (deviceError || !device) {
      logger.error('[ChildDevices] Add extra time failed - device not found', deviceError, {
        userId,
        id,
      });
      throw new NotFoundError('Child device not found');
    }

    // Get today's date
    const today = new Date().toISOString().split('T')[0];

    // Update or insert daily summary with increased limit
    const { data: summary, error: summaryError } = await supabaseAdmin
      .from('screen_time_daily_summary')
      .upsert(
        {
          child_device_id: id,
          date: today,
          daily_limit_minutes: (device.daily_limit_minutes || 120) + EXTRA_MINUTES,
          limit_exceeded: false, // Reset limit exceeded flag when adding extra time
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: 'child_device_id,date',
        }
      )
      .select()
      .single();

    if (summaryError) {
      logger.error('[ChildDevices] Add extra time failed - summary update failed', summaryError, {
        userId,
        id,
      });
      throw new ConflictError('Failed to add extra time');
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'extra_time_added',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        child_device_id: id,
        device_id: device.device_id,
        extra_minutes: EXTRA_MINUTES,
        new_limit: summary.daily_limit_minutes,
      },
    });

    logger.info('[ChildDevices] Extra time added', {
      userId,
      child_device_id: id,
      extra_minutes: EXTRA_MINUTES,
    });

    res.status(200).json({
      device_id: id,
      extra_minutes: EXTRA_MINUTES,
      new_daily_limit: summary.daily_limit_minutes,
      message: `Se agregaron ${EXTRA_MINUTES} minutos de tiempo extra`,
    });
  })
);

// ============================================================================
// FORCE RECONCILE (padre → dispositivo)
// ============================================================================

/**
 * POST /api/child-devices/:device_id/reconcile
 *
 * Permite al padre forzar una reconciliación completa del estado del dispositivo.
 *
 * Qué hace:
 *   1. Cancela todos los comandos pendientes obsoletos (status → 'expired').
 *   2. Encola un comando del tipo actual (pause|resume) según enforcement_status,
 *      garantizando idempotencia: si el agente ya estaba en el estado correcto,
 *      ejecutará el comando y ack-eará sin efecto visible.
 *   3. Evicta todos los nonces activos del device (invalida mensajes firmados
 *      en vuelo de la sesión anterior).
 *   4. Emite un audit log del evento para trazabilidad GDPR.
 *
 * Idempotente: se puede llamar N veces con el mismo resultado final.
 * Reversible:  no borra datos, solo expira comandos y re-encola el estado actual.
 *
 * Requiere autenticación de padre (requireAuth aplicado vía router.use arriba).
 */
router.post(
  '/:device_id/reconcile',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const device_id = req.params['device_id'] as string;

    // ── 1. Verificar propiedad del dispositivo ────────────────────────────
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('id, device_id, device_name, enforcement_status, parent_user_id, is_active')
      .eq('device_id', device_id)
      .eq('parent_user_id', userId)
      .single();

    if (deviceError || !device) {
      logger.warn('[ChildDevices] Reconcile denied - device not found or wrong owner', {
        userId,
        deviceId: device_id,
        event: 'reconcile.denied.not_found',
      });
      throw new NotFoundError('Dispositivo no encontrado o no pertenece a tu cuenta');
    }

    // ── 2. Cancelar comandos pendientes obsoletos ─────────────────────────
    const cancelledCount = await cancelPendingCommands(device_id);

    // ── 3. Determinar comando a encolar según estado actual ───────────────
    //   enforcement_status puede ser 'active' | 'paused' | 'locked'.
    //   Mapeamos a los tipos de comando que el agente entiende.
    const commandType: DeviceCommandType =
      device.enforcement_status === 'paused' ? 'pause' : 'resume';

    const enqueueResult = await enqueueCommand(
      device_id,
      commandType,
      {
        reason: 'force_reconcile',
        reconciled_by: userId,
        reconciled_at: new Date().toISOString(),
      },
      userId
    );

    // ── 4. Evictar nonces activos del dispositivo ─────────────────────────
    //   Invalida cualquier mensaje firmado en vuelo de la sesión anterior.
    const evictedNonces = nonceStore.forceEvict(device_id);

    // ── 5. Audit log ──────────────────────────────────────────────────────
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'device_force_reconciled',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        device_id,
        device_name: device.device_name,
        enforcement_status: device.enforcement_status,
        command_enqueued: commandType,
        command_id: enqueueResult.command.id,
        cancelled_commands: cancelledCount,
        evicted_nonces: evictedNonces,
      },
    });

    logger.info('[ChildDevices] Force reconcile completed', {
      userId,
      deviceId: device_id,
      event: 'reconcile.completed',
      commandId: enqueueResult.command.id,
      commandType,
      cancelledCommands: cancelledCount,
      evictedNonces,
    });

    return res.status(200).json({
      ok: true,
      device_id,
      device_name: device.device_name,
      enforcement_status: device.enforcement_status,
      command_enqueued: {
        id: enqueueResult.command.id,
        type: commandType,
      },
      cancelled_pending_commands: cancelledCount,
      evicted_nonces: evictedNonces,
      message: `Reconciliación forzada completada. Comando '${commandType}' encolado; el agente lo aplicará en el próximo heartbeat.`,
    });
  })
);

// Rate limiter for agent-initiated reports (screen-time summary, self-unlink).
// Per-device keying igual que heartbeat; ventana amplia porque el agente
// reporta su summary en cada ciclo de tracking.
const agentReportRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string => {
    const deviceId = req.params?.['device_id'];
    return typeof deviceId === 'string' && deviceId.length > 0
      ? `agent:${deviceId}`
      : `agent:ip:${ipKeyGenerator(req.ip ?? '')}`;
  },
  handler: (_req: Request, res: Response): void => {
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many agent report requests.',
    });
  },
});

// ============================================================================
// AGENT-INITIATED: SCREEN TIME REPORT + SELF-UNLINK (device auth)
// ============================================================================

/**
 * POST /api/child-devices/{device_id}/screen-time
 * Device agent reports its daily screen-time summary (usage tracker).
 * Auth: device JWT (requireDeviceAuth) + device_id must match JWT claim.
 *
 * El body es el usage_summary del tracker Python:
 *   { today: { date, total_seconds, total_minutes, ... }, weekly: {...}, ... }
 *
 * Se hace upsert de screen_time_daily_summary (el tracker del agente es la
 * fuente de verdad del total diario — NO se insertan sesiones falsas).
 */
router.post(
  '/:device_id/screen-time',
  agentReportRateLimiter,
  requireDeviceAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const device_id = String(req.params.device_id);
    const device = req.device!;

    if (device_id !== device.device_id) {
      throw new UnauthorizedError('device_id does not match authenticated device');
    }

    const body = (req.body || {}) as {
      today?: { date?: string; total_seconds?: number; total_minutes?: number };
    };
    const today = body.today;
    const reportDate =
      typeof today?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today.date)
        ? today.date
        : new Date().toISOString().split('T')[0];
    const totalSeconds = Number(today?.total_seconds ?? 0);
    const totalMinutes = Number.isFinite(totalSeconds)
      ? Math.round(totalSeconds / 60)
      : Math.max(0, Math.round(Number(today?.total_minutes ?? 0)));

    // Resolver el UUID interno de devices_unified (FK de screen_time_*).
    const { data: deviceRecord, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, is_active')
      .eq('device_id', device_id)
      .maybeSingle();

    if (deviceError) {
      logger.error('[ChildDevices] Screen-time report: device lookup failed', deviceError, {
        device_id,
      });
      throw new NotFoundError('Device not found');
    }
    if (!deviceRecord) {
      throw new NotFoundError('Device not found');
    }
    if (deviceRecord.is_active === false) {
      throw new UnauthorizedError('Device is not active');
    }

    const childDeviceId = deviceRecord.id as string;

    // Update-then-insert (no hay unique constraint garantizada en el dump).
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('screen_time_daily_summary')
      .update({ total_minutes: totalMinutes, updated_at: new Date().toISOString() })
      .eq('child_device_id', childDeviceId)
      .eq('date', reportDate)
      .select('id');

    if (updateError) {
      logger.warn('[ChildDevices] Screen-time summary update failed', {
        device_id,
        error: updateError.message,
      });
    }

    if (!updateError && (!updated || updated.length === 0)) {
      const { error: insertError } = await supabaseAdmin
        .from('screen_time_daily_summary')
        .insert({ child_device_id: childDeviceId, date: reportDate, total_minutes: totalMinutes });
      if (insertError) {
        // Race o schema viejo: no fallar el reporte del agente por esto.
        logger.warn('[ChildDevices] Screen-time summary insert failed', {
          device_id,
          error: insertError.message,
        });
      }
    }

    await auditLog(supabaseAdmin, {
      userId: device.user_id,
      eventType: 'device_screen_time_reported',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        device_id,
        date: reportDate,
        total_minutes: totalMinutes,
      },
    });

    return res.status(200).json({
      ok: true,
      device_id,
      date: reportDate,
      total_minutes: totalMinutes,
    });
  })
);

/**
 * POST /api/child-devices/{device_id}/unlink
 * Device agent self-unlink (botón "Desvincular" del tray).
 * Auth: device JWT + device_id must match JWT claim.
 * Soft-delete (is_active=false) en devices_unified y child_devices.
 */
router.post(
  '/:device_id/unlink',
  agentReportRateLimiter,
  requireDeviceAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const device_id = String(req.params.device_id);
    const device = req.device!;

    if (device_id !== device.device_id) {
      throw new UnauthorizedError('device_id does not match authenticated device');
    }

    const now = new Date().toISOString();
    const results = await Promise.all([
      supabaseAdmin
        .from('devices_unified')
        .update({ is_active: false, status: 'unlinked', updated_at: now })
        .eq('device_id', device_id),
      supabaseAdmin
        .from('child_devices')
        .update({ is_active: false, updated_at: now })
        .eq('device_id', device_id),
    ]);

    const failed = results.find((r) => r.error);
    if (failed?.error) {
      logger.error('[ChildDevices] Self-unlink failed', failed.error, { device_id });
      throw new NotFoundError('Device not found');
    }

    await auditLog(supabaseAdmin, {
      userId: device.user_id,
      eventType: 'device_unregister',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { device_id, source: 'device_agent' },
    });

    logger.info('[ChildDevices] Device self-unlinked by agent', { device_id });

    return res.status(200).json({ ok: true, device_id, message: 'Device unlinked' });
  })
);

export default router;

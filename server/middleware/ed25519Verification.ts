/**
 * Ed25519 Signature Verification Middleware
 *
 * Purpose:
 * - Verify Ed25519 signatures on device agent commands
 * - Block unsigned or invalid commands
 * - Track verification failures and implement device blocking
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Requirements: P0 - Device Agent Security
 */

import { Request, Response, NextFunction } from 'express';
import { verifyEd25519SignatureWithTimeout } from '../utils/ed25519.js';
import { getCachedPublicKey, cachePublicKey, invalidatePublicKey } from '../utils/redis.js';
import { createClient } from '@supabase/supabase-js';

// Constants
const SUPABASE_URL_ENV = 'SUPABASE_URL';
const SUPABASE_SERVICE_KEY_ENV = 'SUPABASE_SERVICE_ROLE_KEY';
const FAILURE_THRESHOLD = 3;
const FAILURE_WINDOW_MS = 60 * 1000;
const BLOCK_DURATION_MS = 5 * 60 * 1000;
const DEVICES_TABLE = 'devices_unified';
const SIGNATURE_TIMEOUT_MS = 5000;

const supabaseUrl = process.env[SUPABASE_URL_ENV]!;
const supabaseServiceKey = process.env[SUPABASE_SERVICE_KEY_ENV]!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

const deviceFailures = new Map<string, { count: number; lastFailure: number }>();

// @ts-ignore - Device property added dynamically after verification
interface DeviceCommandRequest extends Request {
  body: {
    deviceId: string;
    command: string;
    signature: string;
    timestamp?: number;
    [key: string]: unknown;
  };
  // @ts-ignore - Device property added dynamically after verification
  device?: {
    id: string;
    publicKey: string;
    isBlocked: boolean;
  };
}

/**
 * Middleware: Verify Ed25519 signature on device commands
 */
export async function verifyDeviceSignature(
  req: DeviceCommandRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { deviceId, command, signature, timestamp } = req.body;

    // Validate required fields
    if (!deviceId || !command || !signature) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: deviceId, command, signature',
      });
      return;
    }

    // Check if device is temporarily blocked
    const failures = deviceFailures.get(deviceId);
    if (failures && failures.count >= FAILURE_THRESHOLD) {
      const timeSinceLastFailure = Date.now() - failures.lastFailure;
      if (timeSinceLastFailure < BLOCK_DURATION_MS) {
        const remainingMs = BLOCK_DURATION_MS - timeSinceLastFailure;
        const remainingMinutes = Math.ceil(remainingMs / 60000);

        console.warn(`[Ed25519] 🚫 Device ${deviceId} is blocked (${failures.count} failures)`);

        res.status(403).json({
          success: false,
          error: `Device temporarily blocked due to repeated verification failures. Try again in ${remainingMinutes} minutes.`,
          blockedUntil: new Date(failures.lastFailure + BLOCK_DURATION_MS).toISOString(),
        });
        return;
      } else {
        // Reset failures after block duration
        deviceFailures.delete(deviceId);
      }
    }

    // Get public key (try cache first, then database)
    let publicKey: string | null = await getCachedPublicKey(deviceId);

    if (!publicKey) {
      // Fetch from database
      const { data: device, error } = await supabase
        .from('devices_unified')
        .select('metadata')
        .eq('id', deviceId)
        .single();

      if (error || !device) {
        console.error(`[Ed25519] ❌ Device ${deviceId} not found`);
        res.status(404).json({
          success: false,
          error: 'Device not found',
        });
        return;
      }

      publicKey = device.metadata?.public_key as string | null;
      if (!publicKey) {
        console.error(`[Ed25519] ❌ Device ${deviceId} has no public key`);
        res.status(404).json({
          success: false,
          error: 'Device public key not found',
        });
        return;
      }

      // Cache public key (90 days TTL)
      await cachePublicKey(deviceId, publicKey, 90 * 24 * 60 * 60);
    }

    // Construct message to verify (command + timestamp if provided)
    const message = timestamp ? `${command}:${timestamp}` : command;

    // Verify signature with 500ms timeout
    const verificationResult = await verifyEd25519SignatureWithTimeout(
      publicKey,
      message,
      signature,
      500
    );

    if (verificationResult.timedOut) {
      console.warn(`[Ed25519] ⏱️  Verification timeout for device ${deviceId}`);

      // Log security event
      await supabase.from('audit_log').insert({
        event_type: 'ed25519_verification_timeout',
        event_timestamp: new Date().toISOString(),
        actor_type: 'device',
        actor_id: deviceId,
        resource_type: 'device_command',
        action: 'verification_timeout',
        additional_metadata: {
          command,
          duration_ms: verificationResult.durationMs,
        },
      });

      res.status(408).json({
        success: false,
        error: 'Signature verification timeout',
      });
      return;
    }

    if (!verificationResult.valid) {
      // ❌ Invalid signature - track failure
      const currentFailures = deviceFailures.get(deviceId) || { count: 0, lastFailure: 0 };

      // Reset count if outside failure window
      if (Date.now() - currentFailures.lastFailure > FAILURE_WINDOW_MS) {
        currentFailures.count = 0;
      }

      currentFailures.count++;
      currentFailures.lastFailure = Date.now();
      deviceFailures.set(deviceId, currentFailures);

      console.warn(
        `[Ed25519] ⚠️  Invalid signature for device ${deviceId} (failures: ${currentFailures.count}/${FAILURE_THRESHOLD})`
      );

      // Log security event
      await supabase.from('audit_log').insert({
        event_type: 'ed25519_verification_failed',
        event_timestamp: new Date().toISOString(),
        actor_type: 'device',
        actor_id: deviceId,
        resource_type: 'device_command',
        action: 'verification_failed',
        additional_metadata: {
          command,
          failures: currentFailures.count,
          blocked: currentFailures.count >= FAILURE_THRESHOLD,
        },
      });

      res.status(401).json({
        success: false,
        error: 'Invalid signature',
        attemptsRemaining: Math.max(0, FAILURE_THRESHOLD - currentFailures.count),
      });
      return;
    }

    // ✅ Valid signature - reset failures and continue
    deviceFailures.delete(deviceId);

    // Log successful verification
    console.log(
      `[Ed25519] ✅ Valid signature for device ${deviceId} (${verificationResult.durationMs.toFixed(2)}ms)`
    );

    // Attach device info to request
    req.device = {
      id: deviceId,
      publicKey,
      isBlocked: false,
    };

    next();
  } catch (error: any) {
    console.error('[Ed25519] ❌ Verification middleware error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}

/**
 * Manually invalidate device public key cache (after key rotation)
 */
export async function invalidateDevicePublicKey(deviceId: string): Promise<void> {
  await invalidatePublicKey(deviceId);
  deviceFailures.delete(deviceId);
  console.log(`[Ed25519] 🔄 Invalidated cache for device ${deviceId}`);
}

/**
 * Get device verification statistics
 */
export function getDeviceVerificationStats(deviceId: string): {
  failureCount: number;
  lastFailure: number | null;
  isBlocked: boolean;
  blockedUntil: string | null;
} {
  const failures = deviceFailures.get(deviceId);

  if (!failures) {
    return {
      failureCount: 0,
      lastFailure: null,
      isBlocked: false,
      blockedUntil: null,
    };
  }

  const timeSinceLastFailure = Date.now() - failures.lastFailure;
  const isBlocked = failures.count >= FAILURE_THRESHOLD && timeSinceLastFailure < BLOCK_DURATION_MS;
  const blockedUntil = isBlocked
    ? new Date(failures.lastFailure + BLOCK_DURATION_MS).toISOString()
    : null;

  return {
    failureCount: failures.count,
    lastFailure: failures.lastFailure,
    isBlocked,
    blockedUntil,
  };
}

export default {
  verifyDeviceSignature,
  invalidateDevicePublicKey,
  getDeviceVerificationStats,
};

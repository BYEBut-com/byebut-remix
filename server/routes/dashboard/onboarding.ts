/**
 * Device Onboarding Routes
 *
 * Endpoints for QR/PIN generation and device registration.
 *
 * Task: 1.13 Create API route structure
 * Routes: 2.4 - 2.7 Implement onboarding endpoints
 */

import { Router } from 'express';
import { requireAccountAccess, type AuthenticatedRequest } from '../../middleware/auth';
import { validate } from '../../schemas/dashboard';
import {
  GenerateQRSchema,
  GeneratePINSchema,
  VerifyOnboardingSchema,
  RegisterDeviceSchema,
  toCanonicalDeviceType,
} from '../../schemas/dashboard';
import { supabaseAdmin } from '../../lib/supabase-server';
import { generateDeviceJWT } from '../../lib/device-jwt';
import { cacheInvalidatePattern } from '../../lib/redis';
import { logger } from '../../services/logger';
import { randomBytes, randomInt, createHash } from 'crypto';
import QRCode from 'qrcode';

const router = Router();

// ============================================
// GENERATE QR CODE
// ============================================

/**
 * POST /api/dashboard/onboarding/qr
 *
 * Generate QR code for device registration
 *
 * Body:
 * - account_id: UUID
 *
 * Returns:
 * - session_id: UUID
 * - qr_data: Base64-encoded QR image
 * - expires_at: 5 minutes from now
 */
router.post('/qr', validate(GenerateQRSchema), requireAccountAccess(), async (req, res) => {
  try {
    const accountId = (req as AuthenticatedRequest).accountId!;
    const userId = (req as AuthenticatedRequest).user!.id;

    logger.debug(`Generating QR code for account=${accountId}`);

    // 1. Generate session token (cryptographically random)
    const sessionToken = randomBytes(32).toString('hex');

    // 2. Create onboarding_session with 5min expiry
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    const { data: session, error: sessionError } = await supabaseAdmin
      .from('onboarding_sessions')
      .insert({
        account_id: accountId,
        created_by_user_id: userId,
        onboarding_method: 'qr_code',
        session_token: sessionToken,
        status: 'pending',
        expires_at: expiresAt.toISOString(),
      })
      .select()
      .single();

    if (sessionError) {
      logger.error('QR session creation failed:', sessionError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to generate QR code',
      });
    }

    // 3. Generate QR code payload (JSON with session token)
    const qrPayload = JSON.stringify({
      type: 'byebut_onboarding',
      session_token: sessionToken,
      account_id: accountId,
      version: '1.0',
    });

    // QR real (imagen PNG en data URI) — antes devolvía el payload en
    // base64 plano, que no es escaneable como QR.
    const qrDataUri = await QRCode.toDataURL(qrPayload, { width: 300, margin: 1 });

    logger.info(`✓ QR code generated for account=${accountId}`);

    res.status(201).json({
      session_id: session.id,
      session_token: sessionToken,
      qr_data: qrDataUri,
      expires_at: expiresAt.toISOString(),
      message: 'QR code generated successfully. Expires in 5 minutes.',
    });
  } catch (error) {
    logger.error('QR generation exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to generate QR code',
    });
  }

  return;
});

// ============================================
// GENERATE PIN CODE
// ============================================

/**
 * POST /api/dashboard/onboarding/pin
 *
 * Generate 6-digit PIN for device registration
 *
 * Body:
 * - account_id: UUID
 *
 * Returns:
 * - pin_code: 6-digit string
 * - session_id: UUID
 * - expires_at: 24 hours from now
 */
router.post('/pin', validate(GeneratePINSchema), requireAccountAccess(), async (req, res) => {
  try {
    const accountId = (req as AuthenticatedRequest).accountId!;
    const userId = (req as AuthenticatedRequest).user!.id;

    logger.debug(`Generating PIN code for account=${accountId}`);

    // 1. Generate random 6-digit PIN
    const pinCode = String(randomInt(0, 1000000)).padStart(6, '0');
    const pinCodeHash = createHash('sha256').update(pinCode).digest('hex');
    const sessionToken = randomBytes(32).toString('hex');

    // 2. Create onboarding_session with 24h expiry
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const { data: session, error: sessionError } = await supabaseAdmin
      .from('onboarding_sessions')
      .insert({
        account_id: accountId,
        created_by_user_id: userId,
        onboarding_method: 'pin_code',
        session_token: sessionToken,
        pin_code: pinCodeHash, // stored as SHA-256 hash, never plaintext
        status: 'pending',
        expires_at: expiresAt.toISOString(),
      })
      .select()
      .single();

    if (sessionError) {
      logger.error('PIN session creation failed:', sessionError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to generate PIN code',
      });
    }

    logger.info(`✓ PIN code generated for account=${accountId}`);

    res.status(201).json({
      session_id: session.id,
      pin_code: pinCode,
      expires_at: expiresAt.toISOString(),
      message: `PIN code: ${pinCode}. Share this with the device owner. Expires in 24 hours.`,
    });
  } catch (error) {
    logger.error('PIN generation exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to generate PIN code',
    });
  }

  return;
});

// ============================================
// VERIFY ONBOARDING
// ============================================

/**
 * POST /api/dashboard/onboarding/verify
 *
 * Verify QR/PIN code and activate session
 *
 * Body:
 * - session_token: string OR pin_code: string
 * - account_id: UUID
 *
 * Returns:
 * - account_id
 * - device_agent_download_url
 * - device_type (for next step)
 */
router.post(
  '/verify',
  validate(VerifyOnboardingSchema),
  requireAccountAccess(),
  async (req, res) => {
    try {
      const { session_token, pin_code } = req.body;
      const accountId = (req as AuthenticatedRequest).accountId!;

      logger.debug(`Verifying onboarding: session_token=${!!session_token}, pin=${!!pin_code}`);

      // 1. Find onboarding_session by token or PIN
      let query = supabaseAdmin
        .from('onboarding_sessions')
        .select('*')
        .eq('account_id', accountId)
        .eq('status', 'pending');

      if (session_token) {
        query = query.eq('session_token', session_token);
      } else if (pin_code) {
        const hashedPin = createHash('sha256').update(pin_code).digest('hex');
        query = query.eq('pin_code', hashedPin); // pin_code column stores SHA-256 hash
      }

      const { data: session, error: sessionError } = await query.single();

      if (sessionError || !session) {
        logger.warn('Onboarding session not found or already used');
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Invalid or expired session',
        });
      }

      // 2. Check if expired
      if (new Date() > new Date(session.expires_at)) {
        logger.warn('Onboarding session expired');
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Session has expired. Generate a new one.',
        });
      }

      // 3. Activate session
      const { data: activatedSession, error: updateError } = await supabaseAdmin
        .from('onboarding_sessions')
        .update({ status: 'active' })
        .eq('id', session.id)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();

      if (updateError) {
        logger.error('Failed to activate session:', updateError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to verify onboarding',
        });
      }
      if (!activatedSession) {
        return res.status(409).json({
          error: 'SESSION_ALREADY_USED',
          message: 'Onboarding session is no longer pending',
        });
      }

      logger.info(`✓ Onboarding verified for session=${session.id}`);

      // 4. Return download URL + account info.
      // URL real: manifest de releases del device-agent (env override).
      // Solo Windows tiene enforcement verificado — no anunciar otras plataformas.
      const backendBase = process.env.BACKEND_URL || process.env.API_URL || '';
      res.status(200).json({
        session_id: session.id,
        account_id: accountId,
        device_agent_download_url:
          process.env.BYEBUT_AGENT_DOWNLOAD_URL ||
          `${backendBase}/api/downloads/info`,
        supported_platforms: ['windows'],
        message: 'Onboarding verified. Download device agent and continue setup.',
      });
    } catch (error) {
      logger.error('Onboarding verification exception:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to verify onboarding',
      });
    }

    return;
  }
);

// ============================================
// REGISTER DEVICE
// ============================================

/**
 * POST /api/dashboard/onboarding/register
 *
 * Complete device registration and issue device JWT
 *
 * Body:
 * - session_token: string
 * - device_uuid: string (hardware identifier)
 * - device_type: 'phone' | 'tablet' | 'computer' | 'smart_tv' | 'console'
 * - device_platform: 'windows' | 'macos' | 'linux' | 'ios' | 'android'
 *
 * Returns:
 * - device_id: assigned device ID
 * - device_jwt: JWT token for device auth
 * - refreshInterval: heartbeat interval in seconds
 */
router.post('/register', validate(RegisterDeviceSchema), async (req, res) => {
  try {
    const { session_token, device_uuid, device_type, device_platform, device_name } = req.body;
    const userId = (req as AuthenticatedRequest).user!.id;

    logger.debug(`Registering device: type=${device_type}, platform=${device_platform}`);

    // 1. Find and validate onboarding_session
    const { data: session, error: sessionError } = await supabaseAdmin
      .from('onboarding_sessions')
      .select('*')
      .eq('session_token', session_token)
      .eq('status', 'active')
      .single();

    if (sessionError || !session) {
      logger.warn('Invalid or expired onboarding session');
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid or expired onboarding session',
      });
    }

    if (session.created_by_user_id !== userId) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Only the user who created this onboarding session can register the device',
      });
    }

    const { data: membership, error: membershipError } = await supabaseAdmin
      .from('account_members')
      .select('account_id')
      .eq('account_id', session.account_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();

    if (membershipError) {
      logger.error('Could not verify device onboarding account access', {
        error: membershipError.message,
        account_id: session.account_id,
        user_id: userId,
      });
      return res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: 'Could not verify account access',
      });
    }

    if (!membership) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have access to this account',
      });
    }

    if (new Date() > new Date(session.expires_at)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Session has expired',
      });
    }

    const completedAt = new Date().toISOString();
    const { data: completedSession, error: completionError } = await supabaseAdmin
      .from('onboarding_sessions')
      .update({ status: 'completed', completed_at: completedAt })
      .eq('id', session.id)
      .eq('status', 'active')
      .select('id')
      .maybeSingle();

    if (completionError) {
      logger.error('Could not consume device onboarding session', {
        error: completionError.message,
        session_id: session.id,
      });
      return res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: 'Could not finalize onboarding session',
      });
    }
    if (!completedSession) {
      return res.status(409).json({
        error: 'SESSION_ALREADY_USED',
        message: 'Onboarding session is no longer active',
      });
    }

    // 2. Create devices_unified record
    const deviceId = `dev-${randomBytes(12).toString('hex')}`;
    const canonicalDeviceType = toCanonicalDeviceType(device_type);

    const { data: device, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .insert({
        device_id: deviceId,
        device_uuid,
        account_id: session.account_id,
        owner_id: userId,
        user_id: userId,
        device_type: canonicalDeviceType,
        device_platform,
        device_name: device_name || `${canonicalDeviceType} (${device_uuid.slice(0, 8)})`,
        status: 'online',
        metadata: {
          onboarding_session_id: session.id,
          registered_at: new Date().toISOString(),
        },
      })
      .select()
      .single();

    if (deviceError) {
      logger.error('Device creation failed:', deviceError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to register device',
      });
    }

    // 3. Generate device JWT
    const deviceJWT = generateDeviceJWT({
      device_id: deviceId,
      account_id: session.account_id,
      user_id: userId,
      device_uuid,
      device_type: canonicalDeviceType,
    });

    // 4. Update onboarding_session
    const { error: updateError } = await supabaseAdmin
      .from('onboarding_sessions')
      .update({
        linked_device_id: deviceId,
      })
      .eq('id', session.id);

    if (updateError) {
      logger.warn('Failed to mark session as completed (non-critical):', {
        error: String(updateError),
      });
    }

    // Invalidate caches
    await cacheInvalidatePattern(`byebut:devices:${session.account_id}`);

    logger.info(`✓ Device registered: ${deviceId} (type=${canonicalDeviceType})`);

    res.status(201).json({
      device_id: deviceId,
      device_jwt: deviceJWT,
      next_heartbeat_seconds: 60,
      message: 'Device registered successfully',
    });
  } catch (error) {
    logger.error('Device registration exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to register device',
    });
  }

  return;
});

export default router;

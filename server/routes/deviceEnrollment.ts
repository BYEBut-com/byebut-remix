/**
 * Device enrollment for the family MVP.
 *
 * The parent creates a short-lived enrollment. The installed agent claims it
 * with the one-time token and receives a device JWT. The parent's JWT never
 * needs to be copied to the child's device.
 */

import crypto from 'node:crypto';
import QRCode from 'qrcode';
import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { generateDeviceJWT } from '../lib/device-jwt.js';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { createLimiter, keyGeneratorIP } from '../middleware/rate-limit.js';

const router = express.Router();

// Brute-force guard para el código de vinculación de 6 dígitos:
// 10 intentos cada 15 minutos por IP (el enrollment expira a los 15 min,
// así que la ventana coincide con la vida útil del código).
const enrollmentCodeLimiter = createLimiter(
  10,
  15,
  keyGeneratorIP(),
  'Demasiados intentos de vinculación. Esperá 15 minutos y probá de nuevo.'
);
const SUPPORTED_PLATFORMS = ['windows', 'macos', 'linux'] as const;
type EnrollmentPlatform = (typeof SUPPORTED_PLATFORMS)[number];

function hashSecret(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function generateManualCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function validPlatform(value: unknown): value is EnrollmentPlatform {
  return typeof value === 'string' && SUPPORTED_PLATFORMS.includes(value as EnrollmentPlatform);
}

interface ClaimBody {
  device_id?: unknown;
  device_name?: unknown;
  agent_version?: unknown;
  os_info?: unknown;
  metadata?: unknown;
}

/**
 * Shared tail of both claim flows: register the device row, mint the device
 * JWT and consume the enrollment. `enrollment` must already be validated
 * (pending + not expired).
 */
async function finalizeEnrollmentClaim(
  enrollment: { id: string; owner_id: string },
  body: ClaimBody,
  res: Response
) {
  const { device_id, device_name, agent_version, os_info, metadata } = body;

  const { data: device, error: deviceError } = await supabaseAdmin
    .from('devices_unified')
    .insert({
      device_id,
      device_type: 'laptop',
      device_name:
        typeof device_name === 'string' && device_name.trim()
          ? device_name.trim()
          : `laptop-${String(device_id).slice(0, 8)}`,
      owner_id: enrollment.owner_id,
      storage_mode: 'local',
      status: 'offline',
      metadata: {
        ...(metadata && typeof metadata === 'object' ? metadata : {}),
        enrollment_id: enrollment.id,
      },
      agent_version: typeof agent_version === 'string' ? agent_version : null,
      os_info: typeof os_info === 'string' ? os_info : null,
    })
    .select('id, device_id, device_type, owner_id')
    .single();

  if (deviceError || !device) {
    logger.error('[Enrollment] Device claim failed', { error: deviceError?.message, device_id });
    return res.status(deviceError?.code === '23505' ? 409 : 500).json({
      error:
        deviceError?.code === '23505' ? 'DEVICE_ALREADY_REGISTERED' : 'DEVICE_REGISTRATION_FAILED',
      message: 'Could not register the device',
    });
  }

  const deviceToken = generateDeviceJWT({
    device_id: device.device_id,
    user_id: device.owner_id,
    device_uuid: device.id,
    device_type: device.device_type,
  });

  const { error: updateError } = await supabaseAdmin
    .from('device_enrollments')
    .update({
      status: 'claimed',
      device_id: device.device_id,
      claimed_at: new Date().toISOString(),
    })
    .eq('id', enrollment.id)
    .eq('status', 'pending');

  if (updateError) {
    logger.error('[Enrollment] Failed to consume enrollment', {
      error: updateError.message,
      enrollmentId: enrollment.id,
    });
    return res
      .status(500)
      .json({ error: 'ENROLLMENT_CONSUME_FAILED', message: 'Could not finalize enrollment' });
  }

  return res.status(201).json({
    device_token: deviceToken,
    device: { id: device.id, device_id: device.device_id, device_type: device.device_type },
  });
}

// The agent uses these endpoints. They must not be behind the parent's auth middleware.
router.post(
  '/claim',
  asyncHandler(async (req: Request, res: Response) => {
    const { enrollment_token, device_id, device_name, agent_version, os_info, metadata } =
      req.body ?? {};

    if (
      typeof enrollment_token !== 'string' ||
      enrollment_token.length < 32 ||
      typeof device_id !== 'string'
    ) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'enrollment_token and device_id are required',
      });
    }

    const { data: enrollment, error: enrollmentError } = await supabaseAdmin
      .from('device_enrollments')
      .select('id, owner_id, platform, status, expires_at')
      .eq('enrollment_token_hash', hashSecret(enrollment_token))
      .maybeSingle();

    if (enrollmentError || !enrollment) {
      return res
        .status(404)
        .json({ error: 'ENROLLMENT_NOT_FOUND', message: 'Enrollment token is invalid' });
    }
    if (enrollment.status !== 'pending' || new Date(enrollment.expires_at) <= new Date()) {
      return res
        .status(410)
        .json({ error: 'ENROLLMENT_EXPIRED', message: 'Enrollment token is no longer valid' });
    }

    return finalizeEnrollmentClaim(enrollment, req.body ?? {}, res);
  })
);

/**
 * POST /api/v1/devices/enrollment/claim-by-code
 *
 * Alternative claim flow for end users: the agent asks for the 6-digit
 * manual code shown in the parent dashboard instead of the long token.
 * Rate-limited per IP — a 6-digit code is brute-forceable otherwise.
 */
router.post(
  '/claim-by-code',
  enrollmentCodeLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { manual_code, device_id, device_name, agent_version, os_info, metadata } =
      req.body ?? {};

    const code = typeof manual_code === 'string' ? manual_code.trim() : '';
    if (!/^\d{6}$/.test(code) || typeof device_id !== 'string' || !device_id) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'manual_code (6 dígitos) and device_id are required',
      });
    }

    const { data: enrollment, error: enrollmentError } = await supabaseAdmin
      .from('device_enrollments')
      .select('id, owner_id, platform, status, expires_at')
      .eq('manual_code_hash', hashSecret(code))
      .maybeSingle();

    if (enrollmentError || !enrollment) {
      return res
        .status(404)
        .json({ error: 'CODE_NOT_FOUND', message: 'Vinculation code is invalid' });
    }
    if (enrollment.status !== 'pending' || new Date(enrollment.expires_at) <= new Date()) {
      return res
        .status(410)
        .json({ error: 'ENROLLMENT_EXPIRED', message: 'Vinculation code is no longer valid' });
    }

    return finalizeEnrollmentClaim(
      enrollment,
      { device_id, device_name, agent_version, os_info, metadata },
      res
    );
  })
);

router.use(requireAuth);

router.post(
  '/start',
  asyncHandler(async (req: Request, res: Response) => {
    const { platform } = req.body ?? {};
    if (!validPlatform(platform)) {
      return res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'platform must be windows, macos, or linux' });
    }

    const enrollmentToken = `enroll_${crypto.randomBytes(32).toString('hex')}`;
    const manualCode = generateManualCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    // El QR codifica /enroll?code=<manual_code>: el padre lo muestra en su
    // pantalla, el hijo lo escanea con el celu y la página /enroll muestra
    // el código de 6 dígitos en grande para tipearlo en el agente.
    const qrPayload = `${process.env.FRONTEND_URL || 'http://localhost:3100'}/enroll?code=${encodeURIComponent(manualCode)}`;
    // QR generado localmente (paquete `qrcode`) — antes se delegaba a
    // api.qrserver.com, que recibe el enrollment_token en la URL (fuga a
    // terceros) y depende de un servicio externo.
    const qrCodeUrl = await QRCode.toDataURL(qrPayload, { width: 300, margin: 1 });

    const { data, error } = await supabaseAdmin
      .from('device_enrollments')
      .insert({
        owner_id: req.user!.id,
        enrollment_token_hash: hashSecret(enrollmentToken),
        manual_code_hash: hashSecret(manualCode),
        platform,
        status: 'pending',
        expires_at: expiresAt,
      })
      .select('id, expires_at')
      .single();

    if (error || !data)
      throw new Error(`Could not create device enrollment: ${error?.message || 'unknown error'}`);

    return res.status(201).json({
      enrollment_id: data.id,
      token: enrollmentToken,
      manual_code: manualCode,
      qr_code_url: qrCodeUrl,
      expires_at: data.expires_at,
    });
  })
);

router.post(
  '/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const { code, enrollment_token: enrollmentToken } = req.body ?? {};
    const candidate = typeof code === 'string' && code.length > 0 ? code : enrollmentToken;
    if (typeof candidate !== 'string')
      return res.status(400).json({ linked: false, error: 'CODE_REQUIRED' });

    const { data: enrollment, error } = await supabaseAdmin
      .from('device_enrollments')
      .select('id, status, expires_at, device_id, platform')
      .eq('owner_id', req.user!.id)
      .or(
        `manual_code_hash.eq.${hashSecret(candidate)},enrollment_token_hash.eq.${hashSecret(candidate)}`
      )
      .maybeSingle();

    if (error || !enrollment) return res.status(404).json({ linked: false, error: 'INVALID_CODE' });
    if (new Date(enrollment.expires_at) <= new Date())
      return res.status(410).json({ linked: false, error: 'ENROLLMENT_EXPIRED' });

    return res.status(200).json({
      linked: enrollment.status === 'claimed' || enrollment.status === 'completed',
      device_info: enrollment.device_id
        ? { id: enrollment.device_id, platform: enrollment.platform, status: enrollment.status }
        : undefined,
    });
  })
);

router.get(
  '/status/:token',
  asyncHandler(async (req: Request, res: Response) => {
    const { data: enrollment, error } = await supabaseAdmin
      .from('device_enrollments')
      .select('status, device_id, platform')
      .eq('owner_id', req.user!.id)
      .eq('enrollment_token_hash', hashSecret(String(req.params.token)))
      .maybeSingle();

    if (error || !enrollment)
      return res.status(404).json({ status: 'not_found', verified: false, device_info: null });

    let deviceInfo = null;
    if (enrollment.device_id) {
      const { data: device } = await supabaseAdmin
        .from('devices_unified')
        .select(
          'device_id, device_type, agent_version, os_info, created_at, last_heartbeat, status'
        )
        .eq('device_id', enrollment.device_id)
        .eq('owner_id', req.user!.id)
        .maybeSingle();
      if (device) {
        deviceInfo = {
          id: device.device_id,
          platform: device.device_type,
          osVersion: device.os_info || 'unknown',
          agentVersion: device.agent_version || 'unknown',
          enrolledAt: device.created_at,
          lastHeartbeat: device.last_heartbeat,
          status: device.status === 'online' ? 'active' : 'offline',
        };
      }
    }

    return res.status(200).json({
      status: enrollment.status,
      verified: enrollment.status === 'claimed' || enrollment.status === 'completed',
      device_info: deviceInfo,
    });
  })
);

router.post(
  '/complete',
  asyncHandler(async (req: Request, res: Response) => {
    const { enrollment_token: enrollmentToken } = req.body ?? {};
    if (typeof enrollmentToken !== 'string')
      return res.status(400).json({ success: false, error: 'TOKEN_REQUIRED' });

    const { data: enrollment, error } = await supabaseAdmin
      .from('device_enrollments')
      .update({ status: 'completed', completed_at: new Date().toISOString() })
      .eq('owner_id', req.user!.id)
      .eq('enrollment_token_hash', hashSecret(enrollmentToken))
      .eq('status', 'claimed')
      .select('device_id')
      .maybeSingle();

    if (error || !enrollment)
      return res.status(404).json({ success: false, error: 'ENROLLMENT_NOT_CLAIMED' });
    return res.status(200).json({ success: true, device_id: enrollment.device_id });
  })
);

export default router;

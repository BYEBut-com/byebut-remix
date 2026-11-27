/**
 * MFA Routes — gestión y challenge de segundo factor.
 *
 * Montado en /api/v1/auth/mfa (loader.ts).
 *
 * Gestión (requieren sesión — requireAuth):
 *   GET  /status               → factores habilitados del usuario
 *   POST /totp/setup           → genera secreto TOTP + QR + backup codes
 *   POST /totp/enable          → {code} confirma el secreto pendiente
 *   POST /totp/disable         → {code} step-up (TOTP/SMS/recovery válido)
 *   POST /sms/setup            → {phoneNumber} envía código por Twilio
 *   POST /sms/enable           → {code} valida y habilita SMS 2FA
 *   POST /sms/disable          → {code} step-up
 *   POST /recovery/regenerate  → nuevos backup codes (devueltos 1 vez)
 *   POST /recovery/verify      → {code} consume un backup code
 *
 * Challenge de login (sin sesión — usan mfa_token del login Express):
 *   POST /challenge/sms/send   → {mfa_token} reenvía código SMS
 *   POST /challenge/verify     → {mfa_token, method, code} canjea la sesión
 *
 * IMPORTANTE (alcance real): esto enforcea MFA únicamente en el login del
 * backend Express (/api/v1/auth/login — dev y clientes API directos). El
 * login web de producción pasa por landing-next/src/app/api/auth/login/
 * route.ts (Supabase Auth directo) y NO consulta mfa_settings — ver
 * docs/STATE.md. No es un segundo sistema de auth: las sesiones emitidas
 * siguen siendo Supabase; MFA es un gate previo sobre el mismo login.
 */

import { Router, Request, Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import {
  getMFAStatus,
  generateTOTPSecret,
  confirmTOTPEnrollment,
  disableTOTP,
  sendSMSCode,
  verifySMSCode,
  enableSMS2FA,
  disableSMS2FA,
  verifyRecoveryCode,
  verifyTOTP,
  regenerateBackupCodes,
} from '../services/mfaService.js';
import {
  verifyMfaChallengeToken,
  peekPendingSession,
  consumePendingSession,
} from '../services/mfaChallenge.js';
import { logger } from '../services/logger.js';

const router = Router();
const SESSION_COOKIE = 'byebut_session';

function setSessionCookie(res: Response, accessToken: string, expiresAt?: number | null): void {
  const cookieOptions: Record<string, unknown> = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
    path: '/',
    maxAge: Math.max(
      0,
      ((expiresAt ?? Math.floor(Date.now() / 1000) + 3600) - Math.floor(Date.now() / 1000)) * 1000
    ),
  };
  if (process.env.NODE_ENV === 'production') {
    cookieOptions.domain = process.env.COOKIE_DOMAIN || '.byebut.com';
  }
  res.cookie(SESSION_COOKIE, accessToken, cookieOptions);
}

function challengeError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ error: code, message });
}

/** Step-up auth para deshabilitar factores: acepta código de cualquier factor activo. */
async function verifyStepUpCode(userId: string, code: string): Promise<boolean> {
  if (await verifyTOTP(userId, code)) return true;
  if (await verifySMSCode(userId, code)) return true;
  if (await verifyRecoveryCode(userId, code)) return true;
  return false;
}

// ─── Gestión (session requerida) ─────────────────────────────────────────────

router.get(
  '/status',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const status = await getMFAStatus(req.user!.id);
    return res.json({ mfa: status });
  })
);

router.post(
  '/totp/setup',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await generateTOTPSecret(req.user!.id);
    // backupCodes se devuelven UNA sola vez — el cliente debe mostrarlos.
    return res.status(201).json({
      secret: result.secret,
      qrCodeUrl: result.qrCodeUrl,
      backupCodes: result.backupCodes,
    });
  })
);

router.post(
  '/totp/enable',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      return challengeError(res, 400, 'VALIDATION_ERROR', 'code must be a 6-digit TOTP');
    }
    const ok = await confirmTOTPEnrollment(req.user!.id, code);
    if (!ok) {
      return challengeError(res, 401, 'INVALID_CODE', 'Invalid or expired TOTP code');
    }
    return res.json({ totpEnabled: true });
  })
);

router.post(
  '/totp/disable',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code || !(await verifyStepUpCode(req.user!.id, code))) {
      return challengeError(res, 401, 'INVALID_CODE', 'Valid second-factor code required');
    }
    const ok = await disableTOTP(req.user!.id);
    return res.json({ disabled: ok });
  })
);

router.post(
  '/sms/setup',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const phone = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber.trim() : '';
    // E.164 básico: + seguido de 8-15 dígitos.
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return challengeError(res, 400, 'VALIDATION_ERROR', 'phoneNumber must be E.164 format');
    }
    const result = await sendSMSCode(phone, req.user!.id);
    if (!result.success) {
      return challengeError(res, 502, 'SMS_SEND_FAILED', result.error || 'SMS send failed');
    }
    return res.json({ smsCodeSent: true, phoneNumber: phone });
  })
);

router.post(
  '/sms/enable',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      return challengeError(res, 400, 'VALIDATION_ERROR', 'code must be a 6-digit SMS code');
    }
    const status = await getMFAStatus(req.user!.id);
    if (!status.smsPhone) {
      return challengeError(res, 400, 'NO_PHONE', 'Call /sms/setup first');
    }
    const ok = await verifySMSCode(req.user!.id, code);
    if (!ok) {
      return challengeError(res, 401, 'INVALID_CODE', 'Invalid or expired SMS code');
    }
    const enabled = await enableSMS2FA(req.user!.id, status.smsPhone);
    return res.json({ smsEnabled: enabled });
  })
);

router.post(
  '/sms/disable',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code || !(await verifyStepUpCode(req.user!.id, code))) {
      return challengeError(res, 401, 'INVALID_CODE', 'Valid second-factor code required');
    }
    const ok = await disableSMS2FA(req.user!.id);
    return res.json({ disabled: ok });
  })
);

router.post(
  '/recovery/regenerate',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    // Step-up: regenerar backup codes exige factor válido (o TOTP recién
    // enrolado aún no está enabled → permitimos si hay totp_secret pendiente
    // solo vía totp/enable; acá exigimos factor activo).
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const status = await getMFAStatus(req.user!.id);
    if (!status.totpEnabled && !status.smsEnabled) {
      return challengeError(res, 400, 'MFA_NOT_ENABLED', 'Enable MFA before regenerating codes');
    }
    if (!code || !(await verifyStepUpCode(req.user!.id, code))) {
      return challengeError(res, 401, 'INVALID_CODE', 'Valid second-factor code required');
    }
    const codes = await regenerateBackupCodes(req.user!.id);
    return res.json({ backupCodes: codes });
  })
);

router.post(
  '/recovery/verify',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code) {
      return challengeError(res, 400, 'VALIDATION_ERROR', 'code required');
    }
    const ok = await verifyRecoveryCode(req.user!.id, code);
    return res.json({ valid: ok });
  })
);

// ─── Challenge de login (sin sesión — mfa_token) ─────────────────────────────

router.post(
  '/challenge/sms/send',
  asyncHandler(async (req: Request, res: Response) => {
    const mfaToken = typeof req.body?.mfa_token === 'string' ? req.body.mfa_token : '';
    const challenge = mfaToken ? verifyMfaChallengeToken(mfaToken) : null;
    if (!challenge) {
      return challengeError(
        res,
        401,
        'INVALID_MFA_TOKEN',
        'Login challenge expired — sign in again'
      );
    }

    const status = await getMFAStatus(challenge.userId);
    if (!status.smsEnabled || !status.smsPhone) {
      return challengeError(res, 400, 'SMS_NOT_ENABLED', 'SMS 2FA is not enabled for this account');
    }

    const result = await sendSMSCode(status.smsPhone, challenge.userId);
    if (!result.success) {
      return challengeError(res, 502, 'SMS_SEND_FAILED', result.error || 'SMS send failed');
    }
    return res.json({ smsCodeSent: true });
  })
);

router.post(
  '/challenge/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const mfaToken = typeof req.body?.mfa_token === 'string' ? req.body.mfa_token : '';
    const method = req.body?.method;
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    const challenge = mfaToken ? verifyMfaChallengeToken(mfaToken) : null;
    if (!challenge) {
      return challengeError(
        res,
        401,
        'INVALID_MFA_TOKEN',
        'Login challenge expired — sign in again'
      );
    }

    // Peek (no consume): un código inválido no quema el challenge — el
    // usuario puede reintentar dentro de los 5 minutos.
    const pending = peekPendingSession(challenge.jti);
    if (!pending) {
      return challengeError(
        res,
        401,
        'CHALLENGE_EXPIRED',
        'Login challenge expired — sign in again'
      );
    }

    let ok = false;
    if (method === 'totp') {
      ok = /^\d{6}$/.test(code) && (await verifyTOTP(challenge.userId, code));
    } else if (method === 'sms') {
      ok = /^\d{6}$/.test(code) && (await verifySMSCode(challenge.userId, code));
    } else if (method === 'recovery') {
      ok = !!code && (await verifyRecoveryCode(challenge.userId, code));
    } else {
      return challengeError(
        res,
        400,
        'VALIDATION_ERROR',
        "method must be 'totp' | 'sms' | 'recovery'"
      );
    }

    if (!ok) {
      await auditLog(supabaseAdmin, {
        userId: challenge.userId,
        eventType: 'login_mfa_failure',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: 'INVALID_MFA_CODE',
        additionalMetadata: { method },
      });
      return challengeError(res, 401, 'INVALID_CODE', 'Invalid or expired verification code');
    }

    // Éxito: consumir el pending (una sola vez) y emitir la sesión.
    const session = consumePendingSession(challenge.jti);
    if (!session) {
      return challengeError(
        res,
        401,
        'CHALLENGE_EXPIRED',
        'Login challenge expired — sign in again'
      );
    }
    const issued = session;

    // Éxito: emitir la sesión Supabase retenida + cookie, igual que /login.
    await auditLog(supabaseAdmin, {
      userId: challenge.userId,
      eventType: 'login_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { mfa: true, method },
    });

    setSessionCookie(res, issued.accessToken, issued.expiresAt);

    return res.status(200).json({
      message: 'Login successful',
      userId: issued.userId,
      email: issued.email,
      displayName: issued.displayName,
      token: issued.accessToken,
      refreshToken: issued.refreshToken,
      user: issued.user,
      expiresAt: issued.expiresAt ? new Date(issued.expiresAt * 1000).toISOString() : null,
    });
  })
);

export default router;

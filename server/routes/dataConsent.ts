/**
 * ByeBut Backend - Data Consent Routes
 *
 * Endpoints de opt-in/opt-out de data economy:
 *  - POST   /api/v1/data-consent/opt-in    → registrar consentimiento y emitir reward inicial
 *  - DELETE /api/v1/data-consent/opt-out   → revocar consentimiento y completar rewards pendientes
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §18.1
 */

import express, { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import { asyncHandler, BadRequestError, UnauthorizedError } from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import {
  recordDataConsent,
  revokeDataConsent,
  isDeviceEligibleForDataOptIn,
} from '../services/dataEconomyService.js';
import { recordBYETransaction } from '../services/byeTokenService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMAS DE VALIDACIÓN (Zod)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Solicitud de opt-in
 */
const OptInRequestSchema = z.object({
  device_id: z.string(),
  consent_version: z.string().default('1.0'),
});

type OptInRequest = z.infer<typeof OptInRequestSchema>;

/**
 * Respuesta de opt-in
 */
const OptInResponseSchema = z.object({
  success: z.boolean(),
  device_id: z.string(),
  consented_at: z.string().datetime(),
  initial_reward_bye: z.number().nonnegative(),
});

type OptInResponse = z.infer<typeof OptInResponseSchema>;

/**
 * Respuesta de opt-out
 */
const OptOutResponseSchema = z.object({
  success: z.boolean(),
  revoked_at: z.string().datetime(),
  pending_rewards_completed: z.number().nonnegative(),
  pending_rewards_calculation: z.enum(['computed', 'not_implemented']).optional(),
});

type OptOutResponse = z.infer<typeof OptOutResponseSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Requiere autenticación (JWT de usuario)
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: POST /api/v1/data-consent/opt-in
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Registra el consentimiento de data opt-in para un dispositivo.
 * Valida que el dispositivo sea elegible (no local mode).
 * Emite un reward inicial de $BYE al usuario.
 *
 * Body requerido:
 * {
 *   "device_id": "device-123",
 *   "consent_version": "1.0"
 * }
 *
 * Respuesta (200):
 * {
 *   "success": true,
 *   "device_id": "device-123",
 *   "consented_at": "2026-09-04T12:00:00Z",
 *   "initial_reward_bye": 50.00
 * }
 *
 * Errores:
 * - 400: device_id inválido o dispositivo no elegible (local mode)
 * - 401: Sin JWT válido
 */
router.post(
  '/opt-in',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body con Zod
    let body: OptInRequest;
    try {
      body = OptInRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Verificar que el dispositivo existe y pertenece al usuario
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, device_id, storage_mode')
      .eq('device_id', body.device_id)
      .eq('user_id', userId)
      .single();

    if (deviceError || !device) {
      logger.warn('[DataConsentRouter] Device not found for opt-in', {
        userId,
        deviceId: body.device_id,
        error: deviceError?.message,
      });
      throw new BadRequestError('Device not found or does not belong to user', 'DEVICE_NOT_FOUND');
    }

    // Verificar elegibilidad del dispositivo (no local mode)
    const isEligible = await isDeviceEligibleForDataOptIn(body.device_id);
    if (!isEligible) {
      throw new BadRequestError(
        'Device is not eligible for data opt-in (local mode or not found)',
        'DEVICE_LOCAL_MODE_INELIGIBLE'
      );
    }

    // Registrar consentimiento
    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
    await recordDataConsent(userId, body.consent_version, ipAddress);

    // Emitir reward inicial de $BYE (50 BYE por opt-in)
    const initialReward = 50.0;
    await recordBYETransaction({
      user_id: userId,
      amount_bye: initialReward,
      reason: 'data_opt_in' as any,
      reference_id: `opt_in_${body.device_id}_${Date.now()}`,
    });

    const response: OptInResponse = {
      success: true,
      device_id: body.device_id,
      consented_at: new Date().toISOString(),
      initial_reward_bye: initialReward,
    };

    logger.info('[DataConsentRouter] Data opt-in registered', {
      userId,
      deviceId: body.device_id,
      initialReward,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: DELETE /api/v1/data-consent/opt-out
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Revoca el consentimiento de data opt-in del usuario.
 * Completa cualquier reward pendiente devengado.
 *
 * Respuesta (200):
 * {
 *   "success": true,
 *   "revoked_at": "2026-09-04T12:00:00Z",
 *   "pending_rewards_completed": 125.50
 * }
 *
 * Errores:
 * - 401: Sin JWT válido
 * - 404: No hay consentimiento activo para revocar
 */
router.delete(
  '/opt-out',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Verificar que existe un consentimiento activo
    const { data: consent, error: consentError } = await supabaseAdmin
      .from('data_consent_records')
      .select('id, user_id')
      .eq('user_id', userId)
      .is('revoked_at', null)
      .single();

    if (consentError || !consent) {
      logger.warn('[DataConsentRouter] No active consent found for opt-out', {
        userId,
        error: consentError?.message,
      });
      throw new BadRequestError('No active consent to revoke', 'NO_ACTIVE_CONSENT');
    }

    // No existe ledger de rewards pendientes por opt-out: distinguir
    // "no hay recompensas pendientes" de "cálculo no implementado".
    const pendingRewards = 0;
    const pendingRewardsCalculated = false; // TODO: ledger real de rewards pendientes

    // Revocar consentimiento
    await revokeDataConsent(userId);

    // Completar rewards pendientes (emitir última transacción)
    if (pendingRewardsCalculated && pendingRewards > 0) {
      await recordBYETransaction({
        user_id: userId,
        amount_bye: pendingRewards,
        reason: 'b2b_distribution' as any,
        reference_id: `opt_out_final_${Date.now()}`,
      });
    }

    const response: OptOutResponse = {
      success: true,
      revoked_at: new Date().toISOString(),
      pending_rewards_completed: pendingRewards,
      // pending_rewards_calculated=false → el 0 no es un cálculo, es "no implementado".
      pending_rewards_calculation: pendingRewardsCalculated ? 'computed' : 'not_implemented',
    };

    logger.info('[DataConsentRouter] Data opt-out completed', {
      userId,
      pendingRewards,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

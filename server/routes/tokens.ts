/**
 * ByeBut Backend - Token Routes
 *
 * Endpoints de gestión de tokens $BYE:
 *  - GET  /api/v1/tokens/balance    → balance actual, staked, available
 *  - POST /api/v1/tokens/stake      → crear posición de staking
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §13.1
 */

import express, { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import { asyncHandler, BadRequestError, UnauthorizedError } from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import {
  getUserBYEBalance,
  recordBYETransaction,
  RewardReasonSchema,
  checkTreasuryBalance,
} from '../services/byeTokenService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMAS DE VALIDACIÓN (Zod)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Respuesta de balance de tokens
 */
const TokenBalanceResponseSchema = z.object({
  balance_bye: z.number().nonnegative(),
  staked_bye: z.number().nonnegative(),
  available_bye: z.number().nonnegative(),
  last_transaction_at: z.string().datetime().nullable(),
});

type TokenBalanceResponse = z.infer<typeof TokenBalanceResponseSchema>;

/**
 * Solicitud para staking
 */
const StakeRequestSchema = z.object({
  amount_bye: z.number().positive(),
});

type StakeRequest = z.infer<typeof StakeRequestSchema>;

/**
 * Respuesta de staking
 */
const StakeResponseSchema = z.object({
  staked_amount: z.number().positive(),
  position_id: z.string().uuid(),
  started_at: z.string().datetime(),
});

type StakeResponse = z.infer<typeof StakeResponseSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Requiere autenticación (JWT de usuario)
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: GET /api/v1/tokens/balance
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retorna el balance de tokens $BYE del usuario:
 * - balance total
 * - cantidad staked
 * - cantidad disponible (no staked)
 * - fecha de última transacción
 *
 * Respuesta (200):
 * {
 *   "balance_bye": 1500.50,
 *   "staked_bye": 500.00,
 *   "available_bye": 1000.50,
 *   "last_transaction_at": "2026-09-04T12:00:00Z"
 * }
 *
 * Errores:
 * - 401: Sin JWT válido
 */
router.get(
  '/balance',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Obtener balance total
    const balance = await getUserBYEBalance(userId);

    // Obtener cantidad staked (de staking_positions)
    const { data: stakingData, error: stakingError } = await supabaseAdmin
      .from('staking_positions')
      .select('staked_amount')
      .eq('user_id', userId)
      .eq('is_active', true);

    const staked = stakingError
      ? 0
      : (stakingData || []).reduce((sum, row) => sum + (row.staked_amount || 0), 0);

    // Obtener última transacción
    const { data: lastTx, error: txError } = await supabaseAdmin
      .from('bye_token_transactions')
      .select('created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    const lastTransactionAt = txError ? null : lastTx?.created_at || null;

    const response: TokenBalanceResponse = {
      balance_bye: balance,
      staked_bye: staked,
      available_bye: balance - staked,
      last_transaction_at: lastTransactionAt,
    };

    logger.info('[TokensRouter] Balance retrieved', { userId, balance });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: POST /api/v1/tokens/stake
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea una nueva posición de staking de tokens $BYE.
 * Valida que el usuario tenga suficiente balance disponible.
 *
 * Body requerido:
 * {
 *   "amount_bye": 100.50
 * }
 *
 * Respuesta (200):
 * {
 *   "staked_amount": 100.50,
 *   "position_id": "uuid-123",
 *   "started_at": "2026-09-04T12:00:00Z"
 * }
 *
 * Errores:
 * - 400: amount_bye <= 0 o insuficiente balance
 * - 401: Sin JWT válido
 */
router.post(
  '/stake',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body con Zod
    let body: StakeRequest;
    try {
      body = StakeRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Verificar balance disponible
    const balance = await getUserBYEBalance(userId);

    const { data: stakingData, error: stakingError } = await supabaseAdmin
      .from('staking_positions')
      .select('staked_amount')
      .eq('user_id', userId)
      .eq('is_active', true);

    const staked = stakingError
      ? 0
      : (stakingData || []).reduce((sum, row) => sum + (row.staked_amount || 0), 0);
    const available = balance - staked;

    if (body.amount_bye > available) {
      throw new BadRequestError(
        `Insufficient balance. Available: ${available}, requested: ${body.amount_bye}`,
        'INSUFFICIENT_BALANCE'
      );
    }

    // Verificar alerta de treasury (si está configurado)
    const treasuryMinBalance = parseFloat(process.env.SOLANA_TREASURY_MIN_BALANCE || '0');
    const treasuryCurrentBalance = parseFloat(
      process.env.SOLANA_TREASURY_CURRENT_BALANCE || '1000000'
    );

    if (treasuryMinBalance > 0) {
      try {
        checkTreasuryBalance(treasuryMinBalance, treasuryCurrentBalance);
      } catch (err) {
        logger.error('[TokensRouter] Treasury balance critical', {
          min: treasuryMinBalance,
          current: treasuryCurrentBalance,
        });
        throw new BadRequestError(
          'Staking temporarily unavailable due to treasury constraints',
          'TREASURY_CONSTRAINT'
        );
      }
    }

    // Registrar transacción de staking (debitar del balance)
    const txId = await recordBYETransaction({
      user_id: userId,
      amount_bye: body.amount_bye,
      reason: 'staking_reward' as any, // TODO: agregar 'staking' a RewardReasonSchema
      reference_id: `stake_${Date.now()}`,
    });

    // Crear posición de staking
    const { data: position, error: positionError } = await supabaseAdmin
      .from('staking_positions')
      .insert({
        user_id: userId,
        staked_amount: body.amount_bye,
        apy_decimal: 0.1, // 10% APY default
        started_at: new Date().toISOString(),
        last_reward_at: null,
        is_active: true,
      })
      .select('id')
      .single();

    if (positionError || !position) {
      logger.error('[TokensRouter] Failed to create staking position', {
        userId,
        error: positionError?.message,
      });
      throw new Error('Failed to create staking position');
    }

    const response: StakeResponse = {
      staked_amount: body.amount_bye,
      position_id: position.id,
      started_at: new Date().toISOString(),
    };

    logger.info('[TokensRouter] Staking position created', {
      userId,
      amount: body.amount_bye,
      positionId: position.id,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

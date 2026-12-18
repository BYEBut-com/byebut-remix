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
import { extractJWT, authenticateUser, requireAdmin } from '../middleware/auth.js';
import {
  asyncHandler,
  BadRequestError,
  UnauthorizedError,
  ServiceUnavailableError,
} from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import {
  getUserTokenBalance,
  getUserBYETransactionHistory,
  RewardReasonSchema,
  checkTreasuryBalance,
} from '../services/byeTokenService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { manualStakingDistribution } from '../cron/stakingApyCron.js';
import { getByeRatePerUsd } from '../services/byePricing.js';
import {
  BYE_TOPUP_PACKS,
  getTopupPack,
  createTopupCheckout,
  packByeAmount,
  refundTopupOrder,
} from '../services/byeTopup.js';
import {
  BYE_SPEND_ITEMS,
  SpendRequestSchema,
  spendBYE,
  getSpendHistory,
} from '../services/byeSpend.js';
import { createLimiter, rateLimitService } from '../middleware/rate-limit.js';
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

    // Balance total: recompensas + transferencias recibidas - enviadas
    const balance = await getUserTokenBalance(userId);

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
// ENDPOINT 3: GET /api/v1/tokens/transactions
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Historial de transacciones $BYE del usuario (rewards, staking, etc.).
 *
 * Query params:
 * - limit: máximo de resultados (default 20, máx 100)
 * - offset: paginación (default 0)
 *
 * Respuesta (200):
 * {
 *   "transactions": [
 *     {
 *       "id": "uuid",
 *       "amount_bye": 10.5,
 *       "reason": "wellness_achievement",
 *       "reference_id": "achievement_id",
 *       "tx_hash": null,
 *       "created_at": "2026-09-04T12:00:00Z"
 *     }
 *   ],
 *   "limit": 20,
 *   "offset": 0
 * }
 */
router.get(
  '/transactions',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '20'), 10) || 20, 1), 100);
    const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);

    // getUserBYETransactionHistory devuelve las últimas N ordenadas desc;
    // para soportar offset traemos limit+offset y recortamos.
    const rows = await getUserBYETransactionHistory(userId, offset + limit);
    const transactions = rows.slice(offset, offset + limit);

    res.status(200).json({ transactions, limit, offset });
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

    // Staking atómico en Postgres: advisory lock + validación de saldo + insert
    // en una sola transacción (mismo RPC que /api/v1/layer2/stake)
    const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc('wallet_stake_atomic', {
      p_user_id: userId,
      p_amount: body.amount_bye,
    });

    if (rpcError) {
      logger.error('[TokensRouter] Stake RPC failed', {
        userId,
        error: rpcError.message,
      });
      throw new Error('Failed to create staking position');
    }

    const stakeResult = rpcResult as {
      ok: boolean;
      error?: string;
      position_id?: string;
      available?: number;
    };

    if (!stakeResult.ok) {
      if (stakeResult.error === 'INSUFFICIENT_BALANCE') {
        throw new BadRequestError(
          `Insufficient balance. Available: ${stakeResult.available}, requested: ${body.amount_bye}`,
          'INSUFFICIENT_BALANCE'
        );
      }
      throw new Error(`Stake failed: ${stakeResult.error ?? 'unknown'}`);
    }

    const response: StakeResponse = {
      staked_amount: body.amount_bye,
      position_id: stakeResult.position_id as string,
      started_at: new Date().toISOString(),
    };

    logger.info('[TokensRouter] Staking position created', {
      userId,
      amount: body.amount_bye,
      positionId: stakeResult.position_id,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// TOP-UP DE $BYE (Modelo A — carga única vía Mercado Pago)
// ═══════════════════════════════════════════════════════════════════════════════

/** 10 top-ups por hora por usuario — el cap diario en USD es el límite real. */
const topupLimiter = createLimiter(
  10,
  60,
  rateLimitService.keyGenerators.user(),
  'Too many top-up attempts. Please try again later.'
);

/**
 * GET /api/v1/tokens/topup/packs
 * Catálogo de packs de carga con la tasa BYE/USD vigente.
 */
router.get(
  '/topup/packs',
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const rate = await getByeRatePerUsd();
    const packs = await Promise.all(
      BYE_TOPUP_PACKS.map(async (p) => ({
        id: p.id,
        label: p.label,
        amount_usd: p.amountUsd,
        bonus_pct: p.bonusPct,
        amount_bye: await packByeAmount(p),
      }))
    );
    res.status(200).json({ packs, bye_per_usd: rate });
  })
);

/**
 * POST /api/v1/tokens/topup
 * Body: { "pack_id": "small" | "medium" | "large" }
 * Crea la orden y devuelve la URL de checkout de Mercado Pago.
 * El crédito se confirma por webhook (wallet_topup_credit_atomic).
 */
router.post(
  '/topup',
  topupLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const packId = typeof req.body?.pack_id === 'string' ? req.body.pack_id : '';
    if (!getTopupPack(packId)) {
      throw new BadRequestError(
        `Invalid pack_id. Valid: ${BYE_TOPUP_PACKS.map((p) => p.id).join(', ')}`,
        'INVALID_PACK'
      );
    }

    try {
      const result = await createTopupCheckout(userId, packId, req.user?.email || '');
      res.status(201).json({
        success: true,
        order_id: result.orderId,
        checkout_url: result.checkoutUrl,
        amount_bye: result.amountBye,
        amount_usd: result.amountUsd,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('DAILY_CAP_EXCEEDED')) {
        throw new BadRequestError(
          'Daily top-up limit reached. Try again tomorrow.',
          'DAILY_CAP_EXCEEDED'
        );
      }
      if (msg === 'TOPUP_CHECK_FAILED' || msg === 'ORDER_CREATE_FAILED') {
        throw new Error('Failed to create top-up order');
      }
      throw err;
    }
  })
);

/**
 * GET /api/v1/tokens/topup/orders
 * Historial de órdenes de carga del usuario (para estado post-redirect).
 */
router.get(
  '/topup/orders',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const { data, error } = await supabaseAdmin
      .from('bye_topup_orders')
      .select('id, pack_id, amount_bye, amount_usd, status, created_at, credited_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      logger.error('[TokensRouter] topup orders query failed', {
        userId,
        error: error.message,
      });
      throw new Error('Failed to fetch top-up orders');
    }

    res.status(200).json({ orders: data || [] });
  })
);

/** Reembolsos de top-up: 5 por hora por usuario (operación sensible, dinero real). */
const refundLimiter = createLimiter(
  5,
  60,
  rateLimitService.keyGenerators.user(),
  'Too many refund attempts. Please try again later.'
);

/**
 * POST /api/v1/tokens/topup/:orderId/refund
 * Reembolsa un top-up acreditado SI NUNCA fue consumido (spec
 * PAYMENTS_INTERNAL_SPEC §6.1): refund MP al valor pagado + clawback del
 * BYE a Treasury, una sola vez. 409 si la orden no es refundable
 * (pending/failed) o si hubo consumo; 404 si no existe/no es del usuario.
 */
router.post(
  '/topup/:orderId/refund',
  refundLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const orderId = String(req.params.orderId ?? '');
    if (!/^[0-9a-fA-F-]{36}$/.test(orderId)) {
      throw new BadRequestError('Invalid order id', 'INVALID_ORDER_ID');
    }

    const result = await refundTopupOrder(userId, orderId);
    if (!result.ok) {
      const err = result.error ?? 'UNKNOWN';
      if (err === 'ORDER_NOT_FOUND') {
        res.status(404).json({ success: false, error: 'ORDER_NOT_FOUND' });
        return;
      }
      if (err === 'NOT_REFUNDABLE' || err.startsWith('LEDGER_')) {
        res.status(409).json({
          success: false,
          error: err === 'NOT_REFUNDABLE' ? 'NOT_REFUNDABLE' : 'REFUND_LEDGER_REJECTED',
          detail: err,
        });
        return;
      }
      if (err === 'MP_REFUND_FAILED') {
        throw new Error('Failed to process refund with payment provider');
      }
      throw new Error('Failed to process refund');
    }

    res.status(result.alreadyRefunded ? 200 : 201).json({
      success: true,
      already_refunded: result.alreadyRefunded ?? false,
      amount_usd: result.amountUsd,
      amount_bye: result.amountBye,
      tx_id: result.txId,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// SPEND DE $BYE — consumo de features (ByeBut Pay, docs/PAYMENTS_INTERNAL_SPEC.md)
// ═══════════════════════════════════════════════════════════════════════════════

/** 30 spends por hora por usuario — el saldo es el límite real. */
const spendLimiter = createLimiter(
  30,
  60,
  rateLimitService.keyGenerators.user(),
  'Too many spend attempts. Please try again later.'
);

/**
 * GET /api/v1/tokens/spend/catalog
 * Catálogo de items consumibles con precios $BYE vigentes (server-side SSOT).
 */
router.get(
  '/spend/catalog',
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    res.status(200).json({
      items: BYE_SPEND_ITEMS.map((i) => ({
        id: i.id,
        label: i.label,
        description: i.description,
        unit: i.unit,
        unit_bye: i.unit_bye,
      })),
    });
  })
);

/**
 * POST /api/v1/tokens/spend
 * Body: { "item_id": "oracle_prediction", "quantity"?: 1, "reference_id"?: "..." }
 * Débito atómico vía wallet_bye_spend_atomic (lock + saldo + débito a
 * Treasury + evento en una tx). Idempotente por (user_id, reference_id).
 */
router.post(
  '/spend',
  spendLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    let body;
    try {
      body = SpendRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    try {
      const result = await spendBYE(userId, body);
      res.status(result.already_spent ? 200 : 201).json({
        success: true,
        already_spent: result.already_spent ?? false,
        spend_id: result.spend_id,
        tx_id: result.tx_id,
        new_available: result.new_available,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('INVALID_ITEM')) {
        throw new BadRequestError(
          `Unknown spend item. Valid: ${BYE_SPEND_ITEMS.map((i) => i.id).join(', ')}`,
          'INVALID_ITEM'
        );
      }
      if (msg === 'SPEND_INSUFFICIENT_BALANCE') {
        throw new BadRequestError('Insufficient $BYE balance', 'INSUFFICIENT_BALANCE');
      }
      if (msg === 'SPEND_WALLET_NOT_FOUND') {
        throw new BadRequestError('Wallet not found', 'WALLET_NOT_FOUND');
      }
      if (msg === 'TREASURY_NOT_CONFIGURED') {
        throw new ServiceUnavailableError(
          '$BYE payments are not configured on this deployment',
          'TREASURY_NOT_CONFIGURED'
        );
      }
      throw new Error('Failed to process spend');
    }
  })
);

/**
 * GET /api/v1/tokens/spend/history
 * Historial de consumos $BYE del usuario (metering/auditoría).
 */
router.get(
  '/spend/history',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '20'), 10) || 20, 1), 100);
    const events = await getSpendHistory(userId, limit);
    res.status(200).json({ events });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT ADMIN: POST /api/v1/tokens/staking/distribute
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Dispara manualmente la distribución de rewards de staking.
 * El cron diario corre solo en producción (o con ENABLE_BACKGROUND_JOBS=true);
 * este endpoint permite ejecutarla on-demand en dev/staging o ante incidentes.
 * Requiere rol admin/owner. Idempotente: advisory lock + ventana de 23h por posición.
 */
router.post(
  '/staking/distribute',
  requireAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const result = await manualStakingDistribution();
    res.status(200).json(result);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

/**
 * ByeBut Backend - Layer 2 Wallet Routes
 *
 * Endpoints de gestión de billeteras Layer 2 ($BYE token):
 *  - POST /api/v1/layer2/wallet/create          → crear nueva billetera
 *  - GET  /api/v1/layer2/wallet/{address}       → obtener balance
 *  - POST /api/v1/layer2/transfer               → transferir tokens
 *  - POST /api/v1/layer2/stake                  → staking
 *  - GET  /api/v1/layer2/transfers              → historial P2P
 *  - POST /api/v1/layer2/bridge/settle-l1       → liquidación L1 de recibos
 *
 * Spec: Phase 3 - Token $BYE and Staking (Layer 2 implementation)
 */

import express, { Response } from 'express';
import crypto from 'crypto';
import { z, ZodError } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import {
  asyncHandler,
  BadRequestError,
  UnauthorizedError,
  NotFoundError,
  ServiceUnavailableError,
} from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { FAMILY_PRICING } from '../config/pricing.js';
import { getUserTokenBalance } from '../services/byeTokenService.js';
import { getByeRatePerUsd } from '../services/byePricing.js';
import { requireTreasuryAddress } from '../services/byeSpend.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS OFF-CHAIN ($BYE ledger en Postgres)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Dirección determinista de 64 hex chars derivada del user_id.
 * Estable entre requests — no requiere generar/almacenar claves.
 */
function deriveWalletAddress(userId: string): string {
  return crypto.createHash('sha256').update(`byebut-wallet:${userId}`).digest('hex');
}

/** Total $BYE en posiciones de staking activas del usuario. */
async function getStakedAmount(userId: string): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('staking_positions')
    .select('staked_amount')
    .eq('user_id', userId)
    .eq('is_active', true);

  if (error) {
    logger.error('[Layer2WalletRouter] Staking query failed', { userId, error: error.message });
    return 0;
  }
  return (data || []).reduce((sum, row) => sum + Number(row.staked_amount || 0), 0);
}

/** Devuelve la billetera del usuario, creándola si no existe (idempotente). */
async function ensureWallet(
  userId: string
): Promise<{ wallet_address: string; created_at: string }> {
  const { data: existing } = await supabaseAdmin
    .from('bye_wallets')
    .select('wallet_address, created_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (existing) return existing;

  const address = deriveWalletAddress(userId);
  const { data: created, error } = await supabaseAdmin
    .from('bye_wallets')
    .insert({ user_id: userId, wallet_address: address })
    .select('wallet_address, created_at')
    .single();

  if (!error && created) return created;

  // Race o tabla inexistente → reintentar lectura (otro request pudo crearla)
  const { data: again } = await supabaseAdmin
    .from('bye_wallets')
    .select('wallet_address, created_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (again) return again;

  throw new Error(`Failed to create wallet: ${error?.message ?? 'unknown'}`);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMAS DE VALIDACIÓN (Zod)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Solicitud para crear billetera
 */
const CreateWalletRequestSchema = z.object({
  // user_id viene del JWT, no del body
});

/**
 * Respuesta de creación de billetera
 */
const CreateWalletResponseSchema = z.object({
  address: z.string(),
  user_id: z.string().uuid(),
  balance: z.number(),
  created_at: z.string().datetime(),
});

/**
 * Solicitud de transferencia
 */
const TransferRequestSchema = z.object({
  to_address: z
    .string()
    .length(64)
    .regex(/^[0-9a-f]{64}$/),
  amount: z.number().positive(),
});

/**
 * Respuesta de transferencia
 */
const TransferResponseSchema = z.object({
  tx_id: z.string().uuid(),
  from: z.string(),
  to: z.string(),
  amount: z.number(),
  timestamp: z.string().datetime(),
});

/**
 * Solicitud de staking
 */
const StakeRequestSchema = z.object({
  amount: z.number().positive(),
});

/**
 * Respuesta de staking
 */
const StakeResponseSchema = z.object({
  position_id: z.string(),
  staked_amount: z.number(),
  timestamp: z.string().datetime(),
});

/**
 * Respuesta de Merkle root
 */
const MerkleRootResponseSchema = z.object({
  root_hash: z.string(),
  timestamp: z.string().datetime(),
});

/**
 * Solicitud de pago de suscripción con $BYE
 */
const PaySubscriptionRequestSchema = z.object({
  plan_tier: z.enum(['basic', 'premium']),
  billing_cycle: z.enum(['monthly', 'annual']).default('monthly'),
});

/**
 * Respuesta de pago de suscripción con $BYE
 */
const PaySubscriptionResponseSchema = z.object({
  success: z.boolean(),
  subscription_id: z.string(),
  plan_type: z.string(),
  amount_bye: z.number().positive(),
  equivalent_usd: z.number().positive(),
  new_balance: z.number().nonnegative(),
  current_period_ends_at: z.string().datetime(),
  tx_id: z.string(),
});

/**
 * Solicitud de liquidación On-Chain (Base / Polygon / Arbitrum / Ethereum)
 */
const SettleBridgeRequestSchema = z.object({
  receipt_hash: z.string().min(1),
  target_chain: z.enum(['base', 'polygon', 'arbitrum', 'ethereum']),
  l1_recipient_address: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/, 'Must be a valid EVM 0x address (20 bytes)'),
});

// (SettleBridgeResponseSchema eliminado: el endpoint responde 501 honesto,
// no existe settlement on-chain real hacia chains EVM externas.)

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Requiere autenticación (JWT de usuario)
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: POST /api/v1/layer2/wallet/create
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea una nueva billetera Layer 2 para el usuario autenticado.
 *
 * Respuesta (200):
 * {
 *   "address": "0x123...",
 *   "user_id": "uuid",
 *   "balance": 0,
 *   "created_at": "2026-09-19T12:00:00Z"
 * }
 *
 * Errores:
 * - 401: Sin JWT válido
 * - 500: Error en Layer 2 o Postgres
 */
router.post(
  '/wallet/create',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const wallet = await ensureWallet(userId);
    const [balance, staked] = await Promise.all([
      getUserTokenBalance(userId),
      getStakedAmount(userId),
    ]);

    const response: z.infer<typeof CreateWalletResponseSchema> = {
      address: wallet.wallet_address,
      user_id: userId,
      balance,
      created_at: wallet.created_at,
    };

    logger.info('[Layer2WalletRouter] Wallet created', { userId, address: wallet.wallet_address });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1.5: GET /api/v1/layer2/wallet
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Obtiene o inicializa la billetera del usuario autenticado.
 */
router.get(
  '/wallet',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const wallet = await ensureWallet(userId);
    const [balance, staked] = await Promise.all([
      getUserTokenBalance(userId),
      getStakedAmount(userId),
    ]);

    return res.status(200).json({
      address: wallet.wallet_address,
      balance,
      staked,
      available: balance - staked,
      created_at: wallet.created_at,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: GET /api/v1/layer2/wallet/{address}
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Obtiene el balance de una billetera Layer 2.
 *
 * Respuesta (200):
 * {
 *   "address": "0x123...",
 *   "balance": 1000.50,
 *   "staked": 500.00,
 *   "available": 500.50
 * }
 *
 * Errores:
 * - 401: Sin JWT válido
 * - 404: Billetera no encontrada
 * - 500: Error en Layer 2
 */
router.get(
  '/wallet/:address',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const address = Array.isArray(req.params.address) ? req.params.address[0] : req.params.address;
    if (!address) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validate address format
    if (!/^[0-9a-f]{64}$/.test(address)) {
      throw new BadRequestError('Invalid wallet address format', 'INVALID_ADDRESS');
    }

    // Resolver address → user_id vía bye_wallets y calcular balance del ledger
    const { data: walletRow } = await supabaseAdmin
      .from('bye_wallets')
      .select('user_id')
      .eq('wallet_address', address)
      .maybeSingle();

    if (!walletRow) {
      throw new NotFoundError('Wallet not found', 'WALLET_NOT_FOUND');
    }

    const [balance, staked] = await Promise.all([
      getUserTokenBalance(walletRow.user_id),
      getStakedAmount(walletRow.user_id),
    ]);

    logger.info('[Layer2WalletRouter] Balance retrieved', {
      userId,
      address,
      balance,
    });

    return res.status(200).json({
      address,
      balance,
      staked,
      available: balance - staked,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 3: POST /api/v1/layer2/transfer
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Ejecuta una transferencia de tokens $BYE entre billeteras.
 *
 * Body requerido:
 * {
 *   "to_address": "0x456...",
 *   "amount": 100.50
 * }
 *
 * Respuesta (200):
 * {
 *   "tx_id": "uuid",
 *   "from": "0x123...",
 *   "to": "0x456...",
 *   "amount": 100.50,
 *   "timestamp": "2026-09-19T12:00:00Z"
 * }
 *
 * Errores:
 * - 400: Monto inválido o balance insuficiente
 * - 401: Sin JWT válido
 * - 500: Error en Layer 2
 */
router.post(
  '/transfer',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validate body
    let body: z.infer<typeof TransferRequestSchema>;
    try {
      body = TransferRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Get or create user's wallet (off-chain)
    const wallet = await ensureWallet(userId);

    if (body.to_address === wallet.wallet_address) {
      throw new BadRequestError('Cannot transfer to your own wallet', 'SELF_TRANSFER');
    }

    // Resolver recipient (best-effort: puede no tener billeterra registrada)
    const { data: recipient } = await supabaseAdmin
      .from('bye_wallets')
      .select('user_id')
      .eq('wallet_address', body.to_address)
      .maybeSingle();

    // Transfer atómica en Postgres: advisory lock por usuario + validación de
    // saldo + insert en una sola transacción (sin doble gasto concurrente)
    const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc('wallet_transfer_atomic', {
      p_from_user: userId,
      p_to_address: body.to_address,
      p_to_user: recipient?.user_id ?? null,
      p_amount: body.amount,
    });

    if (rpcError) {
      logger.error('[Layer2WalletRouter] Transfer RPC failed', {
        userId,
        error: rpcError.message,
      });
      throw new Error('Failed to execute transfer');
    }

    const result = rpcResult as {
      ok: boolean;
      error?: string;
      tx_id?: string;
      from?: string;
      available?: number;
    };

    if (!result.ok) {
      if (result.error === 'INSUFFICIENT_BALANCE') {
        throw new BadRequestError(
          `Insufficient balance. Available: ${result.available}, requested: ${body.amount}`,
          'INSUFFICIENT_BALANCE'
        );
      }
      if (result.error === 'SELF_TRANSFER') {
        throw new BadRequestError('Cannot transfer to your own wallet', 'SELF_TRANSFER');
      }
      throw new Error(`Transfer failed: ${result.error ?? 'unknown'}`);
    }

    const txId = result.tx_id as string;

    const response: z.infer<typeof TransferResponseSchema> = {
      tx_id: txId,
      from: wallet.wallet_address,
      to: body.to_address,
      amount: body.amount,
      timestamp: new Date().toISOString(),
    };

    logger.info('[Layer2WalletRouter] Transfer executed (offchain)', {
      userId,
      from: wallet.wallet_address,
      to: body.to_address,
      amount: body.amount,
    });

    return res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 4: POST /api/v1/layer2/stake
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Ejecuta una operación de staking de tokens $BYE.
 *
 * Body requerido:
 * {
 *   "amount": 100.50
 * }
 *
 * Respuesta (200):
 * {
 *   "position_id": "uuid",
 *   "staked_amount": 100.50,
 *   "timestamp": "2026-09-19T12:00:00Z"
 * }
 *
 * Errores:
 * - 400: Monto inválido o balance insuficiente
 * - 401: Sin JWT válido
 * - 500: Error en Layer 2
 */
router.post(
  '/stake',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validate body
    let body: z.infer<typeof StakeRequestSchema>;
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

    // Staking atómico en Postgres: lock + validación de saldo + insert en una tx
    await ensureWallet(userId);
    const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc('wallet_stake_atomic', {
      p_user_id: userId,
      p_amount: body.amount,
    });

    if (rpcError) {
      logger.error('[Layer2WalletRouter] Stake RPC failed', {
        userId,
        error: rpcError.message,
      });
      throw new Error('Failed to create staking position');
    }

    const result = rpcResult as {
      ok: boolean;
      error?: string;
      position_id?: string;
      staked_amount?: number;
      available?: number;
    };

    if (!result.ok) {
      if (result.error === 'INSUFFICIENT_BALANCE') {
        throw new BadRequestError(
          `Insufficient balance. Available: ${result.available}, requested: ${body.amount}`,
          'INSUFFICIENT_BALANCE'
        );
      }
      throw new Error(`Stake failed: ${result.error ?? 'unknown'}`);
    }

    const response: z.infer<typeof StakeResponseSchema> = {
      position_id: result.position_id as string,
      staked_amount: body.amount,
      timestamp: new Date().toISOString(),
    };

    logger.info('[Layer2WalletRouter] Stake executed', {
      userId,
      amount: body.amount,
      positionId: result.position_id,
    });

    res.status(200).json(response);
  })
);

// ENDPOINT 6: POST /api/v1/layer2/bridge/settle-l1
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Liquida un recibo criptográfico de Layer 2 hacia una red on-chain EVM
 * (Base, Polygon, Arbitrum o Ethereum).
 *
 * Flujo:
 *  1. Verifica que el recibo exista en `layer2_bridge_receipts` y pertenezca al usuario.
 *  2. Verifica que el recibo esté confirmado y no haya sido liquidado previamente.
 *  3. Responde 501 honesto: no existe bridge/contrato para liquidar en chains EVM
 *     externas (Base, Polygon, Arbitrum, Ethereum). Antes este endpoint fabricaba
 *     un `l1_tx_hash` con SHA-256 local y marcaba `status:'settled'` sin ninguna
 *     transacción real — eso era un éxito falso.
 *
 * Body requerido:
 * {
 *   "receipt_hash": "BRIDGE_RECEIPT_...",
 *   "target_chain": "base" | "polygon" | "arbitrum" | "ethereum",
 *   "l1_recipient_address": "0x1234567890123456789012345678901234567890"
 * }
 *
 * Respuesta exitosa:
 * - 501 `L1_SETTLEMENT_NOT_IMPLEMENTED`: la liquidación on-chain a chains EVM
 *   externas no está implementada (no hay bridge ni contratos deployados).
 *
 * Errores:
 * - 400: Recibo inválido, ya liquidado o formato de dirección EVM erróneo
 * - 401: Sin JWT válido o recibo pertenece a otro usuario
 * - 404: Recibo de bridge no encontrado
 */
router.post(
  '/bridge/settle-l1',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body
    let body: z.infer<typeof SettleBridgeRequestSchema>;
    try {
      body = SettleBridgeRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Buscar recibo en Supabase
    const { data: receiptRecord, error: receiptError } = await supabaseAdmin
      .from('layer2_bridge_receipts')
      .select('*')
      .eq('receipt_hash', body.receipt_hash)
      .single();

    if (receiptError || !receiptRecord) {
      throw new NotFoundError(
        `Bridge receipt not found: ${body.receipt_hash}`,
        'RECEIPT_NOT_FOUND'
      );
    }

    // Verificar pertenencia al usuario
    if (receiptRecord.user_id !== userId) {
      throw new UnauthorizedError('Can only settle your own bridge receipts', 'FORBIDDEN');
    }

    // Verificar estado confirmado del bridge
    if (receiptRecord.status !== 'confirmed') {
      throw new BadRequestError(
        `Bridge receipt is not in confirmed state (current: ${receiptRecord.status})`,
        'RECEIPT_NOT_CONFIRMED'
      );
    }

    // Verificar si ya fue liquidado (idempotencia)
    if (receiptRecord.offchain_tx_id) {
      throw new BadRequestError(
        `Bridge receipt has already been settled on-chain: ${receiptRecord.offchain_tx_id}`,
        'ALREADY_SETTLED'
      );
    }

    // No existe infraestructura de bridge hacia chains EVM externas
    // (Base/Polygon/Arbitrum/Ethereum): ni contratos deployados ni firmante.
    // Responder 501 honesto en vez de fabricar un tx hash local.
    res.status(501).json({
      success: false,
      error: 'L1_SETTLEMENT_NOT_IMPLEMENTED',
      message:
        'On-chain settlement to external EVM chains is not implemented. No bridge contract or signer is configured.',
    });
  })
);

// ENDPOINT 7: POST /api/v1/layer2/subscription/pay
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Paga o renueva una suscripción familiar directamente descontando tokens $BYE
 * de la billetera Layer 2 del usuario autenticado.
 *
 * Tasa fija base: 1 USD = 10 $BYE (o configurable por BYE_PER_USD).
 *
 * Body requerido:
 * {
 *   "plan_tier": "basic" | "premium",
 *   "billing_cycle": "monthly" | "annual" (default: "monthly")
 * }
 *
 * Respuesta (200):
 * {
 *   "success": true,
 *   "subscription_id": "uuid",
 *   "plan_type": "family" | "family-monthly",
 *   "amount_bye": 69.90,
 *   "equivalent_usd": 6.99,
 *   "new_balance": 150.10,
 *   "current_period_ends_at": "2026-11-07T00:00:00Z",
 *   "tx_id": "uuid"
 * }
 *
 * Errores:
 * - 400: Validación incorrecta o saldo insuficiente de $BYE en L2
 * - 401: Sin JWT válido
 * - 404: Billetera L2 no encontrada
 * - 500: Fallo al actualizar suscripción o en Layer 2
 */
/**
 * GET /api/v1/layer2/subscription/quote?plan_tier=premium&billing_cycle=monthly
 * Cotización del costo en BYE antes de pagar — misma lógica de precio que
 * POST /subscription/pay (FAMILY_PRICING + tasa vigente de bye_token_pricing).
 *
 * Respuesta (200):
 * {
 *   "plan_tier": "premium",
 *   "billing_cycle": "monthly",
 *   "cost_usd": 9.99,
 *   "amount_bye": 99.90,
 *   "bye_per_usd": 10,
 *   "plan_type": "family"
 * }
 */
router.get(
  '/subscription/quote',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const planTier = typeof req.query.plan_tier === 'string' ? req.query.plan_tier : '';
    const billingCycle =
      typeof req.query.billing_cycle === 'string' ? req.query.billing_cycle : 'monthly';

    if (planTier !== 'basic' && planTier !== 'premium') {
      throw new BadRequestError('plan_tier must be basic or premium', 'INVALID_PLAN_TIER');
    }
    if (billingCycle !== 'monthly' && billingCycle !== 'annual') {
      throw new BadRequestError('billing_cycle must be monthly or annual', 'INVALID_BILLING_CYCLE');
    }

    const tierConfig = FAMILY_PRICING[planTier as 'basic' | 'premium'];
    const costUsd = billingCycle === 'annual' ? tierConfig.annualUSD : tierConfig.monthlyUSD;
    if (!costUsd || costUsd <= 0) {
      throw new BadRequestError('Plan price must be greater than zero', 'INVALID_PRICE');
    }

    const byeRatePerUsd = await getByeRatePerUsd();
    const amountBye = Math.round(costUsd * byeRatePerUsd * 100) / 100;
    const planType = planTier === 'premium' ? 'family' : 'family-monthly';

    res.status(200).json({
      plan_tier: planTier,
      billing_cycle: billingCycle,
      cost_usd: costUsd,
      amount_bye: amountBye,
      bye_per_usd: byeRatePerUsd,
      plan_type: planType,
    });
  })
);

router.post(
  '/subscription/pay',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body
    let body: z.infer<typeof PaySubscriptionRequestSchema>;
    try {
      body = PaySubscriptionRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Calcular costo en USD según tier y ciclo
    const tierConfig = FAMILY_PRICING[body.plan_tier];
    if (!tierConfig) {
      throw new BadRequestError(`Invalid plan tier: ${body.plan_tier}`, 'INVALID_PLAN_TIER');
    }

    const costUsd = body.billing_cycle === 'annual' ? tierConfig.annualUSD : tierConfig.monthlyUSD;
    if (!costUsd || costUsd <= 0) {
      throw new BadRequestError('Plan price must be greater than zero', 'INVALID_PRICE');
    }

    // Tasa de conversión desde bye_token_pricing (SSOT; fallback env).
    // Devuelve BYE por 1 USD (default 10 BYE = 1 USD).
    const byeRatePerUsd = await getByeRatePerUsd();
    const amountByeRequired = Math.round(costUsd * byeRatePerUsd * 100) / 100;

    // Obtener o crear billetera off-chain del usuario (el RPC la requiere)
    await ensureWallet(userId);

    // Dirección Treasury de ByeBut para recepción de tokens.
    // Fail-closed: sin BYE_TREASURY_ADDRESS real no se crea el pago (evita
    // quemar tokens a la dirección placeholder ...0001).
    let treasuryAddress: string;
    try {
      treasuryAddress = requireTreasuryAddress();
    } catch {
      throw new ServiceUnavailableError(
        '$BYE payments are not configured on this deployment',
        'TREASURY_NOT_CONFIGURED'
      );
    }

    // Calcular nueva fecha de expiración del período.
    // Se lee la suscripción vigente SOLO para extender el período; el upsert
    // real ocurre dentro del RPC atómico.
    const now = new Date();
    const periodEnd = new Date(now);
    if (body.billing_cycle === 'annual') {
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    } else {
      periodEnd.setMonth(periodEnd.getMonth() + 1);
    }

    const { data: existingSub } = await supabaseAdmin
      .from('subscriptions')
      .select('id, current_period_ends_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    let effectivePeriodEnd = periodEnd;
    if (existingSub?.current_period_ends_at) {
      const currentExpiry = new Date(existingSub.current_period_ends_at);
      if (currentExpiry > now) {
        effectivePeriodEnd = new Date(currentExpiry);
        if (body.billing_cycle === 'annual') {
          effectivePeriodEnd.setFullYear(effectivePeriodEnd.getFullYear() + 1);
        } else {
          effectivePeriodEnd.setMonth(effectivePeriodEnd.getMonth() + 1);
        }
      }
    }

    const planType = body.plan_tier === 'premium' ? 'family' : 'family-monthly';
    const maxDevices = tierConfig.maxDevices || 5;

    // Pago atómico en Postgres: lock + validación de saldo + débito a Treasury
    // + upsert de suscripción + billing_ledger en UNA transacción. Si algo
    // falla, no queda ni el débito ni la suscripción (antes era multi-write
    // no transaccional y el insert a billing_ledger fallaba en silencio).
    const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc(
      'wallet_pay_subscription_atomic',
      {
        p_user_id: userId,
        p_amount_bye: amountByeRequired,
        p_amount_usd: costUsd,
        p_plan_type: planType,
        p_period_end: effectivePeriodEnd.toISOString(),
        p_max_devices: maxDevices,
        p_billing_cycle: body.billing_cycle,
        p_rate: byeRatePerUsd,
        p_treasury_address: treasuryAddress,
      }
    );

    if (rpcError) {
      logger.error('[Layer2WalletRouter] Subscription pay RPC failed', {
        userId,
        error: rpcError.message,
      });
      throw new Error('Failed to process subscription payment');
    }

    const result = rpcResult as {
      ok: boolean;
      error?: string;
      tx_id?: string;
      subscription_id?: string;
      available?: number;
      new_available?: number;
      required?: number;
    };

    if (!result.ok) {
      if (result.error === 'INSUFFICIENT_BALANCE') {
        throw new BadRequestError(
          `Insufficient $BYE balance. Required: ${result.required} $BYE ($${costUsd} USD), Available: ${result.available} $BYE`,
          'INSUFFICIENT_BALANCE',
          {
            required: result.required,
            available: result.available,
            cost_usd: costUsd,
          }
        );
      }
      throw new Error(`Subscription payment failed: ${result.error ?? 'unknown'}`);
    }

    const transferResult = { tx_id: result.tx_id as string };
    const subscriptionId = result.subscription_id as string;
    const newBalance = Math.max(0, (result.new_available as number) ?? 0);

    logger.info('[Layer2WalletRouter] Subscription successfully paid with $BYE', {
      userId,
      subscriptionId,
      amountBye: amountByeRequired,
      costUsd,
      txId: transferResult.tx_id,
    });

    res.status(200).json({
      success: true,
      subscription_id: subscriptionId,
      plan_type: planType,
      amount_bye: amountByeRequired,
      equivalent_usd: costUsd,
      new_balance: newBalance,
      current_period_ends_at: effectivePeriodEnd.toISOString(),
      tx_id: transferResult.tx_id,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 8: GET /api/v1/layer2/transfers
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Historial de transferencias P2P del usuario (enviadas y recibidas).
 *
 * Query params:
 * - limit: máximo de resultados (default 20, máx 100)
 *
 * Respuesta (200):
 * {
 *   "transfers": [
 *     {
 *       "id": "uuid",
 *       "direction": "sent" | "received",
 *       "counterparty_address": "...",
 *       "amount_bye": 100.5,
 *       "tx_id": "...",
 *       "status": "completed",
 *       "created_at": "..."
 *     }
 *   ]
 * }
 */
router.get(
  '/transfers',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '20'), 10) || 20, 1), 100);

    const { data, error } = await supabaseAdmin
      .from('wallet_transfers')
      .select(
        'id, user_id, to_user_id, from_address, to_address, amount_bye, tx_id, status, created_at'
      )
      .or(`user_id.eq.${userId},to_user_id.eq.${userId}`)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      logger.error('[Layer2WalletRouter] Transfers query failed', {
        userId,
        error: error.message,
      });
      throw new Error('Failed to fetch transfers');
    }

    const transfers = (data || []).map((row) => ({
      id: row.id,
      direction: row.user_id === userId ? 'sent' : 'received',
      counterparty_address: row.user_id === userId ? row.to_address : row.from_address,
      amount_bye: row.amount_bye,
      tx_id: row.tx_id,
      status: row.status,
      created_at: row.created_at,
    }));

    res.status(200).json({ transfers });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

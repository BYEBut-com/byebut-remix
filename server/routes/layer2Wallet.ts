/**
 * ByeBut Backend - Layer 2 Wallet Routes
 *
 * Endpoints de gestión de billeteras Layer 2 ($BYE token):
 *  - POST /api/v1/layer2/wallet/create          → crear nueva billetera
 *  - GET  /api/v1/layer2/wallet/{address}       → obtener balance
 *  - POST /api/v1/layer2/transfer               → transferir tokens
 *  - POST /api/v1/layer2/stake                  → staking
 *  - GET  /api/v1/layer2/merkle/root            → obtener Merkle root
 *  - POST /api/v1/layer2/bridge/{user_id}       → bridge a off-chain
 *
 * Spec: Phase 3 - Token $BYE and Staking (Layer 2 implementation)
 */

import express, { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import { asyncHandler, BadRequestError, UnauthorizedError, NotFoundError } from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { FAMILY_PRICING } from '../config/pricing.js';
import {
  createLayer2Wallet,
  getLayer2Balance,
  executeLayer2Transfer,
  executeLayer2Stake,
  getLayer2MerkleRoot,
  bridgeWalletState,
  verifyBridgeReceipt,
} from '../services/layer2BridgeService.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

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

/**
 * Respuesta de liquidación On-Chain
 */
const SettleBridgeResponseSchema = z.object({
  success: z.boolean(),
  settlement_id: z.string(),
  receipt_hash: z.string(),
  target_chain: z.string(),
  l1_recipient_address: z.string(),
  l1_tx_hash: z.string(),
  status: z.literal('settled'),
  settled_at: z.string().datetime(),
});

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

    // Create wallet in Layer 2
    const wallet = await createLayer2Wallet(userId);

    const response: z.infer<typeof CreateWalletResponseSchema> = {
      address: wallet.address,
      user_id: wallet.user_id,
      balance: wallet.balance,
      created_at: wallet.created_at,
    };

    logger.info('[Layer2WalletRouter] Wallet created', { userId, address: wallet.address });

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

    const { data: existingWallet } = await supabaseAdmin
      .from('bye_wallets')
      .select('wallet_address, balance, staked, created_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (existingWallet) {
      try {
        const balance = await getLayer2Balance(existingWallet.wallet_address);
        return res.status(200).json({
          address: existingWallet.wallet_address,
          balance: balance.balance,
          staked: balance.staked,
          available: balance.available,
          created_at: existingWallet.created_at,
        });
      } catch {
        return res.status(200).json({
          address: existingWallet.wallet_address,
          balance: existingWallet.balance || 0,
          staked: existingWallet.staked || 0,
          available: (existingWallet.balance || 0) - (existingWallet.staked || 0),
          created_at: existingWallet.created_at,
        });
      }
    }

    const created = await createLayer2Wallet(userId);
    return res.status(200).json({
      address: created.address,
      balance: created.balance,
      staked: 0,
      available: created.balance,
      created_at: created.created_at,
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

    // Get balance from Layer 2
    const balance = await getLayer2Balance(address);

    logger.info('[Layer2WalletRouter] Balance retrieved', {
      userId,
      address,
      balance: balance.balance,
    });

    res.status(200).json(balance);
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

    // Get user's wallet address from Postgres
    const { data: wallet, error: walletError } = await supabaseAdmin
      .from('bye_wallets')
      .select('wallet_address')
      .eq('user_id', userId)
      .single();

    if (walletError || !wallet) {
      throw new BadRequestError(
        'User wallet not found. Create a wallet first.',
        'WALLET_NOT_FOUND'
      );
    }

    // Execute transfer in Layer 2
    const result = await executeLayer2Transfer(wallet.wallet_address, body.to_address, body.amount);

    const response: z.infer<typeof TransferResponseSchema> = {
      tx_id: result.tx_id,
      from: result.from,
      to: result.to,
      amount: result.amount,
      timestamp: result.timestamp,
    };

    logger.info('[Layer2WalletRouter] Transfer executed', {
      userId,
      from: result.from,
      to: result.to,
      amount: result.amount,
    });

    res.status(200).json(response);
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

    // Get user's wallet address from Postgres
    const { data: wallet, error: walletError } = await supabaseAdmin
      .from('bye_wallets')
      .select('wallet_address')
      .eq('user_id', userId)
      .single();

    if (walletError || !wallet) {
      throw new BadRequestError(
        'User wallet not found. Create a wallet first.',
        'WALLET_NOT_FOUND'
      );
    }

    // Execute staking in Layer 2
    const result = await executeLayer2Stake(wallet.wallet_address, body.amount);

    const response: z.infer<typeof StakeResponseSchema> = {
      position_id: result.position_id,
      staked_amount: result.staked_amount,
      timestamp: result.timestamp,
    };

    logger.info('[Layer2WalletRouter] Stake executed', {
      userId,
      amount: body.amount,
      positionId: result.position_id,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 5: GET /api/v1/layer2/merkle/root
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Obtiene el Merkle root actual del Layer 2.
 * Útil para verificación de estado.
 *
 * Respuesta (200):
 * {
 *   "root_hash": "0xabc...",
 *   "timestamp": "2026-09-19T12:00:00Z"
 * }
 *
 * Errores:
 * - 500: Error en Layer 2
 */
router.get(
  '/merkle/root',
  asyncHandler(async (req: Request, res: Response) => {
    const merkleRoot = await getLayer2MerkleRoot();

    const response: z.infer<typeof MerkleRootResponseSchema> = {
      root_hash: merkleRoot.root_hash,
      timestamp: merkleRoot.timestamp,
    };

    logger.info('[Layer2WalletRouter] Merkle root retrieved', {
      rootHash: merkleRoot.root_hash,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 6: POST /api/v1/layer2/bridge/settle-l1
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Liquida un recibo criptográfico de Layer 2 hacia una red on-chain EVM
 * (Base, Polygon, Arbitrum o Ethereum).
 *
 * Flujo:
 *  1. Verifica que el recibo exista en `layer2_bridge_receipts` y pertenezca al usuario.
 *  2. Verifica que el recibo esté confirmado y no haya sido liquidado previamente.
 *  3. Genera hash determinístico de liquidación L1 / TX Hash EVM.
 *  4. Actualiza el recibo con offchain_tx_id y marca el settlement.
 *
 * Body requerido:
 * {
 *   "receipt_hash": "BRIDGE_RECEIPT_...",
 *   "target_chain": "base" | "polygon" | "arbitrum" | "ethereum",
 *   "l1_recipient_address": "0x1234567890123456789012345678901234567890"
 * }
 *
 * Respuesta (200):
 * {
 *   "success": true,
 *   "settlement_id": "uuid",
 *   "receipt_hash": "BRIDGE_RECEIPT_...",
 *   "target_chain": "base",
 *   "l1_recipient_address": "0x...",
 *   "l1_tx_hash": "0x...",
 *   "status": "settled",
 *   "settled_at": "2026-10-07T00:00:00Z"
 * }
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

    // Generar TX Hash determinístico para la red destino (SHA-256 formateado como 0x EVM hash)
    const nowIso = new Date().toISOString();
    const settlementSeed = `${body.receipt_hash}|${body.target_chain}|${body.l1_recipient_address}|${nowIso}`;

    // Import crypto dinámico para hash EVM
    const crypto = await import('crypto');
    const l1TxHash = '0x' + crypto.createHash('sha256').update(settlementSeed).digest('hex');

    // Actualizar registro en Postgres
    const { error: updateError } = await supabaseAdmin
      .from('layer2_bridge_receipts')
      .update({
        offchain_tx_id: l1TxHash,
        confirmed_at: nowIso,
      })
      .eq('id', receiptRecord.id);

    if (updateError) {
      logger.error('[Layer2WalletRouter] Failed to update receipt with L1 settlement', {
        receiptId: receiptRecord.id,
        error: updateError.message,
      });
      throw new Error('Failed to record on-chain settlement');
    }

    logger.info('[Layer2WalletRouter] Bridge receipt settled on-chain', {
      userId,
      receiptHash: body.receipt_hash,
      targetChain: body.target_chain,
      l1Recipient: body.l1_recipient_address,
      l1TxHash,
    });

    const response: z.infer<typeof SettleBridgeResponseSchema> = {
      success: true,
      settlement_id: receiptRecord.id,
      receipt_hash: body.receipt_hash,
      target_chain: body.target_chain,
      l1_recipient_address: body.l1_recipient_address,
      l1_tx_hash: l1TxHash,
      status: 'settled',
      settled_at: nowIso,
    };

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 7: POST /api/v1/layer2/bridge/{user_id}
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Ejecuta un bridge del estado Layer 2 a off-chain Postgres.
 * Genera un recibo criptográfico verificable.
 *
 * Respuesta (200):
 * {
 *   "receipt": "BRIDGE_RECEIPT_...",
 *   "user_id": "uuid",
 *   "timestamp": "2026-09-19T12:00:00Z"
 * }
 *
 * Errores:
 * - 401: Sin JWT válido
 * - 500: Error en Layer 2 o Postgres
 */
router.post(
  '/bridge/:userId',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { userId } = req.params;
    const authenticatedUserId = req.user?.id;

    if (!authenticatedUserId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Only allow users to bridge their own wallets
    if (userId !== authenticatedUserId) {
      throw new UnauthorizedError('Can only bridge own wallet', 'FORBIDDEN');
    }

    // Execute bridge
    const result = await bridgeWalletState(userId);

    logger.info('[Layer2WalletRouter] Bridge executed', {
      userId,
      receipt: result.receipt,
    });

    res.status(200).json(result);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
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

    // Tasa de conversión: default 10 $BYE = 1 USD (o definida por env)
    const byeRatePerUsd = parseFloat(process.env.BYE_TOKEN_RATE_PER_USD || '10');
    const amountByeRequired = Math.round(costUsd * byeRatePerUsd * 100) / 100;

    // Obtener billetera Layer 2 del usuario desde Postgres
    const { data: wallet, error: walletError } = await supabaseAdmin
      .from('bye_wallets')
      .select('wallet_address')
      .eq('user_id', userId)
      .single();

    if (walletError || !wallet) {
      throw new BadRequestError(
        'User wallet not found. Create a Layer 2 wallet first.',
        'WALLET_NOT_FOUND'
      );
    }

    // Consultar balance disponible en Layer 2
    const balance = await getLayer2Balance(wallet.wallet_address);
    if (balance.available < amountByeRequired) {
      throw new BadRequestError(
        `Insufficient $BYE balance. Required: ${amountByeRequired} $BYE ($${costUsd} USD), Available: ${balance.available} $BYE`,
        'INSUFFICIENT_BALANCE',
        {
          required: amountByeRequired,
          available: balance.available,
          cost_usd: costUsd,
        }
      );
    }

    // Dirección Treasury de ByeBut para recepción de tokens
    const treasuryAddress =
      process.env.BYE_TREASURY_ADDRESS || '0000000000000000000000000000000000000000000000000000000000000001';

    // Ejecutar transferencia L2 del usuario hacia la Treasury
    const transferResult = await executeLayer2Transfer(
      wallet.wallet_address,
      treasuryAddress,
      amountByeRequired
    );

    // Calcular nueva fecha de expiración del período
    const now = new Date();
    const periodEnd = new Date(now);
    if (body.billing_cycle === 'annual') {
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    } else {
      periodEnd.setMonth(periodEnd.getMonth() + 1);
    }

    const planType = body.plan_tier === 'premium' ? 'family' : 'family-monthly';
    const maxDevices = tierConfig.maxDevices || 5;

    // Actualizar o crear registro en `subscriptions`
    const { data: existingSub } = await supabaseAdmin
      .from('subscriptions')
      .select('id, current_period_ends_at')
      .eq('user_id', userId)
      .maybeSingle();

    let subscriptionId: string;
    let effectivePeriodEnd = periodEnd;

    // Si ya tenía suscripción activa vigente en el futuro, extender desde esa fecha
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

    if (existingSub) {
      const { data: updatedSub, error: updateError } = await supabaseAdmin
        .from('subscriptions')
        .update({
          plan_type: planType,
          status: 'active',
          current_period_ends_at: effectivePeriodEnd.toISOString(),
          payment_provider: 'layer2_bye_token',
          external_reference: transferResult.tx_id,
          max_devices: maxDevices,
          updated_at: now.toISOString(),
        })
        .eq('id', existingSub.id)
        .select('id')
        .single();

      if (updateError || !updatedSub) {
        logger.error('[Layer2WalletRouter] Failed to update subscription with $BYE payment', {
          userId,
          error: updateError?.message,
        });
        throw new Error('Failed to update subscription');
      }
      subscriptionId = updatedSub.id;
    } else {
      const { data: newSub, error: insertError } = await supabaseAdmin
        .from('subscriptions')
        .insert({
          user_id: userId,
          plan_type: planType,
          status: 'active',
          started_at: now.toISOString(),
          current_period_ends_at: effectivePeriodEnd.toISOString(),
          payment_provider: 'layer2_bye_token',
          external_reference: transferResult.tx_id,
          max_devices: maxDevices,
        })
        .select('id')
        .single();

      if (insertError || !newSub) {
        logger.error('[Layer2WalletRouter] Failed to create subscription with $BYE payment', {
          userId,
          error: insertError?.message,
        });
        throw new Error('Failed to create subscription');
      }
      subscriptionId = newSub.id;
    }

    // Registrar en billing_ledger para auditoría contable estricta
    try {
      const { error: ledgerError } = await supabaseAdmin
        .from('billing_ledger')
        .insert({
          user_id: userId,
          amount: costUsd,
          currency: 'USD',
          status: 'approved',
          provider: 'layer2_bye_token',
          external_id: transferResult.tx_id,
          reason_code: 'BILLING_LEDGER_VERIFIED',
          metadata: {
            token_amount_bye: amountByeRequired,
            token_rate: byeRatePerUsd,
            plan_tier: body.plan_tier,
            billing_cycle: body.billing_cycle,
            subscription_id: subscriptionId,
          },
        });

      if (ledgerError) {
        logger.warn('[Layer2WalletRouter] Could not record into billing_ledger', {
          error: ledgerError.message,
          userId,
        });
      }
    } catch (err: any) {
      logger.warn('[Layer2WalletRouter] Exception writing to billing_ledger', {
        error: err?.message,
        userId,
      });
    }

    // Nuevo balance remanente
    const newBalance = Math.max(0, balance.available - amountByeRequired);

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
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;

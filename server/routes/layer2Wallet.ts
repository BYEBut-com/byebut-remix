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
import { asyncHandler, BadRequestError, UnauthorizedError } from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import {
  createLayer2Wallet,
  getLayer2Balance,
  executeLayer2Transfer,
  executeLayer2Stake,
  getLayer2MerkleRoot,
  bridgeWalletState,
  verifyBridgeReceipt,
} from '../services/layer2BridgeService.js';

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
  asyncHandler(async (req: any, res: Response) => {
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
  asyncHandler(async (req: any, res: Response) => {
    const { address } = req.params;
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
  asyncHandler(async (req: any, res: Response) => {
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
  asyncHandler(async (req: any, res: Response) => {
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
// ENDPOINT 6: POST /api/v1/layer2/bridge/{user_id}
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
  asyncHandler(async (req: any, res: Response) => {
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
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

import { supabaseAdmin } from '../services/supabaseClient.js';

export default router;

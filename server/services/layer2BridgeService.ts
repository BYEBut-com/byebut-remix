/**
 * Layer 2 Bridge Service - Bridge between Express backend and Rust Layer 2 Token Engine
 *
 * Purpose:
 * - Act as bridge between off-chain Postgres and Rust Layer 2 engine
 * - Manage wallet creation and synchronization
 * - Handle bridge operations (deposit, withdraw, sync)
 * - Validate cryptographic receipts
 * - Cache Layer 2 state for performance
 *
 * Architecture:
 * - Express backend calls this service for token operations
 * - This service calls Rust Sidecar REST API at RUST_SIDECAR_URL
 * - Cryptographic receipts are stored in layer2_bridge_receipts table
 * - State is periodically synced from Layer 2 to Postgres
 *
 * Requirements: Phase 3 - Token $BYE and Staking
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

// ─── CONFIGURATION ─────────────────────────────────────────────────────────

const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';
const LAYER2_API_BASE = `${RUST_SIDECAR_URL}/api/v1/layer2`;

// ─── SCHEMAS & TYPES ─────────────────────────────────────────────────────────

export const WalletAddressSchema = z.string().length(64).regex(/^[0-9a-f]{64}$/);

export const CreateWalletRequestSchema = z.object({
  user_id: z.string().uuid(),
});

export const CreateWalletResponseSchema = z.object({
  address: z.string(),
  user_id: z.string().uuid(),
  balance: z.number(),
  created_at: z.string().datetime(),
});

export const GetBalanceResponseSchema = z.object({
  address: z.string(),
  balance: z.number(),
  staked: z.number(),
  available: z.number(),
});

export const TransferRequestSchema = z.object({
  from_address: WalletAddressSchema,
  to_address: WalletAddressSchema,
  amount: z.number().positive(),
});

export const TransferResponseSchema = z.object({
  tx_id: z.string().uuid(),
  from: z.string(),
  to: z.string(),
  amount: z.number(),
  timestamp: z.string().datetime(),
});

export const StakeRequestSchema = z.object({
  address: WalletAddressSchema,
  amount: z.number().positive(),
});

export const MerkleRootResponseSchema = z.object({
  root_hash: z.string(),
  timestamp: z.string().datetime(),
});

export const Layer2ErrorResponseSchema = z.object({
  error: z.string(),
  code: z.string(),
});

// ─── HTTP CLIENT ─────────────────────────────────────────────────────────────

async function layer2Request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${LAYER2_API_BASE}${endpoint}`;
  
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      const parsedError = Layer2ErrorResponseSchema.safeParse(errorData);
      
      logger.error('[Layer2Bridge] Layer 2 request failed', {
        url,
        status: response.status,
        error: parsedError.success ? parsedError.data : errorData,
      });

      throw new Error(`Layer 2 request failed: ${response.status} - ${JSON.stringify(errorData)}`);
    }

    const data = await response.json();
    return data as T;
  } catch (error) {
    logger.error('[Layer2Bridge] Layer 2 request error', {
      url,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

// ─── WALLET OPERATIONS ───────────────────────────────────────────────────────

/**
 * Create a new wallet for a user in Layer 2
 */
export async function createLayer2Wallet(userId: string): Promise<{
  address: string;
  user_id: string;
  balance: number;
  created_at: string;
}> {
  const request = CreateWalletRequestSchema.parse({ user_id: userId });
  
  const response = await layer2Request<z.infer<typeof CreateWalletResponseSchema>>(
    '/wallet/create',
    {
      method: 'POST',
      body: JSON.stringify(request),
    }
  );

  const parsed = CreateWalletResponseSchema.parse(response);
  
  // Store wallet in Postgres for reference
  const { error } = await supabaseAdmin
    .from('bye_wallets')
    .insert({
      user_id: userId,
      wallet_address: parsed.address,
      balance: parsed.balance,
      staked: 0,
    });

  if (error) {
    logger.error('[Layer2Bridge] Failed to store wallet in Postgres', {
      userId,
      address: parsed.address,
      error: error.message,
    });
    // Don't throw - wallet exists in Layer 2, just log the issue
  }

  logger.info('[Layer2Bridge] Wallet created', {
    userId,
    address: parsed.address,
  });

  return parsed;
}

/**
 * Get wallet balance from Layer 2
 */
export async function getLayer2Balance(address: string): Promise<{
  address: string;
  balance: number;
  staked: number;
  available: number;
}> {
  const parsedAddress = WalletAddressSchema.parse(address);
  
  const response = await layer2Request<z.infer<typeof GetBalanceResponseSchema>>(
    `/wallet/${parsedAddress}/balance`,
    {
      method: 'GET',
    }
  );

  const parsed = GetBalanceResponseSchema.parse(response);
  
  // Sync balance to Postgres
  await syncWalletBalanceToPostgres(parsedAddress, parsed.balance, parsed.staked);
  
  return parsed;
}

/**
 * Execute a token transfer in Layer 2
 */
export async function executeLayer2Transfer(
  fromAddress: string,
  toAddress: string,
  amount: number
): Promise<{
  tx_id: string;
  from: string;
  to: string;
  amount: number;
  timestamp: string;
}> {
  const request = TransferRequestSchema.parse({
    from_address: fromAddress,
    to_address: toAddress,
    amount,
  });
  
  const response = await layer2Request<z.infer<typeof TransferResponseSchema>>(
    '/transfer',
    {
      method: 'POST',
      body: JSON.stringify(request),
    }
  );

  const parsed = TransferResponseSchema.parse(response);
  
  logger.info('[Layer2Bridge] Transfer executed', {
    txId: parsed.tx_id,
    from: parsed.from,
    to: parsed.to,
    amount: parsed.amount,
  });

  return parsed;
}

/**
 * Stake tokens in Layer 2
 */
export async function executeLayer2Stake(
  address: string,
  amount: number
): Promise<{
  position_id: string;
  staked_amount: number;
  timestamp: string;
}> {
  const request = StakeRequestSchema.parse({ address, amount });
  
  const response = await layer2Request<{ position_id: string; staked_amount: number; timestamp: string }>(
    '/stake',
    {
      method: 'POST',
      body: JSON.stringify(request),
    }
  );

  logger.info('[Layer2Bridge] Stake executed', {
    address,
    amount,
    positionId: response.position_id,
  });

  return response;
}

// ─── MERKLE TREE OPERATIONS ─────────────────────────────────────────────────

/**
 * Get current Merkle root hash from Layer 2
 */
export async function getLayer2MerkleRoot(): Promise<{
  root_hash: string;
  timestamp: string;
}> {
  const response = await layer2Request<z.infer<typeof MerkleRootResponseSchema>>(
    '/merkle/root',
    {
      method: 'GET',
    }
  );

  const parsed = MerkleRootResponseSchema.parse(response);
  
  // Store snapshot in Postgres
  await storeMerkleSnapshot(parsed.root_hash);
  
  return parsed;
}

/**
 * Generate Merkle proof for a wallet
 */
export async function getLayer2MerkleProof(address: string): Promise<{
  address: string;
  proof: string[];
  root_hash: string;
}> {
  const parsedAddress = WalletAddressSchema.parse(address);
  
  const response = await layer2Request<{ address: string; proof: string[]; root_hash: string }>(
    `/merkle/proof/${parsedAddress}`,
    {
      method: 'GET',
    }
  );

  return response;
}

// ─── BRIDGE OPERATIONS ───────────────────────────────────────────────────────

/**
 * Bridge wallet state from Layer 2 to off-chain Postgres
 */
export async function bridgeWalletState(userId: string): Promise<{
  receipt: string;
  user_id: string;
  timestamp: string;
}> {
  const response = await layer2Request<{ receipt: string; user_id: string; timestamp: string }>(
    `/bridge/${userId}`,
    {
      method: 'POST',
    }
  );

  // Store bridge receipt in Postgres
  const { error } = await supabaseAdmin
    .from('layer2_bridge_receipts')
    .insert({
      receipt_hash: response.receipt,
      user_id: userId,
      wallet_address: '', // Will be filled by sync
      bridge_type: 'sync',
      merkle_root: '', // Will be filled by sync
      status: 'confirmed',
      confirmed_at: new Date().toISOString(),
    });

  if (error) {
    logger.error('[Layer2Bridge] Failed to store bridge receipt', {
      userId,
      receipt: response.receipt,
      error: error.message,
    });
  }

  logger.info('[Layer2Bridge] Wallet state bridged', {
    userId,
    receipt: response.receipt,
  });

  return response;
}

// ─── POSTGRES SYNC HELPERS ─────────────────────────────────────────────────

/**
 * Sync wallet balance from Layer 2 to Postgres
 */
async function syncWalletBalanceToPostgres(
  address: string,
  balance: number,
  staked: number
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('bye_wallets')
    .update({
      balance,
      staked,
      updated_at: new Date().toISOString(),
    })
    .eq('wallet_address', address);

  if (error) {
    logger.error('[Layer2Bridge] Failed to sync wallet balance', {
      address,
      balance,
      staked,
      error: error.message,
    });
  }
}

/**
 * Store Merkle root snapshot in Postgres
 */
async function storeMerkleSnapshot(merkleRoot: string): Promise<void> {
  // Get next block number
  const { data: lastSnapshot } = await supabaseAdmin
    .from('layer2_state_snapshots')
    .select('block_number')
    .order('block_number', { ascending: false })
    .limit(1)
    .single();

  const nextBlockNumber = lastSnapshot ? lastSnapshot.block_number + 1 : 0;

  const { error } = await supabaseAdmin
    .from('layer2_state_snapshots')
    .insert({
      merkle_root: merkleRoot,
      block_number: nextBlockNumber,
      wallet_count: 0, // Will be updated by sync
      total_supply: 0, // Will be updated by sync
    });

  if (error) {
    logger.error('[Layer2Bridge] Failed to store Merkle snapshot', {
      merkleRoot,
      blockNumber: nextBlockNumber,
      error: error.message,
    });
  }
}

// ─── VERIFICATION ───────────────────────────────────────────────────────────

/**
 * Verify a bridge receipt
 */
export async function verifyBridgeReceipt(receiptHash: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('layer2_bridge_receipts')
    .select('*')
    .eq('receipt_hash', receiptHash)
    .single();

  if (error || !data) {
    logger.error('[Layer2Bridge] Receipt not found', {
      receiptHash,
      error: error?.message,
    });
    return false;
  }

  // Verify receipt is confirmed
  return data.status === 'confirmed';
}

/**
 * BYE Token Service - Token Economy Management
 *
 * Purpose:
 * - Manage $BYE token calculations (rewards, staking, APY)
 * - Track token transactions and user balances
 * - Enforce Treasury constraints (minimum balance alert)
 * - Provide pure functions for reward calculations (testable, deterministic)
 *
 * Requirements: 3.2, 3.4, 3.5, 3.6
 *
 * Design Reference: §2.2, §8 (Correctness Properties P6, P7)
 *
 * Note: All calculation functions are pure and side-effect-free.
 * Database operations are separated into distinct async functions.
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

// ─── Schemas & Types ─────────────────────────────────────────────────────────

export const RewardReasonSchema = z.enum([
  'data_opt_in',
  'wellness_achievement',
  'staking_reward',
  'referral',
  'b2b_distribution',
]);

export type RewardReason = z.infer<typeof RewardReasonSchema>;

export const BYETransactionSchema = z.object({
  user_id: z.string().uuid(),
  amount_bye: z.number().positive(),
  reason: RewardReasonSchema,
  tx_hash: z.string().optional(), // null en off-chain mode
  reference_id: z.string().optional(), // achievement_id, package_id, etc.
  created_at: z.string().datetime(),
});

export type BYETransaction = z.infer<typeof BYETransactionSchema>;

// ─── Pure Functions (no side effects) ────────────────────────────────────────

/**
 * Calculates the reward amount in $BYE for an eligible action.
 * Pure function — no network or database access.
 *
 * Property 6 (Validates: Requirements 3.2):
 * For any RewardReason with a configured rate > 0, calculateRewardAmount returns a positive number.
 * Throws an explicit error when the rate is not configured.
 *
 * @param reason The reward reason (data_opt_in, wellness_achievement, etc.)
 * @param rewardRates A record mapping each reason to its $BYE rate
 * @returns The calculated reward amount in $BYE (always > 0)
 * @throws Error if rate is not configured for the given reason
 */
export function calculateRewardAmount(
  reason: RewardReason,
  rewardRates: Record<string, number>
): number {
  const rate = rewardRates[reason];

  if (rate === undefined || rate === null) {
    throw new Error(`No reward rate configured for reason: ${reason}`);
  }

  if (rate <= 0) {
    throw new Error(`Invalid reward rate (must be > 0) for reason: ${reason}, got ${rate}`);
  }

  return rate;
}

/**
 * Calculates staking rewards in $BYE.
 * Pure function — deterministic and testable.
 *
 * Property 7 (Validates: Requirements 3.4):
 * For any (stakedAmount > 0, apyDecimal > 0, daysElapsed >= 30):
 *   reward = stakedAmount × (apy_decimal / 365) × daysElapsed
 * For daysElapsed < 30: reward = 0 (minimum staking period not met)
 *
 * Formula:
 *   - APY is expressed as a decimal (e.g., 0.10 for 10% APY)
 *   - Daily rate = apyDecimal / 365
 *   - Reward = stakedAmount × daily_rate × days_elapsed
 *
 * Invariants:
 *   - Return value is always >= 0
 *   - Return value == 0 when daysElapsed < 30
 *   - Return value > 0 when daysElapsed >= 30 and all inputs > 0
 *
 * @param stakedAmount The amount of $BYE staked (must be > 0)
 * @param apyDecimal The Annual Percentage Yield as decimal (e.g., 0.10 for 10%)
 * @param daysElapsed Number of days the $BYE has been staked
 * @returns The calculated reward amount in $BYE (>= 0)
 */
export function calculateStakingReward(
  stakedAmount: number,
  apyDecimal: number,
  daysElapsed: number
): number {
  // Minimum staking period not met
  if (daysElapsed < 30) {
    return 0;
  }

  // Guard against invalid inputs
  if (stakedAmount <= 0 || apyDecimal < 0) {
    return 0;
  }

  // Calculate reward: amount × (apy / 365) × days
  const dailyRate = apyDecimal / 365;
  const reward = stakedAmount * dailyRate * daysElapsed;

  // Ensure non-negative result (safeguard against floating-point oddities)
  return Math.max(0, reward);
}

/**
 * Validates that the Treasury balance meets the minimum threshold.
 * If not, logs a critical alert and throws an error (STOP mode).
 *
 * Property enforced:
 * - When currentBalance < minBalance, an error is thrown with code 'TREASURY_BALANCE_CRITICAL'
 *
 * @param minBalance The minimum balance threshold (e.g., in $BYE or USD)
 * @param currentBalance The current Treasury balance
 * @throws Error with code 'TREASURY_BALANCE_CRITICAL' if balance is below minimum
 */
export function checkTreasuryBalance(minBalance: number, currentBalance: number): void {
  if (currentBalance < minBalance) {
    logger.error('[BYETokenService] Treasury balance below minimum threshold', {
      currentBalance,
      minBalance,
      level: 'critical',
      code: 'TREASURY_BALANCE_CRITICAL',
    });

    throw new Error('TREASURY_BALANCE_CRITICAL');
  }
}

// ─── Database Operations (async, side effects) ──────────────────────────────

/**
 * Records a $BYE transaction in the bye_token_transactions table.
 * Validates input with BYETransactionSchema before insertion.
 *
 * @param transaction The transaction to record (without created_at)
 * @returns The UUID of the inserted record
 * @throws Error if validation fails or insertion fails
 */
export async function recordBYETransaction(
  transaction: Omit<BYETransaction, 'created_at'>
): Promise<string> {
  const payload = BYETransactionSchema.parse({
    ...transaction,
    created_at: new Date().toISOString(),
  });

  const { data, error } = await supabaseAdmin
    .from('bye_token_transactions')
    .insert(payload)
    .select('id')
    .single();

  if (error) {
    logger.error('[BYETokenService] Transaction insert failed', {
      error,
      transaction,
    });
    throw new Error(`bye_token_transactions insert failed: ${error.message}`);
  }

  if (!data) {
    throw new Error('bye_token_transactions insert returned no data');
  }

  return data.id;
}

/**
 * Gets the current $BYE balance for a user by summing all transactions.
 *
 * @param userId The user UUID
 * @returns The total $BYE balance (>= 0)
 * @throws Error if the query fails
 */
export async function getUserBYEBalance(userId: string): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('bye_token_transactions')
    .select('amount_bye')
    .eq('user_id', userId);

  if (error) {
    logger.error('[BYETokenService] Balance query failed', {
      error,
      userId,
    });
    throw new Error(`Balance query failed: ${error.message}`);
  }

  return (data || []).reduce((sum, row) => sum + (row.amount_bye ?? 0), 0);
}

/**
 * Totales de transferencias P2P del usuario (enviadas y recibidas).
 * Fuente: wallet_transfers (migración 20261117000002).
 */
export async function getUserTransferTotals(
  userId: string
): Promise<{ sent: number; received: number }> {
  const { data: sentData, error: sentError } = await supabaseAdmin
    .from('wallet_transfers')
    .select('amount_bye')
    .eq('user_id', userId)
    .eq('status', 'completed');

  if (sentError) {
    logger.error('[BYETokenService] Sent transfers query failed', { error: sentError, userId });
    throw new Error(`Sent transfers query failed: ${sentError.message}`);
  }

  const { data: receivedData, error: receivedError } = await supabaseAdmin
    .from('wallet_transfers')
    .select('amount_bye')
    .eq('to_user_id', userId)
    .eq('status', 'completed');

  if (receivedError) {
    logger.error('[BYETokenService] Received transfers query failed', {
      error: receivedError,
      userId,
    });
    throw new Error(`Received transfers query failed: ${receivedError.message}`);
  }

  const toNum = (rows: { amount_bye: unknown }[] | null) =>
    (rows || []).reduce((sum, row) => sum + Number(row.amount_bye ?? 0), 0);

  return { sent: toNum(sentData), received: toNum(receivedData) };
}

/**
 * Balance $BYE total del usuario: recompensas/staking contables
 * (bye_token_transactions) + transferencias P2P recibidas - enviadas.
 * Es la fuente autoritativa para /tokens/balance y validación de transfer/stake.
 */
export async function getUserTokenBalance(userId: string): Promise<number> {
  const [rewards, transfers] = await Promise.all([
    getUserBYEBalance(userId),
    getUserTransferTotals(userId),
  ]);
  return rewards + transfers.received - transfers.sent;
}

/**
 * Retrieves the last N transactions for a user for transparency and auditing.
 *
 * @param userId The user UUID
 * @param limit Maximum number of transactions to return (default 10)
 * @returns Array of recent transactions
 */
export async function getUserBYETransactionHistory(
  userId: string,
  limit: number = 10
): Promise<BYETransaction[]> {
  const { data, error } = await supabaseAdmin
    .from('bye_token_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    logger.error('[BYETokenService] Transaction history query failed', {
      error,
      userId,
    });
    throw new Error(`Transaction history query failed: ${error.message}`);
  }

  return (data || []) as BYETransaction[];
}

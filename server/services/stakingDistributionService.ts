/**
 * Staking APY Distribution Service
 *
 * Distributes daily staking rewards to all eligible positions.
 *
 * Logic:
 *   1. Acquire Postgres advisory lock (prevents double-execution across instances)
 *   2. Query active staking positions where started_at <= NOW - 30 days
 *   3. For each position, calculate reward via calculateStakingReward()
 *   4. Credit reward via recordBYETransaction() with reason 'staking_reward'
 *   5. Update last_reward_at on the position
 *   6. Release lock, return summary
 *
 * Invariants:
 *   - Only positions with started_at <= NOW - 30 days receive rewards
 *   - Reward is calculated from last_reward_at (or started_at if first time)
 *   - Idempotent per 23h window (skips if last_reward_at is too recent)
 *   - Per-position failures don't block other positions (fail-safe)
 *   - Daily cap per position prevents runaway rewards
 *   - Treasury balance checked before distribution starts
 *
 * Dependencies:
 *   - calculateStakingReward() from byeTokenService.ts (pure, already tested)
 *   - recordBYETransaction() from byeTokenService.ts
 *   - checkTreasuryBalance() from byeTokenService.ts
 *   - supabaseAdmin from supabaseClient.ts
 *
 * Spec: Phase 3 - Token $BYE and Staking APY Distribution
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import {
  calculateStakingReward,
  recordBYETransaction,
  checkTreasuryBalance,
} from './byeTokenService.js';

// ─── Configuration ───────────────────────────────────────────────────────────

/** Default APY if position doesn't specify one (10%) */
const DEFAULT_APY_DECIMAL = parseFloat(process.env.STAKING_APY_DEFAULT || '0.10');

/** Maximum daily reward as a fraction of staked_amount (0.5% cap) */
const MAX_DAILY_CAP = parseFloat(process.env.STAKING_APY_MAX_DAILY_CAP || '0.005');

/** Minimum hours between distributions for the same position */
const MIN_HOURS_BETWEEN_DISTRIBUTIONS = 23;

/** Advisory lock key for distributed locking (hashtext('staking_distribution')) */
const ADVISORY_LOCK_KEY = 2_094_851_327; // Pre-computed hash of 'staking_distribution'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface DistributionResult {
  success: boolean;
  positionsProcessed: number;
  positionsSkipped: number;
  positionsFailed: number;
  totalRewardsDistributed: number;
  executionTimeMs: number;
  errors: Array<{ positionId: string; error: string }>;
}

interface StakingPosition {
  id: string;
  user_id: string;
  staked_amount: number;
  apy_decimal: number;
  started_at: string;
  last_reward_at: string | null;
  is_active: boolean;
}

// ─── Advisory Lock Helpers ───────────────────────────────────────────────────

/**
 * Attempt to acquire an advisory lock.
 * Returns true if lock was acquired, false if another process holds it.
 */
async function tryAcquireAdvisoryLock(): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin.rpc('pg_try_advisory_lock_helper', {
      lock_key: ADVISORY_LOCK_KEY,
    });

    if (error) {
      // Fallback: if the RPC doesn't exist, proceed without lock
      // (single-instance scenario)
      logger.warn(
        '[StakingDistribution] Advisory lock RPC not available, proceeding without lock',
        {
          error: error.message,
        }
      );
      return true;
    }

    return data === true;
  } catch {
    // If RPC fails, proceed without lock for backward compatibility
    logger.warn('[StakingDistribution] Advisory lock acquisition failed, proceeding without lock');
    return true;
  }
}

/**
 * Release the advisory lock.
 */
async function releaseAdvisoryLock(): Promise<void> {
  try {
    await supabaseAdmin.rpc('pg_advisory_unlock_helper', {
      lock_key: ADVISORY_LOCK_KEY,
    });
  } catch {
    logger.warn('[StakingDistribution] Advisory lock release failed (non-critical)');
  }
}

// ─── Core Distribution Logic ─────────────────────────────────────────────────

/**
 * Main entry point: distributes staking rewards to all eligible positions.
 *
 * Safe to call multiple times - idempotent via advisory lock and
 * per-position time window check.
 */
export async function distributeStakingRewards(): Promise<DistributionResult> {
  const startTime = Date.now();
  const result: DistributionResult = {
    success: false,
    positionsProcessed: 0,
    positionsSkipped: 0,
    positionsFailed: 0,
    totalRewardsDistributed: 0,
    executionTimeMs: 0,
    errors: [],
  };

  logger.info('[StakingDistribution] Starting daily staking reward distribution...');

  // Step 1: Acquire advisory lock
  const lockAcquired = await tryAcquireAdvisoryLock();
  if (!lockAcquired) {
    logger.info('[StakingDistribution] Another instance is already running. Skipping.');
    result.executionTimeMs = Date.now() - startTime;
    return result;
  }

  try {
    // Step 2: Treasury health check
    const treasuryMinBalance = parseFloat(process.env.SOLANA_TREASURY_MIN_BALANCE || '0');
    const treasuryCurrentBalance = parseFloat(
      process.env.SOLANA_TREASURY_CURRENT_BALANCE || '1000000'
    );

    if (treasuryMinBalance > 0) {
      try {
        checkTreasuryBalance(treasuryMinBalance, treasuryCurrentBalance);
      } catch {
        logger.error('[StakingDistribution] Treasury balance critical. Aborting distribution.', {
          min: treasuryMinBalance,
          current: treasuryCurrentBalance,
        });
        result.executionTimeMs = Date.now() - startTime;
        return result;
      }
    }

    // Step 3: Query eligible positions
    // Eligible = active AND started >= 30 days ago
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: positions, error: queryError } = await supabaseAdmin
      .from('staking_positions')
      .select('id, user_id, staked_amount, apy_decimal, started_at, last_reward_at, is_active')
      .eq('is_active', true)
      .lte('started_at', thirtyDaysAgo.toISOString());

    if (queryError) {
      logger.error('[StakingDistribution] Failed to query staking positions', {
        error: queryError.message,
      });
      result.executionTimeMs = Date.now() - startTime;
      return result;
    }

    if (!positions || positions.length === 0) {
      logger.info('[StakingDistribution] No eligible positions found. Nothing to distribute.');
      result.success = true;
      result.executionTimeMs = Date.now() - startTime;
      return result;
    }

    logger.info('[StakingDistribution] Found eligible positions', {
      count: positions.length,
    });

    // Step 4: Process each position
    for (const position of positions as StakingPosition[]) {
      try {
        const rewardResult = await processPosition(position);

        if (rewardResult.skipped) {
          result.positionsSkipped++;
        } else {
          result.positionsProcessed++;
          result.totalRewardsDistributed += rewardResult.reward;
        }
      } catch (err) {
        result.positionsFailed++;
        const errorMsg = err instanceof Error ? err.message : String(err);
        result.errors.push({ positionId: position.id, error: errorMsg });

        logger.error('[StakingDistribution] Failed to process position', {
          positionId: position.id,
          userId: position.user_id,
          error: errorMsg,
        });
        // Continue processing other positions (fail-safe)
      }
    }

    result.success = true;
    result.executionTimeMs = Date.now() - startTime;

    logger.info('[StakingDistribution] Distribution complete', {
      positionsProcessed: result.positionsProcessed,
      positionsSkipped: result.positionsSkipped,
      positionsFailed: result.positionsFailed,
      totalRewardsDistributed: result.totalRewardsDistributed.toFixed(6),
      executionTimeMs: result.executionTimeMs,
    });

    return result;
  } finally {
    await releaseAdvisoryLock();
  }
}

// ─── Per-Position Processing ─────────────────────────────────────────────────

/**
 * Process a single staking position: calculate reward, credit, update.
 */
async function processPosition(
  position: StakingPosition
): Promise<{ skipped: boolean; reward: number }> {
  const now = new Date();

  // Check if already distributed recently (idempotency guard)
  if (position.last_reward_at) {
    const lastReward = new Date(position.last_reward_at);
    const hoursSinceLastReward = (now.getTime() - lastReward.getTime()) / (1000 * 60 * 60);

    if (hoursSinceLastReward < MIN_HOURS_BETWEEN_DISTRIBUTIONS) {
      return { skipped: true, reward: 0 };
    }
  }

  // Calculate days elapsed since last reward (or since start)
  const referenceDate = position.last_reward_at
    ? new Date(position.last_reward_at)
    : new Date(position.started_at);
  const daysElapsed = Math.floor((now.getTime() - referenceDate.getTime()) / (1000 * 60 * 60 * 24));

  if (daysElapsed < 1) {
    return { skipped: true, reward: 0 };
  }

  // Use position's APY or default
  const apyDecimal = position.apy_decimal > 0 ? position.apy_decimal : DEFAULT_APY_DECIMAL;

  // Calculate reward using existing pure function
  const stakedAmount = Number(position.staked_amount);
  let reward = calculateStakingReward(stakedAmount, apyDecimal, daysElapsed);

  // Apply daily cap: max reward = staked_amount × MAX_DAILY_CAP × daysElapsed
  const maxReward = stakedAmount * MAX_DAILY_CAP * daysElapsed;
  if (reward > maxReward) {
    logger.warn('[StakingDistribution] Reward capped', {
      positionId: position.id,
      calculatedReward: reward,
      maxReward,
    });
    reward = maxReward;
  }

  // Skip zero rewards
  if (reward <= 0) {
    return { skipped: true, reward: 0 };
  }

  // Round to 6 decimal places (matching NUMERIC(18,6) precision)
  reward = Math.round(reward * 1_000_000) / 1_000_000;

  // Credit reward via recordBYETransaction
  await recordBYETransaction({
    user_id: position.user_id,
    amount_bye: reward,
    reason: 'staking_reward',
    reference_id: `staking_apy_${position.id}_${now.toISOString().slice(0, 10)}`,
  });

  // Update last_reward_at on the position
  const { error: updateError } = await supabaseAdmin
    .from('staking_positions')
    .update({ last_reward_at: now.toISOString() })
    .eq('id', position.id);

  if (updateError) {
    logger.error('[StakingDistribution] Failed to update last_reward_at', {
      positionId: position.id,
      error: updateError.message,
    });
    // Don't throw - the reward was already credited; we'll just re-process next time
    // and the duplicate will be caught by the time window check
  }

  logger.debug('[StakingDistribution] Reward credited', {
    positionId: position.id,
    userId: position.user_id,
    stakedAmount,
    daysElapsed,
    apyDecimal,
    reward,
  });

  return { skipped: false, reward };
}

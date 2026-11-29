/**
 * ByeBut Backend - Staking APY Distribution Cron Job
 *
 * Runs daily at 03:00 UTC to distribute staking rewards to all
 * eligible positions (active, started >= 30 days ago).
 *
 * Uses node-cron (already installed) following the same pattern
 * as oauthTokenRefresh.ts and nftYieldDistributionCron.ts.
 *
 * Enable/disable via STAKING_APY_CRON_ENABLED env var.
 *
 * Spec: Phase 3 - Token $BYE and Staking APY Distribution
 */

import cron from 'node-cron';
import { logger } from '../services/logger.js';
import {
  distributeStakingRewards,
  type DistributionResult,
} from '../services/stakingDistributionService.js';

/** Default execution hour in UTC (03:00) */
const DEFAULT_HOUR_UTC = parseInt(process.env.STAKING_DISTRIBUTION_HOUR_UTC || '3', 10);

/**
 * Start the staking APY distribution cron job.
 *
 * Schedule: Daily at DEFAULT_HOUR_UTC (default 03:00 UTC)
 * Cron expression: "0 3 * * *"
 *
 * The job is safe to run multiple times:
 * - Advisory lock prevents concurrent execution across instances
 * - Per-position time window prevents double rewards
 */
export function startStakingApyCron(): void {
  const enabled = process.env.STAKING_APY_CRON_ENABLED !== 'false';

  if (!enabled) {
    logger.info(
      '[StakingCron] Staking APY distribution cron is disabled (STAKING_APY_CRON_ENABLED=false)'
    );
    return;
  }

  const cronExpression = `0 ${DEFAULT_HOUR_UTC} * * *`;

  cron.schedule(cronExpression, async () => {
    try {
      logger.info('[StakingCron] Starting scheduled staking APY distribution...');
      const result = await distributeStakingRewards();
      logDistributionResult(result);
    } catch (error) {
      logger.error('[StakingCron] Unhandled error in staking distribution:', error);
      // Don't throw - let the cron continue on next schedule
    }
  });

  logger.info(`🏦 Staking APY distribution cron scheduled (daily at ${DEFAULT_HOUR_UTC}:00 UTC)`);
}

/**
 * Manual trigger for staking distribution (for testing or emergency execution).
 */
export async function manualStakingDistribution(): Promise<DistributionResult> {
  logger.info('[StakingCron] Manual staking distribution triggered');
  const result = await distributeStakingRewards();
  logDistributionResult(result);
  return result;
}

/**
 * Log the distribution result with appropriate level.
 */
function logDistributionResult(result: DistributionResult): void {
  if (result.success) {
    logger.info('[StakingCron] Distribution completed successfully', {
      positionsProcessed: result.positionsProcessed,
      positionsSkipped: result.positionsSkipped,
      positionsFailed: result.positionsFailed,
      totalRewardsDistributed: result.totalRewardsDistributed.toFixed(6),
      executionTimeMs: result.executionTimeMs,
    });
  } else {
    logger.error('[StakingCron] Distribution failed', {
      positionsFailed: result.positionsFailed,
      errors: result.errors.slice(0, 10), // Limit logged errors
      executionTimeMs: result.executionTimeMs,
    });
  }

  if (result.errors.length > 0) {
    logger.warn('[StakingCron] Positions with errors', {
      errorCount: result.errors.length,
      firstErrors: result.errors.slice(0, 5),
    });
  }
}

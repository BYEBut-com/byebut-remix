/**
 * Property-Based Tests for BYE Token Service
 *
 * Tests validate the correctness properties specified in the Monetization spec (§8):
 * - Property 6: Reward amounts are always positive for configured reasons
 * - Property 7: Staking rewards are calculated correctly proportional to amount, APY, and time
 *
 * Testing Framework: vitest + fast-check (property-based testing)
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  calculateRewardAmount,
  calculateStakingReward,
  checkTreasuryBalance,
  type RewardReason,
} from './byeTokenService.js';

// ─── Property 6: Reward Amount Positivity ───────────────────────────────────

describe('byeTokenService - calculateRewardAmount', () => {
  it('should calculate positive reward for any configured reason', () => {
    /**
     * **Validates: Requirements 3.2**
     *
     * Property 6: For any RewardReason with a configured rate > 0,
     * calculateRewardAmount returns a positive number.
     */
    const rewardReasons = [
      'data_opt_in',
      'wellness_achievement',
      'staking_reward',
      'referral',
      'b2b_distribution',
    ] as RewardReason[];

    fc.assert(
      fc.property(
        fc.constantFrom(...rewardReasons),
        fc.integer({ min: 1, max: 1000 }),
        (reason, rate) => {
          const rewardRates: Record<string, number> = {
            data_opt_in: 10,
            wellness_achievement: 15,
            staking_reward: 5,
            referral: 20,
            b2b_distribution: 25,
          };

          rewardRates[reason] = rate;

          const reward = calculateRewardAmount(reason, rewardRates);

          expect(reward).toBeGreaterThan(0);
          expect(reward).toBe(rate);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should throw error when reward rate is not configured', () => {
    /**
     * **Validates: Requirements 3.2**
     *
     * Property 6 (part 2): Throws an explicit error when the rate is not configured.
     */
    fc.assert(
      fc.property(
        fc.constantFrom(
          'data_opt_in',
          'wellness_achievement',
          'staking_reward',
          'referral',
          'b2b_distribution'
        ),
        (reason) => {
          const emptyRates: Record<string, number> = {};

          expect(() => calculateRewardAmount(reason as RewardReason, emptyRates)).toThrow(
            /No reward rate configured/
          );
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should throw error when reward rate is <= 0', () => {
    /**
     * **Validates: Requirements 3.2**
     *
     * Property 6 (part 3): Throws error for zero or negative rates.
     */
    fc.assert(
      fc.property(
        fc.constantFrom('data_opt_in', 'wellness_achievement', 'staking_reward'),
        fc.integer({ min: -100, max: 0 }),
        (reason, invalidRate) => {
          const rates: Record<string, number> = { [reason]: invalidRate };

          expect(() => calculateRewardAmount(reason as RewardReason, rates)).toThrow(
            /Invalid reward rate/
          );
        }
      ),
      { numRuns: 50 }
    );
  });
});

// ─── Property 7: Staking Reward Proportionality ──────────────────────────────

describe('byeTokenService - calculateStakingReward', () => {
  it('should return 0 when staking period is less than 30 days', () => {
    /**
     * **Validates: Requirements 3.4**
     *
     * Property 7 (part 1): For any days_elapsed < 30, calculateStakingReward returns 0.
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100000 }),
        fc.integer({ min: 1, max: 100 }),
        fc.integer({ min: 0, max: 29 }),
        (stakedAmount, apyPercent, daysElapsed) => {
          const apyDecimal = apyPercent / 100;
          const reward = calculateStakingReward(stakedAmount, apyDecimal, daysElapsed);

          expect(reward).toBe(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should calculate reward proportionally when staking period is >= 30 days', () => {
    /**
     * **Validates: Requirements 3.4**
     *
     * Property 7 (part 2): For any (stakedAmount > 0, apyDecimal > 0, daysElapsed >= 30):
     *   calculateStakingReward == stakedAmount × (apy_decimal / 365) × daysElapsed
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100000 }),
        fc.integer({ min: 1, max: 100 }),
        fc.integer({ min: 30, max: 3650 }),
        (stakedAmount, apyPercent, daysElapsed) => {
          const apyDecimal = apyPercent / 100;
          const reward = calculateStakingReward(stakedAmount, apyDecimal, daysElapsed);

          const dailyRate = apyDecimal / 365;
          const expectedReward = stakedAmount * dailyRate * daysElapsed;

          expect(reward).toBeCloseTo(expectedReward, 2);
          expect(reward).toBeGreaterThan(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should always return non-negative value', () => {
    /**
     * **Validates: Requirements 3.4**
     *
     * Property 7 (part 3): For any valid inputs, calculateStakingReward >= 0.
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100000 }),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 3650 }),
        (stakedAmount, apyPercent, daysElapsed) => {
          const apyDecimal = apyPercent / 100;
          const reward = calculateStakingReward(stakedAmount, apyDecimal, daysElapsed);

          expect(reward).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 150 }
    );
  });

  it('should return exact formula result within floating-point precision', () => {
    /**
     * **Validates: Requirements 3.4**
     *
     * Property 7 (verification): Test with known exact values.
     */
    const testCases = [
      [100, 0.1, 30, 100 * (0.1 / 365) * 30],
      [1000, 0.05, 365, 1000 * (0.05 / 365) * 365],
      [500, 0.2, 60, 500 * (0.2 / 365) * 60],
      [10000, 0.01, 90, 10000 * (0.01 / 365) * 90],
    ];

    testCases.forEach(([stakedAmount, apyDecimal, daysElapsed, expected]) => {
      const reward = calculateStakingReward(
        stakedAmount as number,
        apyDecimal as number,
        daysElapsed as number
      );
      expect(reward).toBeCloseTo(expected as number, 2);
    });
  });
});

// ─── Property 8: Treasury Balance Checking ───────────────────────────────────

describe('byeTokenService - checkTreasuryBalance', () => {
  it('should throw error when balance is below minimum threshold', () => {
    /**
     * **Validates: Requirements 3.5**
     *
     * Property 8: When currentBalance < minBalance, checkTreasuryBalance throws error.
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 1000000 }),
        fc.integer({ min: 1, max: 1000 }),
        (minBalance, deficit) => {
          const currentBalance = minBalance - deficit;

          if (currentBalance < minBalance) {
            expect(() => checkTreasuryBalance(minBalance, currentBalance)).toThrow(
              'TREASURY_BALANCE_CRITICAL'
            );
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should not throw error when balance meets or exceeds minimum', () => {
    /**
     * **Validates: Requirements 3.5**
     *
     * Property 8 (negation): When currentBalance >= minBalance, no error is thrown.
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000000 }),
        fc.integer({ min: 0, max: 1000000 }),
        (minBalance, buffer) => {
          const currentBalance = minBalance + buffer;

          expect(() => checkTreasuryBalance(minBalance, currentBalance)).not.toThrow();
        }
      ),
      { numRuns: 100 }
    );
  });
});

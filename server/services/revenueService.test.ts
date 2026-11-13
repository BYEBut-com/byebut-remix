/**
 * Revenue Service Tests
 * Property-based tests for MRR calculation and decline detection
 *
 * Framework: vitest + fast-check (property-based testing)
 *
 * Properties Tested:
 * - P25: MRR is exact sum of subscriptions, non-negative, and ARR = MRR * 12
 * - P26: MRR decline alert triggers only when current < previous * 0.9, false when prev <= 0
 */

import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import { supabaseAdmin } from './supabaseClient.js';
import {
  calculateMRR,
  calculateARR,
  checkMRRDeclineAlert,
  generateRevenueMetricsReport,
  ActiveSubscription,
  BillingLedgerEntry,
  calculateMRRFromBillingLedger,
  recordBillingLedgerEntry,
} from './revenueService.js';

describe('RevenueService - Pure Functions', () => {
  it('marks metrics unavailable until billing and payment data are reliable', async () => {
    await expect(generateRevenueMetricsReport()).resolves.toMatchObject({
      data_status: 'unavailable',
      reason_code: 'BILLING_AND_PAYMENT_LEDGER_INCOMPLETE',
      revenue_collected_usd: null,
      mrr_usd: null,
      arr_usd: null,
      churn_rate: null,
      arpu_by_segment: null,
    });
  });

  it('withholds the report when approved ledger rows use an unconverted currency', async () => {
    const query = {
      select: vi.fn(),
      in: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
    };
    query.select.mockReturnValue(query);
    query.in.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockResolvedValue({
      data: [{ currency: 'ARS' }],
      error: null,
    });
    const fromSpy = vi.spyOn(supabaseAdmin, 'from').mockReturnValue(query as never);

    try {
      await expect(generateRevenueMetricsReport()).resolves.toMatchObject({
        data_status: 'unavailable',
        reason_code: 'BILLING_CURRENCY_CONVERSION_UNVERIFIED',
        revenue_collected_usd: null,
        mrr_usd: null,
        arr_usd: null,
      });
    } finally {
      fromSpy.mockRestore();
    }
  });

  it('calculates MRR only from approved recurring billing ledger entries', () => {
    const entries: BillingLedgerEntry[] = [
      {
        provider: 'mercadopago',
        customer_id: 'user-1',
        provider_reference_id: 'mp-001',
        amount_usd: 19.99,
        currency: 'USD',
        billing_cycle: 'monthly',
        status: 'approved',
        is_recurring: true,
        is_refunded: false,
        created_at: new Date().toISOString(),
      },
      {
        provider: 'mercadopago',
        customer_id: 'user-2',
        provider_reference_id: 'mp-002',
        amount_usd: 120,
        currency: 'USD',
        billing_cycle: 'annual',
        status: 'approved',
        is_recurring: true,
        is_refunded: false,
        created_at: new Date().toISOString(),
      },
      {
        provider: 'mercadopago',
        customer_id: 'user-3',
        provider_reference_id: 'mp-003',
        amount_usd: 10,
        currency: 'USD',
        billing_cycle: 'monthly',
        status: 'refunded',
        is_recurring: true,
        is_refunded: true,
        created_at: new Date().toISOString(),
      },
      {
        provider: 'mercadopago',
        customer_id: 'user-4',
        provider_reference_id: 'mp-004',
        amount_usd: 25,
        currency: 'USD',
        billing_cycle: 'monthly',
        status: 'rejected',
        is_recurring: true,
        is_refunded: false,
        created_at: new Date().toISOString(),
      },
    ];

    const mrr = calculateMRRFromBillingLedger(entries);
    expect(mrr).toBeCloseTo(29.99, 2); // 19.99 + 120/12
  });

  it('rejects approved recurring entries that have not been converted to USD', () => {
    expect(() =>
      calculateMRRFromBillingLedger([
        {
          provider: 'mercadopago',
          customer_id: 'user-ars',
          provider_reference_id: 'mp-ars',
          amount_usd: 1000,
          currency: 'ARS',
          billing_cycle: 'monthly',
          status: 'approved',
          is_recurring: true,
          is_refunded: false,
          created_at: new Date().toISOString(),
        },
      ])
    ).toThrow('currency must be converted to USD');
  });

  it('writes only columns present in the verified USD billing ledger', async () => {
    const query = { upsert: vi.fn().mockResolvedValue({ error: null }) };
    const fromSpy = vi.spyOn(supabaseAdmin, 'from').mockReturnValue(query as never);

    try {
      const result = await recordBillingLedgerEntry({
        provider: 'mercadopago',
        customer_id: 'cus_test',
        provider_reference_id: 'in_test',
        provider_event_id: 'evt_test',
        provider_event_type: 'invoice.payment_succeeded',
        amount_native: 9.99,
        amount_usd: 9.99,
        currency: 'USD',
        billing_cycle: 'monthly',
        status: 'paid',
        is_recurring: true,
        is_refunded: false,
      });

      expect(result).toEqual({ recorded: true });
      expect(fromSpy).toHaveBeenCalledTimes(1);
      expect(fromSpy).toHaveBeenCalledWith('billing_ledger');
      expect(query.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          amount_usd: 9.99,
          currency: 'USD',
          billing_cycle: 'monthly',
        }),
        { onConflict: 'provider,provider_reference_id' }
      );
    } finally {
      fromSpy.mockRestore();
    }
  });

  it('does not persist non-USD payments without a verified conversion rate', async () => {
    const fromSpy = vi.spyOn(supabaseAdmin, 'from');

    try {
      const result = await recordBillingLedgerEntry({
        provider: 'mercadopago',
        customer_id: 'payer_test',
        provider_reference_id: 'mp_test',
        provider_event_id: 'mp_evt_test',
        amount_native: 400,
        amount_usd: null,
        currency: 'UYU',
        billing_cycle: null,
        status: 'approved',
        is_recurring: false,
        is_refunded: false,
      });

      expect(result).toEqual({
        recorded: false,
        reason_code: 'BILLING_CURRENCY_CONVERSION_UNVERIFIED',
      });
      expect(fromSpy).not.toHaveBeenCalled();
    } finally {
      fromSpy.mockRestore();
    }
  });

  it('does not infer a recurring billing cycle from the transaction amount', async () => {
    const fromSpy = vi.spyOn(supabaseAdmin, 'from');

    try {
      const result = await recordBillingLedgerEntry({
        provider: 'mercadopago',
        customer_id: 'payer_test',
        provider_reference_id: 'mp_unknown_cycle',
        amount_native: 25,
        amount_usd: 25,
        currency: 'USD',
        billing_cycle: null,
        status: 'approved',
        is_recurring: true,
        is_refunded: false,
      });

      expect(result).toEqual({
        recorded: false,
        reason_code: 'BILLING_INTERVAL_UNVERIFIED',
      });
      expect(fromSpy).not.toHaveBeenCalled();
    } finally {
      fromSpy.mockRestore();
    }
  });

  describe('calculateMRR - Property 25: MRR is exact sum of subscriptions', () => {
    /**
     * Property 25 (Requirements 11.2):
     * `calculateMRR([...subs])` == suma aritmética exacta de todos los `monthly_amount_usd`
     * ARR = MRR * 12
     *
     * Validates: Requirements 11.2
     */
    it('**Validates: Requirements 11.2** - MRR equals exact sum of all subscription amounts', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              monthly_amount_usd: fc.float({
                min: 0,
                max: 10000,
                noNaN: true,
              }),
            }),
            { minLength: 0, maxLength: 100 }
          ),
          (subscriptions: ActiveSubscription[]) => {
            // Calculate MRR using function
            const mrr = calculateMRR(subscriptions);

            // Calculate expected sum manually
            const expectedSum = subscriptions.reduce((sum, sub) => sum + sub.monthly_amount_usd, 0);

            // MRR should equal the exact sum (within floating point tolerance)
            // We allow for rounding to 2 decimal places
            const roundedExpected = Math.round(expectedSum * 100) / 100;
            expect(mrr).toBe(roundedExpected);

            // MRR must be non-negative
            expect(mrr).toBeGreaterThanOrEqual(0);

            // ARR should be MRR * 12
            const arr = calculateARR(mrr);
            const expectedARR = Math.round(mrr * 12 * 100) / 100;
            expect(arr).toBe(expectedARR);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('MRR with empty array returns 0', () => {
      const mrr = calculateMRR([]);
      expect(mrr).toBe(0);
      expect(calculateARR(mrr)).toBe(0);
    });

    it('MRR with single subscription returns that subscription amount', () => {
      fc.assert(
        fc.property(fc.float({ min: 0, max: 10000, noNaN: true }), (amount: number) => {
          const subscriptions = [{ monthly_amount_usd: amount }];
          const mrr = calculateMRR(subscriptions);
          const expectedMRR = Math.round(amount * 100) / 100;
          expect(mrr).toBe(expectedMRR);
        }),
        { numRuns: 50 }
      );
    });

    it('MRR is commutative: order of subscriptions does not affect result', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              monthly_amount_usd: fc.float({
                min: 0,
                max: 10000,
                noNaN: true,
              }),
            }),
            { minLength: 2, maxLength: 10 }
          ),
          (subscriptions: ActiveSubscription[]) => {
            const mrrOriginal = calculateMRR(subscriptions);

            // Reverse order
            const reversed = [...subscriptions].reverse();
            const mrrReversed = calculateMRR(reversed);

            // Result should be identical
            expect(mrrReversed).toBe(mrrOriginal);
          }
        ),
        { numRuns: 50 }
      );
    });

    it('MRR rejects invalid input (negative amounts)', () => {
      expect(() => {
        calculateMRR([{ monthly_amount_usd: -10 }]);
      }).toThrow();
    });

    it('MRR rejects non-array input', () => {
      expect(() => {
        calculateMRR(null as any);
      }).toThrow();
    });
  });

  describe('checkMRRDeclineAlert - Property 26: Decline detection logic', () => {
    /**
     * Property 26 (Requirements 11.3):
     * `checkMRRDeclineAlert(prev, curr)` retorna `true` si y solo si `curr < prev * 0.9`
     * `false` cuando `prev <= 0`
     *
     * Validates: Requirements 11.3
     */
    it('**Validates: Requirements 11.3** - Alert triggers only when current < previous * 0.9', () => {
      fc.assert(
        fc.property(
          fc.tuple(
            fc.float({ min: 1, max: 100000, noNaN: true }), // previous
            fc.float({ min: 0, max: 100000, noNaN: true }) // current
          ),
          ([mrrPrev, mrrCurr]: [number, number]) => {
            const shouldAlert = checkMRRDeclineAlert(mrrPrev, mrrCurr);

            // Calculate threshold
            const threshold = mrrPrev * 0.9;

            // Alert should be true if and only if current < threshold
            if (mrrCurr < threshold) {
              expect(shouldAlert).toBe(true);
            } else {
              expect(shouldAlert).toBe(false);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('No alert when previous MRR is zero', () => {
      fc.assert(
        fc.property(fc.float({ min: 0, max: 100000, noNaN: true }), (mrrCurr: number) => {
          const shouldAlert = checkMRRDeclineAlert(0, mrrCurr);
          expect(shouldAlert).toBe(false);
        }),
        { numRuns: 50 }
      );
    });

    it('No alert when previous MRR is negative', () => {
      fc.assert(
        fc.property(
          fc.tuple(
            fc.integer({ min: -1000, max: -1 }), // negative previous
            fc.integer({ min: 0, max: 10000 }) // current
          ),
          ([mrrPrev, mrrCurr]: [number, number]) => {
            // Should throw error on negative previous MRR
            expect(() => {
              checkMRRDeclineAlert(mrrPrev, mrrCurr);
            }).toThrow();
          }
        ),
        { numRuns: 30 }
      );
    });

    it('Alert triggers at exactly 10% decline', () => {
      const prev = 1000;
      const curr = 899.99; // Just under 90% of previous (threshold is 900)
      expect(checkMRRDeclineAlert(prev, curr)).toBe(true);

      const currExact = 900; // Exactly at threshold
      expect(checkMRRDeclineAlert(prev, currExact)).toBe(false);

      const currAbove = 900.01; // Above threshold
      expect(checkMRRDeclineAlert(prev, currAbove)).toBe(false);
    });

    it('Custom threshold percentage works correctly', () => {
      fc.assert(
        fc.property(
          fc.tuple(
            fc.float({ min: 1, max: 100000, noNaN: true }),
            fc.float({ min: 0, max: 100000, noNaN: true }),
            fc.integer({ min: 1, max: 99 }) // threshold percentage
          ),
          ([mrrPrev, mrrCurr, threshold]: [number, number, number]) => {
            const shouldAlert = checkMRRDeclineAlert(mrrPrev, mrrCurr, threshold);

            // Calculate threshold
            const expectedThreshold = mrrPrev * (1 - threshold / 100);

            // Alert should match comparison
            if (mrrCurr < expectedThreshold) {
              expect(shouldAlert).toBe(true);
            } else {
              expect(shouldAlert).toBe(false);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('Rejects invalid threshold percentage', () => {
      expect(() => {
        checkMRRDeclineAlert(1000, 800, 0); // threshold <= 0
      }).toThrow();

      expect(() => {
        checkMRRDeclineAlert(1000, 800, 101); // threshold > 100
      }).toThrow();
    });

    it('No alert for identical MRR (0% decline)', () => {
      fc.assert(
        fc.property(fc.float({ min: 1, max: 100000, noNaN: true }), (mrr: number) => {
          const shouldAlert = checkMRRDeclineAlert(mrr, mrr);
          expect(shouldAlert).toBe(false);
        }),
        { numRuns: 50 }
      );
    });

    it('No alert for growth (current > previous)', () => {
      fc.assert(
        fc.property(
          fc.tuple(
            fc.float({ min: 1, max: 50000, noNaN: true }), // previous
            fc.float({ min: 0, max: 50000, noNaN: true }) // growth
          ),
          ([mrrPrev, growth]: [number, number]) => {
            const mrrCurr = mrrPrev + Math.abs(growth);
            const shouldAlert = checkMRRDeclineAlert(mrrPrev, mrrCurr);
            expect(shouldAlert).toBe(false);
          }
        ),
        { numRuns: 50 }
      );
    });

    it('Alert for catastrophic decline (e.g., 50% drop)', () => {
      const prev = 1000;
      const curr = 500; // 50% decline (much more than 10%)
      expect(checkMRRDeclineAlert(prev, curr)).toBe(true);
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('calculateMRR handles very small amounts', () => {
      const subscriptions = [
        { monthly_amount_usd: 0.01 },
        { monthly_amount_usd: 0.02 },
        { monthly_amount_usd: 0.03 },
      ];
      const mrr = calculateMRR(subscriptions);
      expect(mrr).toBe(0.06);
    });

    it('calculateMRR handles large arrays', () => {
      const subscriptions = Array(1000).fill({ monthly_amount_usd: 1 });
      const mrr = calculateMRR(subscriptions);
      expect(mrr).toBe(1000);
    });

    it('calculateARR is consistent across multiple calls', () => {
      const mrr = 5000;
      const arr1 = calculateARR(mrr);
      const arr2 = calculateARR(mrr);
      expect(arr1).toBe(arr2);
    });

    it('checkMRRDeclineAlert is deterministic', () => {
      const result1 = checkMRRDeclineAlert(1000, 850);
      const result2 = checkMRRDeclineAlert(1000, 850);
      expect(result1).toBe(result2);
    });
  });
});

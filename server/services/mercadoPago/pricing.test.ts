/**
 * Mercado Pago Pricing Tests
 *
 * CRITICAL: Tests for pricing calculations and prorating functions.
 * These tests cover the money-related logic with highest business impact.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getTierPricing,
  calculateProrating,
  updateSubscriptionWithProrating,
  changeFamilyPlanWithProrating,
  changeEnterprisePlanWithProrating,
} from './pricing.js';

// Mock dependencies
vi.mock('../supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn((tableName: string) => ({
      insert: vi.fn(() => ({ error: null })),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(() => ({ data: null, error: null })),
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({ error: null })),
      })),
    })),
  },
}));

vi.mock('../../config/pricing.js', () => ({
  FAMILY_PRICING: {
    premium: {
      monthlyUSD: 5.99,
      annualUSD: 49.99,
      trialDays: 7,
      mpPlanReason: 'Suscripción ByeBut Premium Familiar',
    },
  },
  getCorporateTier: vi.fn((seats) => {
    if (seats <= 50)
      return {
        label: 'Starter',
        minSeats: 10,
        maxSeats: 50,
        monthlyPerSeatUSD: 8.0,
        annualPerSeatUSD: 6.5,
        discountPct: 0,
      };
    if (seats <= 250)
      return {
        label: 'Growth',
        minSeats: 51,
        maxSeats: 250,
        monthlyPerSeatUSD: 6.5,
        annualPerSeatUSD: 5.2,
        discountPct: 19,
      };
    return {
      label: 'Scale',
      minSeats: 251,
      maxSeats: 1000,
      monthlyPerSeatUSD: 5.0,
      annualPerSeatUSD: 4.0,
      discountPct: 38,
    };
  }),
}));

vi.mock('./mappers.js', () => ({
  calculateMaxDevices: vi.fn(() => 5),
}));

describe('MercadoPago Pricing Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getTierPricing', () => {
    it('should return correct pricing for starter tier', () => {
      const result = getTierPricing(25);

      expect(result).toMatchObject({
        usdMonthlyPerSeat: 8.0,
        tierName: expect.stringContaining('Starter'),
        discountPct: 0,
      });
    });

    it('should return correct pricing for growth tier', () => {
      const result = getTierPricing(100);

      expect(result).toMatchObject({
        usdMonthlyPerSeat: 6.5,
        tierName: expect.stringContaining('Growth'),
        discountPct: 19,
      });
    });

    it('should return correct pricing for scale tier', () => {
      const result = getTierPricing(500);

      expect(result).toMatchObject({
        usdMonthlyPerSeat: 5.0,
        tierName: expect.stringContaining('Scale'),
        discountPct: 38,
      });
    });

    it('should return scale tier for very large seat counts', () => {
      const result = getTierPricing(2000);

      expect(result).toMatchObject({
        usdMonthlyPerSeat: 5.0,
        tierName: expect.stringContaining('Scale'),
        discountPct: 38,
      });
    });
  });

  describe('calculateProrating', () => {
    it('should calculate prorating for upgrade scenario', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 50,
                current_period_ends_at: new Date(
                  Date.now() + 15 * 24 * 60 * 60 * 1000
                ).toISOString(),
                activated_at: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
                created_at: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
              },
              error: null,
            }),
          }),
        }),
      } as any);

      const result = await calculateProrating('sub-123', 100);

      expect(result.oldPlan.amount).toBe(50);
      expect(result.newPlan.amount).toBe(100);
      expect(result.calculation.isUpgrade).toBe(true);
      expect(result.calculation.proratedAmount).toBeGreaterThan(0);
      expect(result.calculation.creditIfDowngrade).toBe(0);
    });

    it('should calculate prorating for downgrade scenario', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 100,
                current_period_ends_at: new Date(
                  Date.now() + 15 * 24 * 60 * 60 * 1000
                ).toISOString(),
                activated_at: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
                created_at: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
              },
              error: null,
            }),
          }),
        }),
      } as any);

      const result = await calculateProrating('sub-123', 50);

      expect(result.oldPlan.amount).toBe(100);
      expect(result.newPlan.amount).toBe(50);
      expect(result.calculation.isUpgrade).toBe(false);
      expect(result.calculation.proratedAmount).toBeLessThan(0);
      expect(result.calculation.creditIfDowngrade).toBeGreaterThan(0);
    });

    it('should handle subscription not found error', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { message: 'Subscription not found' },
            }),
          }),
        }),
      } as any);

      await expect(calculateProrating('sub-123', 100)).rejects.toThrow('Subscription not found');
    });

    it('should calculate daily rates correctly', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 60, // 30-day period = $2/day
                current_period_ends_at: new Date(
                  Date.now() + 15 * 24 * 60 * 60 * 1000
                ).toISOString(),
                activated_at: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
                created_at: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
              },
              error: null,
            }),
          }),
        }),
      } as any);

      const result = await calculateProrating('sub-123', 90); // $3/day

      expect(result.calculation.oldPlanDailyRate).toBeCloseTo(2, 1);
      expect(result.calculation.newPlanDailyRate).toBeCloseTo(3, 1);
    });
  });

  describe('updateSubscriptionWithProrating', () => {
    it('should return mock response (SDK limitation)', async () => {
      const result = await updateSubscriptionWithProrating({
        preapprovalId: 'mp-123',
        newAmount: 100,
        reason: 'Plan upgrade',
        autoRecurring: {
          frequency: 1,
          frequencyType: 'months',
          transactionAmount: 100,
          currencyId: 'USD',
        },
        proration: true,
      });

      expect(result).toEqual({
        id: 'mp-123',
        status: 'authorized',
      });
    });

    it('should handle without proration parameter', async () => {
      const result = await updateSubscriptionWithProrating({
        preapprovalId: 'mp-123',
        newAmount: 100,
        reason: 'Plan upgrade',
        autoRecurring: {
          frequency: 1,
          frequencyType: 'months',
          transactionAmount: 100,
          currencyId: 'USD',
        },
      });

      expect(result).toEqual({
        id: 'mp-123',
        status: 'authorized',
      });
    });
  });

  describe('changeFamilyPlanWithProrating', () => {
    it('should change from monthly to annual with prorating', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 5.99,
                billing_cycle: 'monthly',
                user_id: 'user-123', // Test fixture, // Test fixture
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any);

      const result = await changeFamilyPlanWithProrating({
        subscriptionId: 'sub-123',
        newBillingCycle: 'annual',
        enableProrating: true,
        userId: 'user-123',
      });

      expect(result.success).toBe(true);
      expect(result.subscription.amount).toBe(49.99);
      expect(result.subscription.billing_cycle).toBe('annual');
      expect(result.prorating).not.toBeNull();
    });

    it('should change from annual to monthly with prorating', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 49.99,
                billing_cycle: 'annual',
                user_id: 'user-123', // Test fixture, // Test fixture
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any);

      const result = await changeFamilyPlanWithProrating({
        subscriptionId: 'sub-123',
        newBillingCycle: 'monthly',
        enableProrating: true,
        userId: 'user-123',
      });

      expect(result.success).toBe(true);
      expect(result.subscription.amount).toBe(5.99);
      expect(result.subscription.billing_cycle).toBe('monthly');
    });

    it('should handle change without prorating', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 5.99,
                billing_cycle: 'monthly',
                user_id: 'user-123', // Test fixture, // Test fixture
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any);

      const result = await changeFamilyPlanWithProrating({
        subscriptionId: 'sub-123',
        newBillingCycle: 'annual',
        enableProrating: false,
        userId: 'user-123',
      });

      expect(result.success).toBe(true);
      expect(result.prorating).toBeNull();
    });

    it('should handle subscription not found', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { message: 'Subscription not found' },
            }),
          }),
        }),
      } as any);

      await expect(
        changeFamilyPlanWithProrating({
          subscriptionId: 'sub-123',
          newBillingCycle: 'annual',
          enableProrating: true,
        })
      ).rejects.toThrow('Subscription not found');
    });

    it('should log subscription change to audit table', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 5.99,
                billing_cycle: 'monthly',
                user_id: 'user-123', // Test fixture, // Test fixture
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any);

      await changeFamilyPlanWithProrating({
        subscriptionId: 'sub-123',
        newBillingCycle: 'annual',
        enableProrating: true,
        userId: 'user-123',
      });

      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscription_changes');
    });
  });

  describe('changeEnterprisePlanWithProrating', () => {
    it('should change enterprise plan with prorating', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 400, // 50 seats * $8
                seats: 50,
                billing_cycle: 'monthly',
                user_id: 'user-123', // Test fixture, // Test fixture
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any);

      const result = await changeEnterprisePlanWithProrating({
        subscriptionId: 'sub-123',
        newSeats: 100,
        newBillingCycle: 'annual',
        enableProrating: true,
        userId: 'user-123',
      });

      expect(result.success).toBe(true);
      expect(result.subscription.seats).toBe(100);
      expect(result.subscription.billing_cycle).toBe('annual');
      expect(result.prorating).not.toBeNull();
    });

    it('should calculate correct amount for growth tier', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 400,
                seats: 50,
                billing_cycle: 'monthly',
                user_id: 'user-123', // Test fixture, // Test fixture
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any);

      const result = await changeEnterprisePlanWithProrating({
        subscriptionId: 'sub-123',
        newSeats: 100,
        newBillingCycle: 'monthly',
        enableProrating: false,
        userId: 'user-123',
      });

      // Growth tier: 100 seats * $6.50 = $650
      expect(result.subscription.amount).toBe(650);
    });

    it('should handle change to scale tier', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 400,
                seats: 50,
                billing_cycle: 'monthly',
                user_id: 'user-123', // Test fixture, // Test fixture
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any);

      const result = await changeEnterprisePlanWithProrating({
        subscriptionId: 'sub-123',
        newSeats: 300,
        newBillingCycle: 'annual',
        enableProrating: true,
        userId: 'user-123',
      });

      // Scale tier: 300 seats * $4.00 * 12 months = $14,400
      expect(result.subscription.amount).toBe(14400);
    });

    it('should handle subscription not found', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { message: 'Subscription not found' },
            }),
          }),
        }),
      } as any);

      await expect(
        changeEnterprisePlanWithProrating({
          subscriptionId: 'sub-123',
          newSeats: 100,
          newBillingCycle: 'annual',
          enableProrating: true,
        })
      ).rejects.toThrow('Subscription not found');
    });

    it('should log enterprise plan change to audit table', async () => {
      const { supabaseAdmin } = await import('../supabaseClient.js');
      vi.mocked(supabaseAdmin.from).mockReturnValue({
        insert: vi.fn(() => ({ error: null })),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'sub-123',
                mp_preapproval_id: 'mp-123',
                amount: 400,
                seats: 50,
                billing_cycle: 'monthly',
                user_id: 'user-123', // Test fixture, // Test fixture
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any);

      await changeEnterprisePlanWithProrating({
        subscriptionId: 'sub-123',
        newSeats: 100,
        newBillingCycle: 'annual',
        enableProrating: true,
        userId: 'user-123',
      });

      expect(supabaseAdmin.from).toHaveBeenCalledWith('subscription_changes');
    });
  });
});

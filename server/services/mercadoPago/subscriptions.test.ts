/**
 * Mercado Pago Subscriptions Tests
 *
 * CRITICAL: Tests for subscription creation and management functions.
 * These tests cover the money-related logic with highest business impact.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PreApprovalPlan } from 'mercadopago';
import {
  initializeSubscriptionsModule,
  createSubscriptionPlan,
  createFamilySubscription,
  createFamilySubscriptionWithCardToken,
  createSubscriptionWithCardToken,
  validateCardToken,
} from './subscriptions.js';
import type { SubscriptionPlanRequest } from './types.js';

// Mock Mercado Pago PreApprovalPlan client
const mockPreapprovalPlan = {
  create: vi.fn(),
} as unknown as PreApprovalPlan;

// Mock dependencies
vi.mock('../supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      insert: vi.fn(() => ({ error: null })),
      select: vi.fn(() => ({ single: vi.fn(() => ({ data: null, error: null })) })),
      update: vi.fn(() => ({ eq: vi.fn(() => ({ error: null })) })),
    })),
  },
}));

vi.mock('../../config/pricing.js', () => ({
  FAMILY_PRICING: {
    premium: {
      monthlyUSD: 9.99,
      annualUSD: 99.99,
      trialDays: 7,
      mpPlanReason: 'Suscripción ByeBut Premium Familiar',
    },
  },
  getCorporateTier: vi.fn((seats) => ({
    label: 'Growth',
    minSeats: 51,
    maxSeats: 250,
    monthlyPerSeatUSD: 6.5,
    annualPerSeatUSD: 5.2,
    discountPct: 19,
  })),
  getFamilyPlanPrice: vi.fn((plan, billingCycle, currency = 'UYU') => {
    const amount =
      currency === 'UYU'
        ? billingCycle === 'monthly'
          ? 390
          : 3900
        : billingCycle === 'monthly'
          ? 9.99
          : 99.99;
    return { amount, currency };
  }),
}));

vi.mock('./mappers.js', () => ({
  calculateMaxDevices: vi.fn(() => 5),
}));

describe('MercadoPago Subscriptions Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'test-token';
    initializeSubscriptionsModule({
      preapprovalPlan: mockPreapprovalPlan,
      mpAccessToken: 'test-token',
      FORCE_SIMULATION: false,
    });
  });

  describe('createSubscriptionPlan', () => {
    it('should create subscription plan successfully', async () => {
      const mockResult = {
        id: 'plan-123',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'pending',
        reason: 'Test Plan',
        external_reference: 'REF-123',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      const request: SubscriptionPlanRequest = {
        reason: 'Test Plan',
        externalReference: 'REF-123',
        payerEmail: 'test@example.com',
        seats: 10,
        amountPerSeat: 5,
        totalAmount: 50,
        currency: 'USD',
        billingCycle: 'monthly',
        backUrl: 'https://example.com/success',
        clientName: 'Test Client',
        segment: 'enterprise',
        taxId: '123456789',
      };

      const result = await createSubscriptionPlan(request);

      expect(result).toMatchObject({
        id: 'plan-123',
        preapprovalPlanId: 'plan-123',
        initPoint: 'https://checkout.mercadopago.com/xxx',
        status: 'pending',
        reason: 'Test Plan',
        externalReference: 'REF-123',
      });
      expect(mockPreapprovalPlan.create).toHaveBeenCalledWith({
        body: expect.objectContaining({
          reason: 'Test Plan',
          external_reference: 'REF-123',
          payer_email: 'test@example.com',
        }),
      });
    });

    it('should throw error when MERCADOPAGO_ACCESS_TOKEN is not configured', async () => {
      process.env.MERCADOPAGO_ACCESS_TOKEN = '';
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: '',
        FORCE_SIMULATION: false,
      });

      const request: SubscriptionPlanRequest = {
        reason: 'Test Plan',
        externalReference: 'REF-123',
        payerEmail: 'test@example.com',
        seats: 10,
        amountPerSeat: 5,
        totalAmount: 50,
        currency: 'USD',
        billingCycle: 'monthly',
        backUrl: 'https://example.com/success',
        clientName: 'Test Client',
        segment: 'enterprise',
        taxId: '123456789',
      };

      await expect(createSubscriptionPlan(request)).rejects.toThrow(
        'MERCADOPAGO_ACCESS_TOKEN not configured'
      );
    });

    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const request: SubscriptionPlanRequest = {
        reason: 'Test Plan',
        externalReference: 'REF-123',
        payerEmail: 'test@example.com',
        seats: 10,
        amountPerSeat: 5,
        totalAmount: 50,
        currency: 'USD',
        billingCycle: 'monthly',
        backUrl: 'https://example.com/success',
        clientName: 'Test Client',
        segment: 'enterprise',
        taxId: '123456789',
      };

      const result = await createSubscriptionPlan(request);

      expect(result.status).toBe('pending');
      expect(result.id).toMatch(/^sim-/);
      expect(mockPreapprovalPlan.create).not.toHaveBeenCalled();
    });

    it('should handle API errors gracefully', async () => {
      vi.mocked(mockPreapprovalPlan.create).mockRejectedValue(new Error('API Error'));

      const request: SubscriptionPlanRequest = {
        reason: 'Test Plan',
        externalReference: 'REF-123',
        payerEmail: 'test@example.com',
        seats: 10,
        amountPerSeat: 5,
        totalAmount: 50,
        currency: 'USD',
        billingCycle: 'monthly',
        backUrl: 'https://example.com/success',
        clientName: 'Test Client',
        segment: 'enterprise',
        taxId: '123456789',
      };

      await expect(createSubscriptionPlan(request)).rejects.toThrow('API Error');
    });
  });

  describe('createFamilySubscription', () => {
    it('should create family subscription monthly', async () => {
      const mockResult = {
        id: 'fam-plan-123',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'pending',
        reason: 'Suscripción ByeBut Premium Familiar',
        external_reference: 'FAM-REF-123',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      const result = await createFamilySubscription({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'FAM-REF-123',
      });

      expect(result).toMatchObject({
        id: 'fam-plan-123',
        preapprovalPlanId: 'fam-plan-123',
        status: 'pending',
        reason: 'Suscripción ByeBut Premium Familiar',
        externalReference: 'FAM-REF-123',
      });
      expect(mockPreapprovalPlan.create).toHaveBeenCalledWith({
        body: expect.objectContaining({
          reason: 'Suscripción ByeBut Premium Familiar',
          auto_recurring: expect.objectContaining({
            frequency: 1,
            transaction_amount: 9.99,
            free_trial: expect.objectContaining({
              frequency: 7,
            }),
          }),
        }),
      });
    });

    it('should create family subscription annual', async () => {
      const mockResult = {
        id: 'fam-plan-123',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'pending',
        reason: 'Suscripción ByeBut Premium Familiar',
        external_reference: 'FAM-REF-123',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      const result = await createFamilySubscription({
        payerEmail: 'parent@example.com',
        billingCycle: 'annual',
        currency: 'USD',
        externalReference: 'FAM-REF-123',
      });

      expect(mockPreapprovalPlan.create).toHaveBeenCalledWith({
        body: expect.objectContaining({
          auto_recurring: expect.objectContaining({
            frequency: 12,
            transaction_amount: 99.99,
          }),
        }),
      });
    });

    it('should create family subscription monthly in UYU with localized amount (390 UYU)', async () => {
      const mockResult = {
        id: 'fam-plan-uyu-m',
        init_point: 'https://checkout.mercadopago.com/uyu-m',
        status: 'pending',
        reason: 'Suscripción ByeBut Premium Familiar (Uruguay)',
        external_reference: 'FAM-UYU-M',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      const result = await createFamilySubscription({
        payerEmail: 'familia.uruguay@example.com',
        billingCycle: 'monthly',
        currency: 'UYU',
        externalReference: 'FAM-UYU-M',
      });

      expect(result).toMatchObject({
        id: 'fam-plan-uyu-m',
        status: 'pending',
      });
      expect(mockPreapprovalPlan.create).toHaveBeenCalledWith({
        body: expect.objectContaining({
          reason: 'Suscripción ByeBut Premium Familiar (Uruguay)',
          auto_recurring: expect.objectContaining({
            frequency: 1,
            transaction_amount: 390,
            currency_id: 'UYU',
          }),
        }),
      });
    });

    it('should create family subscription annual in UYU with localized amount (3900 UYU)', async () => {
      const mockResult = {
        id: 'fam-plan-uyu-a',
        init_point: 'https://checkout.mercadopago.com/uyu-a',
        status: 'pending',
        reason: 'Suscripción ByeBut Premium Familiar (Uruguay)',
        external_reference: 'FAM-UYU-A',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      await createFamilySubscription({
        payerEmail: 'familia.uruguay@example.com',
        billingCycle: 'annual',
        currency: 'UYU',
        externalReference: 'FAM-UYU-A',
      });

      expect(mockPreapprovalPlan.create).toHaveBeenCalledWith({
        body: expect.objectContaining({
          reason: 'Suscripción ByeBut Premium Familiar (Uruguay)',
          auto_recurring: expect.objectContaining({
            frequency: 12,
            transaction_amount: 3900,
            currency_id: 'UYU',
          }),
        }),
      });
    });

    it('should default to UYU when currency is not provided', async () => {
      const mockResult = {
        id: 'fam-plan-default-uyu',
        init_point: 'https://checkout.mercadopago.com/default-uyu',
        status: 'pending',
        reason: 'Suscripción ByeBut Premium Familiar (Uruguay)',
        external_reference: 'FAM-DEF-UYU',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      await createFamilySubscription({
        payerEmail: 'familia.uruguay@example.com',
        billingCycle: 'monthly',
        externalReference: 'FAM-DEF-UYU',
      });

      expect(mockPreapprovalPlan.create).toHaveBeenCalledWith({
        body: expect.objectContaining({
          auto_recurring: expect.objectContaining({
            transaction_amount: 390,
            currency_id: 'UYU',
          }),
        }),
      });
    });

    it('should throw error when MERCADOPAGO_ACCESS_TOKEN is not configured', async () => {
      process.env.MERCADOPAGO_ACCESS_TOKEN = '';
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: '',
        FORCE_SIMULATION: false,
      });

      await expect(
        createFamilySubscription({
          payerEmail: 'parent@example.com',
          billingCycle: 'monthly',
          currency: 'USD',
          externalReference: 'FAM-REF-123',
        })
      ).rejects.toThrow('MERCADOPAGO_ACCESS_TOKEN not configured');
    });

    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await createFamilySubscription({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'FAM-REF-123',
      });

      expect(result.status).toBe('pending');
      expect(result.id).toMatch(/^sim-fam-/);
      expect(mockPreapprovalPlan.create).not.toHaveBeenCalled();
    });
  });

  describe('createFamilySubscriptionWithCardToken', () => {
    it('should create family subscription with card token', async () => {
      const mockResult = {
        id: 'fam-plan-123',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'authorized',
        reason: 'Suscripción ByeBut Premium Familiar',
        external_reference: 'FAM-REF-123',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      const result = await createFamilySubscriptionWithCardToken({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'FAM-REF-123',
        cardTokenId: 'abc123def456abc123def456abc123de',
      });

      expect(result.status).toBe('authorized');
      expect(mockPreapprovalPlan.create).toHaveBeenCalledWith({
        body: expect.objectContaining({
          card_token_id: 'abc123def456abc123def456abc123de',
          status: 'authorized',
        }),
      });
    });

    it('should throw error when cardTokenId is missing', async () => {
      await expect(
        createFamilySubscriptionWithCardToken({
          payerEmail: 'parent@example.com',
          billingCycle: 'monthly',
          currency: 'USD',
          externalReference: 'FAM-REF-123',
          cardTokenId: '',
        })
      ).rejects.toThrow('cardTokenId is required');
    });

    it('should throw error when cardTokenId is not provided', async () => {
      await expect(
        createFamilySubscriptionWithCardToken({
          payerEmail: 'parent@example.com',
          billingCycle: 'monthly',
          currency: 'USD',
          externalReference: 'FAM-REF-123',
          cardTokenId: undefined as any,
        })
      ).rejects.toThrow('cardTokenId is required');
    });

    it('should log card token usage to audit table', async () => {
      const mockResult = {
        id: 'fam-plan-123',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'authorized',
        reason: 'Suscripción ByeBut Premium Familiar',
        external_reference: 'FAM-REF-123',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      await createFamilySubscriptionWithCardToken({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'FAM-REF-123',
        cardTokenId: 'abc123def456abc123def456abc123de',
      });

      // Verify that supabaseAdmin.from was called with card_token_log
      const { supabaseAdmin } = await import('../supabaseClient.js');
      expect(supabaseAdmin.from).toHaveBeenCalledWith('card_token_log');
    });

    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await createFamilySubscriptionWithCardToken({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'FAM-REF-123',
        cardTokenId: 'abc123def456abc123def456abc123de',
      });

      expect(result.status).toBe('authorized');
      expect(result.id).toMatch(/^sim-fam-/);
      expect(mockPreapprovalPlan.create).not.toHaveBeenCalled();
    });
  });

  describe('createSubscriptionWithCardToken', () => {
    it('should create enterprise subscription with card token', async () => {
      const mockResult = {
        id: 'ent-plan-123',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'authorized',
        reason: 'ByeBut Subscription',
        external_reference: 'ENT-REF-123',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      const result = await createSubscriptionWithCardToken({
        preapprovalPlanId: 'plan-123',
        cardTokenId: 'abc123def456abc123def456abc123de',
        payerEmail: 'admin@company.com',
        externalReference: 'ENT-REF-123',
        reason: 'Enterprise Subscription',
      });

      expect(result.status).toBe('authorized');
      expect(mockPreapprovalPlan.create).toHaveBeenCalledWith({
        body: expect.objectContaining({
          card_token_id: 'abc123def456abc123def456abc123de',
          status: 'authorized',
          reason: 'Enterprise Subscription',
        }),
      });
    });

    it('should throw error when cardTokenId is missing', async () => {
      await expect(
        createSubscriptionWithCardToken({
          preapprovalPlanId: 'plan-123',
          cardTokenId: '',
          payerEmail: 'admin@company.com',
          externalReference: 'ENT-REF-123',
        })
      ).rejects.toThrow('cardTokenId is required');
    });

    it('should log card token usage for enterprise subscription', async () => {
      const mockResult = {
        id: 'ent-plan-123',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'authorized',
        reason: 'ByeBut Subscription',
        external_reference: 'ENT-REF-123',
        api_response: [],
      } as any;

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockResult);

      await createSubscriptionWithCardToken({
        preapprovalPlanId: 'plan-123',
        cardTokenId: 'abc123def456abc123def456abc123de',
        payerEmail: 'admin@company.com',
        externalReference: 'ENT-REF-123',
      });

      const { supabaseAdmin } = await import('../supabaseClient.js');
      expect(supabaseAdmin.from).toHaveBeenCalledWith('card_token_log');
    });

    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await createSubscriptionWithCardToken({
        preapprovalPlanId: 'plan-123',
        cardTokenId: 'abc123def456abc123def456abc123de',
        payerEmail: 'admin@company.com',
        externalReference: 'ENT-REF-123',
      });

      expect(result.status).toBe('authorized');
      expect(mockPreapprovalPlan.create).not.toHaveBeenCalled();
    });
  });

  describe('validateCardToken', () => {
    it('should validate correct card token format', async () => {
      const result = await validateCardToken('abc123def456abc123def456abc123de');

      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject card token with wrong length', async () => {
      const result = await validateCardToken('abc123');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid card token format');
    });

    it('should reject card token with non-hex characters', async () => {
      const result = await validateCardToken('xyz123def456abc123def456abc123de');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Card token must be 32 hexadecimal characters');
    });

    it('should reject empty card token', async () => {
      const result = await validateCardToken('');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid card token format');
    });

    it('should return valid in simulation mode', async () => {
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await validateCardToken('invalid-token');

      expect(result.valid).toBe(true);
    });

    it('should handle validation errors gracefully', async () => {
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: false,
      });

      // Test with a token that should fail validation
      const result = await validateCardToken('tooshort');

      expect(result.valid).toBe(false);
    });
  });
});

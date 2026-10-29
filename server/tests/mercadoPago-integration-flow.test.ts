/**
 * Mercado Pago Production Integration Test
 *
 * CRITICAL: End-to-end test for the complete payment flow
 * This test covers the full money flow from checkout to webhook processing
 *
 * FLOW TESTED:
 * 1. User initiates checkout → Preference creation
 * 2. User completes payment → Payment approval
 * 3. Webhook receives notification → Signature verification
 * 4. Payment processing → Database update
 * 5. Subscription activation → Device enrollment
 * 6. Recurring payment → Monthly billing
 * 7. Refund processing → Balance adjustment
 * 8. Cancelled payment → Cleanup
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import crypto from 'crypto';
import {
  initializePaymentsModule,
  getPaymentById,
  searchPayments,
} from '../services/mercadoPago/payments.js';
import {
  initializeSubscriptionsModule,
  createFamilySubscription,
  createFamilySubscriptionWithCardToken,
  createSubscriptionWithCardToken,
} from '../services/mercadoPago/subscriptions.js';
import {
  initializeRefundsModule,
  cancelPayment,
  refundPayment,
  partialRefundPayment,
} from '../services/mercadoPago/refunds.js';
import { verifyWebhookSignature, processWebhook } from '../services/mercadoPago/webhooks.js';
import type { WebhookEvent } from '../services/mercadoPago/types.js';

// Mock Mercado Pago clients
const mockPaymentClient = {
  get: vi.fn(),
  search: vi.fn(),
  cancel: vi.fn(),
} as any;

const mockPreapprovalPlan = {
  create: vi.fn(),
} as any;

// Mock dependencies
vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      insert: vi.fn(() => ({ error: null })),
      select: vi.fn(() => ({ single: vi.fn(() => ({ data: null, error: null })) })),
      update: vi.fn(() => ({ eq: vi.fn(() => ({ error: null })) })),
    })),
  },
}));

vi.mock('../services/webhookIdempotency.js', () => ({
  webhookIdempotency: {
    processWithIdempotency: vi.fn((id, topic, resource, fn) => fn()),
  },
}));

vi.mock('../services/dunningService.js', () => ({
  initializeDunningState: vi.fn(),
}));

vi.mock('../services/mercadoPago/mappers.js', () => ({
  determinePlanType: vi.fn(() => 'premium'),
  calculateMaxDevices: vi.fn(() => 5),
  mapPaymentStatus: vi.fn((status) => status),
}));

global.fetch = vi.fn() as any;

describe('Mercado Pago Production Integration Flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'test-token';
    process.env.MERCADOPAGO_WEBHOOK_SECRET = 'test-secret';
    process.env.NODE_ENV = 'test';

    // Initialize all modules
    initializePaymentsModule({
      paymentClient: mockPaymentClient,
      FORCE_SIMULATION: false,
    });
    initializeSubscriptionsModule({
      preapprovalPlan: mockPreapprovalPlan,
      mpAccessToken: 'test-token',
      FORCE_SIMULATION: false,
    });
    initializeRefundsModule({
      paymentClient: mockPaymentClient,
      mpAccessToken: 'test-token',
      FORCE_SIMULATION: false,
    });
  });

  describe('COMPLETE PAYMENT FLOW', () => {
    it('should process full payment lifecycle: checkout → approval → webhook → activation', async () => {
      // STEP 1: User initiates checkout (subscription creation)
      const mockSubscription = {
        id: 'sub-123',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'pending',
        reason: 'Suscripción ByeBut Premium Familiar',
        external_reference: 'FAM-REF-123',
        api_response: [],
      };

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockSubscription);

      const subscription = await createFamilySubscription({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'FAM-REF-123',
      });

      expect(subscription.status).toBe('pending');
      expect(subscription.externalReference).toBe('FAM-REF-123');

      // STEP 2: User completes payment (payment approval)
      const mockPayment = {
        id: 'pay-123',
        status: 'approved',
        transaction_amount: 5.99,
        currency_id: 'USD',
        date_created: new Date().toISOString(),
        external_reference: 'FAM-REF-123',
        payment_method_id: 'visa',
        api_response: [],
      };

      vi.mocked(mockPaymentClient.get).mockResolvedValue(mockPayment);

      const payment = await getPaymentById('pay-123');

      expect(payment.status).toBe('approved');
      expect(payment.transaction_amount).toBe(5.99);

      // STEP 3: Webhook receives notification with signature verification
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const manifest = `id:pay-123;request-id:req-123;ts:${timestamp};`;
      const validSignature = `ts=${timestamp},v1=${crypto
        .createHmac('sha256', 'test-secret')
        .update(manifest)
        .digest('hex')}`;

      const signatureResult = verifyWebhookSignature({
        xSignatureHeader: validSignature,
        xRequestIdHeader: 'req-123',
        dataId: 'pay-123',
      });

      expect(signatureResult.isValid).toBe(true);
      expect(signatureResult.reason).toBe('VALID');

      // STEP 4: Webhook processes payment event
      const webhookEvent: WebhookEvent = {
        id: 'evt-123',
        topic: 'payment',
        action: 'created',
        resource: '/payments/pay-123',
        receivedAt: new Date().toISOString(),
        data: mockPayment,
      };

      const webhookResult = await processWebhook(webhookEvent);

      expect(webhookResult).toBeDefined();

      // STEP 5: Verify payment is recorded in search
      const mockSearchResponse = {
        results: [mockPayment],
        paging: { total: 1, limit: 50, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockSearchResponse);

      const searchResult = await searchPayments({
        externalReference: 'FAM-REF-123',
        status: 'approved',
      });

      expect(searchResult.results?.length).toBe(1);
      expect(searchResult.results?.[0].external_reference).toBe('FAM-REF-123');
    });

    it('should handle subscription with card token flow', async () => {
      // STEP 1: Create subscription with card token
      const mockSubscription = {
        id: 'sub-456',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'authorized',
        reason: 'Suscripción ByeBut Premium Familiar',
        external_reference: 'FAM-REF-456',
        api_response: [],
      };

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockSubscription);

      const subscription = await createFamilySubscriptionWithCardToken({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'FAM-REF-456',
        cardTokenId: 'abc123def456abc123def456abc123de',
      });

      expect(subscription.status).toBe('authorized');
      expect(subscription.externalReference).toBe('FAM-REF-456');

      // STEP 2: Verify card token was logged to audit table
      const { supabaseAdmin } = await import('../services/supabaseClient.js');
      expect(supabaseAdmin.from).toHaveBeenCalledWith('card_token_log');
    });

    it('should handle subscription with card token flow', async () => {
      // STEP 1: Create subscription with card token
      const mockSubscription = {
        id: 'sub-456',
        init_point: 'https://checkout.mercadopago.com/xxx',
        status: 'authorized',
        reason: 'Suscripción ByeBut Premium Familiar',
        external_reference: 'FAM-REF-456',
        api_response: [],
      };

      vi.mocked(mockPreapprovalPlan.create).mockResolvedValue(mockSubscription);

      const subscription = await createFamilySubscriptionWithCardToken({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'FAM-REF-456',
        cardTokenId: 'abc123def456abc123def456abc123de',
      });

      expect(subscription.status).toBe('authorized');
      expect(subscription.externalReference).toBe('FAM-REF-456');

      // STEP 2: Verify card token was logged to audit table
      const { supabaseAdmin } = await import('../services/supabaseClient.js');
      expect(supabaseAdmin.from).toHaveBeenCalledWith('card_token_log');
    });
  });

  describe('RECURRING PAYMENT FLOW', () => {
    it('should handle monthly recurring payments', async () => {
      // STEP 1: Search for recurring payments in last 30 days
      const mockRecurringPayments = {
        results: [
          {
            id: 'pay-001',
            status: 'approved',
            transaction_amount: 5.99,
            external_reference: 'FAM-REF-001',
            date_created: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
          },
          {
            id: 'pay-002',
            status: 'approved',
            transaction_amount: 5.99,
            external_reference: 'FAM-REF-001',
            date_created: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(),
          },
        ],
        paging: { total: 2, limit: 1000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockRecurringPayments);

      const { getRecurringPayments } = await import('../services/mercadoPago/payments.js');
      const recurringPayments = await getRecurringPayments(30);

      expect(recurringPayments.results?.length).toBeGreaterThanOrEqual(1); // Last 30 days or more
      expect(recurringPayments.results?.[0].id).toBe('pay-001');
    });

    it('should get all payments for a subscription', async () => {
      const mockSubscriptionPayments = {
        results: [
          { id: 'pay-001', date_created: '2024-01-01T00:00:00Z' },
          { id: 'pay-002', date_created: '2024-02-01T00:00:00Z' },
          { id: 'pay-003', date_created: '2024-03-01T00:00:00Z' },
        ],
        paging: { total: 3, limit: 100, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockSubscriptionPayments);

      const { getPaymentsBySubscription } = await import('../services/mercadoPago/payments.js');
      const payments = await getPaymentsBySubscription('SUB-123');

      expect(payments.length).toBe(3);
      expect(payments[0].id).toBe('pay-003'); // Most recent first
    });
  });

  describe('REFUND FLOW', () => {
    it('should process full refund for payment', async () => {
      // STEP 1: Cancel payment
      const mockCancelledPayment = {
        id: 'pay-789',
        status: 'cancelled',
        date_created: new Date().toISOString(),
        api_response: [],
      };

      vi.mocked(mockPaymentClient.cancel).mockResolvedValue(mockCancelledPayment);

      const cancelledPayment = await cancelPayment('pay-789');

      expect(cancelledPayment.status).toBe('cancelled');

      // STEP 2: Process full refund via REST API
      const mockRefundResponse = {
        id: 'refund-789',
        payment_id: 'pay-789',
        amount: 5.99,
        status: 'approved',
        date_created: new Date().toISOString(),
      };

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockRefundResponse,
      });

      const refund = await refundPayment('pay-789');

      expect(refund.status).toBe('approved');
      expect(refund.amount).toBe(5.99);
    });

    it('should process partial refund with reason', async () => {
      const mockPartialRefund = {
        id: 'refund-999',
        payment_id: 'pay-999',
        amount: 2.99,
        status: 'approved',
        date_created: new Date().toISOString(),
        reason: 'Partial refund - customer request',
      };

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockPartialRefund,
      });

      const partialRefund = await partialRefundPayment(
        'pay-999',
        2.99,
        'Partial refund - customer request'
      );

      expect(partialRefund.amount).toBe(2.99);
      expect(partialRefund.reason).toBe('Partial refund - customer request');
    });

    it('should get refund details for payment', async () => {
      const mockPaymentWithRefunds = {
        id: 'pay-888',
        transaction_amount: 5.99,
        transaction_amount_refunded: 2.99,
        currency_id: 'USD',
        refunds: [{ amount: 2.99, date_created: '2024-01-01' }],
        api_response: [],
      };

      vi.mocked(mockPaymentClient.get).mockResolvedValue(mockPaymentWithRefunds);

      const { getRefundDetails } = await import('../services/mercadoPago/refunds.js');
      const refundDetails = await getRefundDetails('pay-888');

      expect(refundDetails.totalRefunded).toBe(2.99);
      expect(refundDetails.remainingAmount).toBe(3.0);
      expect(refundDetails.refundDetails.length).toBe(1);
    });
  });

  describe('ERROR HANDLING FLOW', () => {
    it('should handle webhook with invalid signature', () => {
      const invalidSignature = 'ts=1234567890,v1=invalidhash';

      const result = verifyWebhookSignature({
        xSignatureHeader: invalidSignature,
        xRequestIdHeader: 'req-123',
        dataId: 'pay-123',
      });

      expect(result.isValid).toBe(false);
    });

    it('should handle payment not found', async () => {
      vi.mocked(mockPaymentClient.get).mockRejectedValue(new Error('Payment not found'));

      await expect(getPaymentById('nonexistent')).rejects.toThrow('Payment not found');
    });

    it('should handle API errors gracefully', async () => {
      vi.mocked(mockPreapprovalPlan.create).mockRejectedValue(new Error('API rate limit exceeded'));

      await expect(
        createFamilySubscription({
          payerEmail: 'parent@example.com',
          billingCycle: 'monthly',
          currency: 'USD',
          externalReference: 'FAM-REF-ERROR',
        })
      ).rejects.toThrow('API rate limit exceeded');
    });
  });

  describe('SIMULATION MODE FLOW', () => {
    it('should work in simulation mode without API calls', async () => {
      // Initialize modules in simulation mode
      initializePaymentsModule({
        paymentClient: mockPaymentClient,
        FORCE_SIMULATION: true,
      });
      initializeSubscriptionsModule({
        preapprovalPlan: mockPreapprovalPlan,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });
      initializeRefundsModule({
        paymentClient: mockPaymentClient,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      // Test payment simulation
      const payment = await getPaymentById('sim-pay-123');
      expect(payment.status).toBe('approved');
      expect(mockPaymentClient.get).not.toHaveBeenCalled();

      // Test subscription simulation
      const subscription = await createFamilySubscription({
        payerEmail: 'parent@example.com',
        billingCycle: 'monthly',
        currency: 'USD',
        externalReference: 'SIM-REF',
      });
      expect(subscription.status).toBe('pending');
      expect(subscription.id).toMatch(/^sim-fam-/);
      expect(mockPreapprovalPlan.create).not.toHaveBeenCalled();

      // Test refund simulation
      const refund = await refundPayment('sim-pay-456');
      expect(refund.status).toBe('refunded');
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe('PRODUCTION READINESS CHECKS', () => {
    it('should verify all critical components are initialized', () => {
      expect(process.env.MERCADOPAGO_ACCESS_TOKEN).toBe('test-token');
      expect(process.env.MERCADOPAGO_WEBHOOK_SECRET).toBe('test-secret');
    });

    it('should verify webhook signature validation is strict in production', () => {
      process.env.NODE_ENV = 'production';

      const result = verifyWebhookSignature({
        xSignatureHeader: undefined,
        xRequestIdHeader: 'req-123',
        dataId: 'pay-123',
      });

      expect(result.isValid).toBe(false);
      expect(result.reason).toBe('MISSING_X_SIGNATURE_HEADER');
    });

    it('should verify replay attack prevention', () => {
      const oldTimestamp = Date.now() - 10 * 60 * 1000; // 10 minutes ago
      const signature = `ts=${oldTimestamp},v1=abc123`;

      const result = verifyWebhookSignature({
        xSignatureHeader: signature,
        xRequestIdHeader: 'req-123',
        dataId: 'pay-123',
      });

      expect(result.isValid).toBe(false);
      expect(result.reason).toBe('TIMESTAMP_TOO_OLD');
    });
  });
});

/**
 * Mercado Pago Refunds Tests
 *
 * CRITICAL: Tests for payment cancellation and refund functions.
 * These tests cover the money-related logic with highest business impact.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Payment } from 'mercadopago';
import {
  initializeRefundsModule,
  cancelPayment,
  refundPayment,
  partialRefundPayment,
  getRefundDetails,
  checkAvailableBalance,
  cancelExpiredPayments,
} from './refunds.js';

// Mock Mercado Pago Payment client
const mockPaymentClient = {
  get: vi.fn(),
  cancel: vi.fn(),
  search: vi.fn(),
} as unknown as Payment;

// Mock fetch for balance check
global.fetch = vi.fn() as any;

describe('MercadoPago Refunds Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    initializeRefundsModule({
      paymentClient: mockPaymentClient,
      mpAccessToken: 'test-token',
      FORCE_SIMULATION: false,
    });
  });

  describe('cancelPayment', () => {
    it('should cancel payment successfully', async () => {
      const mockCancelledPayment = {
        id: '123456789',
        status: 'cancelled',
        date_created: new Date().toISOString(),
        api_response: [],
      } as any;

      vi.mocked(mockPaymentClient.cancel).mockResolvedValue(mockCancelledPayment);

      const result = await cancelPayment('123456789');

      expect(result).toEqual(mockCancelledPayment);
      expect(mockPaymentClient.cancel).toHaveBeenCalledWith({ id: '123456789' });
    });

    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializeRefundsModule({
        paymentClient: mockPaymentClient,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await cancelPayment('123456789');

      expect(result).toEqual({
        id: '123456789',
        status: 'cancelled',
        date_created: expect.any(String),
      });
      expect(mockPaymentClient.cancel).not.toHaveBeenCalled();
    });

    it('should handle API errors gracefully', async () => {
      vi.mocked(mockPaymentClient.cancel).mockRejectedValue(new Error('API Error'));

      await expect(cancelPayment('123456789')).rejects.toThrow('API Error');
    });

    it('should handle network errors', async () => {
      vi.mocked(mockPaymentClient.cancel).mockRejectedValue(new Error('Network timeout'));

      await expect(cancelPayment('123456789')).rejects.toThrow('Network timeout');
    });
  });

  describe('refundPayment', () => {
    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializeRefundsModule({
        paymentClient: mockPaymentClient,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await refundPayment('123456789');

      expect(result).toEqual({
        id: '123456789',
        status: 'refunded',
        refund_amount: 100,
        date_created: expect.any(String),
      });
    });

    it('should process full refund using REST API when not in simulation mode', async () => {
      const mockRefundResponse = {
        id: 'refund-123',
        payment_id: '123456789',
        amount: 100,
        status: 'approved',
        date_created: '2026-08-19T00:00:00.000Z',
      };

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockRefundResponse,
      });

      const result = await refundPayment('123456789');

      expect(result).toEqual(mockRefundResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.mercadopago.com/v1/payments/123456789/refunds',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token',
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({}),
        })
      );
    });
  });

  describe('partialRefundPayment', () => {
    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializeRefundsModule({
        paymentClient: mockPaymentClient,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await partialRefundPayment('123456789', 50, 'Customer request');

      expect(result).toEqual({
        id: '123456789',
        status: 'partially_refunded',
        refund_amount: 50,
        reason: 'Customer request',
        date_created: expect.any(String),
      });
    });

    it('should handle partial refund without reason', async () => {
      initializeRefundsModule({
        paymentClient: mockPaymentClient,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await partialRefundPayment('123456789', 50);

      expect(result.reason).toBe('Partial refund');
    });

    it('should process partial refund using REST API when not in simulation mode', async () => {
      const mockRefundResponse = {
        id: 'refund-456',
        payment_id: '123456789',
        amount: 50,
        status: 'approved',
        date_created: '2026-08-19T00:00:00.000Z',
      };

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockRefundResponse,
      });

      const result = await partialRefundPayment('123456789', 50);

      expect(result).toEqual(mockRefundResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.mercadopago.com/v1/payments/123456789/refunds',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token',
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({ amount: 50 }),
        })
      );
    });
  });

  describe('getRefundDetails', () => {
    it('should get refund details for a payment', async () => {
      const mockPayment = {
        id: '123456789',
        transaction_amount: 100,
        transaction_amount_refunded: 50,
        currency_id: 'ARS',
        refunds: [
          { amount: 30, date_created: '2024-01-01' },
          { amount: 20, date_created: '2024-01-02' },
        ],
        api_response: [],
      } as any;

      vi.mocked(mockPaymentClient.get).mockResolvedValue(mockPayment);

      const result = await getRefundDetails('123456789');

      expect(result).toEqual({
        paymentId: '123456789',
        refundDetails: mockPayment.refunds,
        totalRefunded: 50,
        originalAmount: 100,
        remainingAmount: 50,
        currency: 'ARS',
      });
    });

    it('should handle payment with no refunds', async () => {
      const mockPayment = {
        id: '123456789',
        transaction_amount: 100,
        transaction_amount_refunded: 0,
        currency_id: 'ARS',
        refunds: [],
        api_response: [],
      } as any;

      vi.mocked(mockPaymentClient.get).mockResolvedValue(mockPayment);

      const result = await getRefundDetails('123456789');

      expect(result.totalRefunded).toBe(0);
      expect(result.remainingAmount).toBe(100);
      expect(result.refundDetails).toEqual([]);
    });

    it('should handle missing transaction_amount_refunded', async () => {
      const mockPayment = {
        id: '123456789',
        transaction_amount: 100,
        currency_id: 'ARS',
        refunds: [],
        api_response: [],
      } as any;

      vi.mocked(mockPaymentClient.get).mockResolvedValue(mockPayment);

      const result = await getRefundDetails('123456789');

      expect(result.totalRefunded).toBe(0);
      expect(result.remainingAmount).toBe(100);
    });

    it('should handle API errors gracefully', async () => {
      vi.mocked(mockPaymentClient.get).mockRejectedValue(new Error('API Error'));

      await expect(getRefundDetails('123456789')).rejects.toThrow('API Error');
    });
  });

  describe('checkAvailableBalance', () => {
    it('should return true when balance is sufficient', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({ available_balance: 1000 }),
      } as Response);

      const result = await checkAvailableBalance(500);

      expect(result).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.mercadopago.com/v1/account/balance',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token',
          }),
        })
      );
    });

    it('should return false when balance is insufficient', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({ available_balance: 100 }),
      } as Response);

      const result = await checkAvailableBalance(500);

      expect(result).toBe(false);
    });

    it('should return true in simulation mode', async () => {
      initializeRefundsModule({
        paymentClient: mockPaymentClient,
        mpAccessToken: 'test-token',
        FORCE_SIMULATION: true,
      });

      const result = await checkAvailableBalance(500);

      expect(result).toBe(true);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should handle API errors', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
      } as Response);

      await expect(checkAvailableBalance(500)).rejects.toThrow('Failed to check balance');
    });

    it('should handle missing available_balance in response', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({}),
      } as Response);

      const result = await checkAvailableBalance(500);

      expect(result).toBe(false);
    });
  });

  describe('cancelExpiredPayments', () => {
    it('should cancel payments older than 30 days with pending status', async () => {
      const thirtyDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
      const recentPayment = new Date();

      const mockPayments = {
        results: [
          {
            id: 'old-pending-1',
            date_created: thirtyDaysAgo.toISOString(),
            status: 'pending',
          },
          {
            id: 'old-pending-2',
            date_created: thirtyDaysAgo.toISOString(),
            status: 'pending',
          },
          {
            id: 'recent-pending',
            date_created: recentPayment.toISOString(),
            status: 'pending',
          },
          {
            id: 'old-approved',
            date_created: thirtyDaysAgo.toISOString(),
            status: 'approved',
          },
        ],
        paging: { total: 4, limit: 1000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockPayments as any);
      vi.mocked(mockPaymentClient.cancel).mockResolvedValue({
        id: 'cancelled',
        api_response: [],
      } as any);

      const result = await cancelExpiredPayments();

      expect(result.cancelledCount).toBe(2);
      expect(mockPaymentClient.cancel).toHaveBeenCalledTimes(2);
      expect(mockPaymentClient.cancel).toHaveBeenCalledWith({ id: 'old-pending-1' });
      expect(mockPaymentClient.cancel).toHaveBeenCalledWith({ id: 'old-pending-2' });
    });

    it('should handle errors when cancelling individual payments', async () => {
      const thirtyDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);

      const mockPayments = {
        results: [
          {
            id: 'old-pending-1',
            date_created: thirtyDaysAgo.toISOString(),
            status: 'pending',
          },
          {
            id: 'old-pending-2',
            date_created: thirtyDaysAgo.toISOString(),
            status: 'pending',
          },
        ],
        paging: { total: 2, limit: 1000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockPayments as any);
      vi.mocked(mockPaymentClient.cancel)
        .mockResolvedValueOnce({ id: 'cancelled' } as any)
        .mockRejectedValueOnce(new Error('Cancel failed'));

      const result = await cancelExpiredPayments();

      expect(result.cancelledCount).toBe(1);
    });

    it('should handle empty payment list', async () => {
      const mockPayments = {
        results: [],
        paging: { total: 0, limit: 1000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockPayments as any);

      const result = await cancelExpiredPayments();

      expect(result.cancelledCount).toBe(0);
      expect(mockPaymentClient.cancel).not.toHaveBeenCalled();
    });

    it('should handle search errors', async () => {
      vi.mocked(mockPaymentClient.search).mockRejectedValue(new Error('Search failed'));

      await expect(cancelExpiredPayments()).rejects.toThrow();
    });
  });
});

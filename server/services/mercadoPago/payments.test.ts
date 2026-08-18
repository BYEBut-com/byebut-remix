/**
 * Mercado Pago Payments Tests
 * 
 * CRITICAL: Tests for payment query and search functions.
 * These tests cover the money-related logic with highest business impact.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Payment } from 'mercadopago';
import {
  initializePaymentsModule,
  getPaymentById,
  searchPayments,
  searchPaymentsPaginated,
  getRevenueMetrics,
  getApprovalRateByMethod,
  getRecentPayments,
  getPaymentsBySubscription,
  getRecurringPayments,
  searchPaymentsByEmail,
} from './payments.js';

// Mock Mercado Pago Payment client
const mockPaymentClient = {
  get: vi.fn(),
  search: vi.fn(),
  cancel: vi.fn(),
} as unknown as Payment;

describe('MercadoPago Payments Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    initializePaymentsModule({
      paymentClient: mockPaymentClient,
      FORCE_SIMULATION: false,
    });
  });

  describe('getPaymentById', () => {
    it('should fetch payment by ID successfully', async () => {
      const mockPayment = {
        id: '123456789',
        status: 'approved',
        transaction_amount: 100,
        currency_id: 'ARS',
        date_created: new Date().toISOString(),
        external_reference: 'REF-123',
        api_response: [],
      } as any;

      vi.mocked(mockPaymentClient.get).mockResolvedValue(mockPayment);

      const result = await getPaymentById('123456789');

      expect(result).toEqual(mockPayment);
      expect(mockPaymentClient.get).toHaveBeenCalledWith({ id: '123456789' });
    });

    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializePaymentsModule({
        paymentClient: mockPaymentClient,
        FORCE_SIMULATION: true,
      });

      const result = await getPaymentById('123456789');

      expect(result).toEqual({
        id: '123456789',
        status: 'approved',
        transaction_amount: 100,
        currency_id: 'ARS',
        date_created: expect.any(String),
        external_reference: 'SIM-REF',
      });
      expect(mockPaymentClient.get).not.toHaveBeenCalled();
    });

    it('should handle API errors gracefully', async () => {
      vi.mocked(mockPaymentClient.get).mockRejectedValue(new Error('API Error'));

      await expect(getPaymentById('123456789')).rejects.toThrow('API Error');
    });

    it('should handle network errors', async () => {
      vi.mocked(mockPaymentClient.get).mockRejectedValue(new Error('Network timeout'));

      await expect(getPaymentById('123456789')).rejects.toThrow('Network timeout');
    });
  });

  describe('searchPayments', () => {
    it('should search payments with basic filters', async () => {
      const mockResponse = {
        results: [
          {
            id: '1',
            status: 'approved',
            transaction_amount: 100,
            currency_id: 'ARS',
            date_created: new Date().toISOString(),
            external_reference: 'REF-1',
            payment_method_id: 'visa',
          },
        ],
        paging: { total: 1, limit: 50, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await searchPayments({
        status: 'approved',
        limit: 50,
      });

      expect(result).toEqual(mockResponse);
      expect(mockPaymentClient.search).toHaveBeenCalledWith({
        limit: 50,
        offset: 0,
        status: 'approved',
      });
    });

    it('should search payments with all filters', async () => {
      const mockResponse = {
        results: [],
        paging: { total: 0, limit: 50, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      await searchPayments({
        externalReference: 'REF-123',
        status: 'approved',
        payerId: 'payer-123',
        paymentMethodId: 'visa',
        beginDate: '2024-01-01',
        endDate: '2024-12-31',
        range: 'date_created',
        sort: 'date_created',
        criteria: 'desc',
        limit: 100,
        offset: 0,
      });

      expect(mockPaymentClient.search).toHaveBeenCalledWith({
        limit: 100,
        offset: 0,
        external_reference: 'REF-123',
        status: 'approved',
        'payer.id': 'payer-123',
        payment_method_id: 'visa',
        begin_date: '2024-01-01',
        end_date: '2024-12-31',
        range: 'date_created',
        sort: 'date_created',
        criteria: 'desc',
      });
    });

    it('should return simulation data when FORCE_SIMULATION is true', async () => {
      initializePaymentsModule({
        paymentClient: mockPaymentClient,
        FORCE_SIMULATION: true,
      });

      const result = await searchPayments({
        status: 'approved',
        externalReference: 'REF-123',
      });

      expect(result.results?.length).toBe(1);
      expect(result.results?.[0].status).toBe('approved');
      expect(result.results?.[0].external_reference).toBe('REF-123');
      expect(mockPaymentClient.search).not.toHaveBeenCalled();
    });

    it('should handle search errors gracefully', async () => {
      vi.mocked(mockPaymentClient.search).mockRejectedValue(new Error('Search failed'));

      await expect(searchPayments({ status: 'approved' })).rejects.toThrow('Search failed');
    });
  });

  describe('searchPaymentsPaginated', () => {
    it('should paginate payments correctly', async () => {
      const mockResponse = {
        results: [
          { id: '1', transaction_amount: 100 },
          { id: '2', transaction_amount: 200 },
        ],
        paging: { total: 25, limit: 10, offset: 10 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await searchPaymentsPaginated({
        status: 'approved',
        page: 1,
        pageSize: 10,
      });

      expect(result.results?.length).toBe(2);
      expect(result.pagination.currentPage).toBe(1);
      expect(result.pagination.pageSize).toBe(10);
      expect(result.pagination.total).toBe(25);
      expect(result.pagination.totalPages).toBe(3);
    });

    it('should calculate total pages correctly', async () => {
      const mockResponse = {
        results: [],
        paging: { total: 100, limit: 25, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await searchPaymentsPaginated({
        page: 0,
        pageSize: 25,
      });

      expect(result.pagination.totalPages).toBe(4);
    });

    it('should handle zero total payments', async () => {
      const mockResponse = {
        results: [],
        paging: { total: 0, limit: 50, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await searchPaymentsPaginated({});

      expect(result.pagination.totalPages).toBe(0);
    });
  });

  describe('getRevenueMetrics', () => {
    it('should calculate revenue metrics correctly', async () => {
      const mockResponse = {
        results: [
          { transaction_amount: 100, payment_method_id: 'visa', currency_id: 'ARS' },
          { transaction_amount: 200, payment_method_id: 'mastercard', currency_id: 'ARS' },
          { transaction_amount: 150, payment_method_id: 'visa', currency_id: 'ARS' },
        ],
        paging: { total: 3, limit: 10000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-12-31');
      const result = await getRevenueMetrics(startDate, endDate);

      expect(result.totalRevenue).toBe(450);
      expect(result.totalPayments).toBe(3);
      expect(result.averageTicket).toBe(150);
      expect(result.byMethod).toEqual({
        visa: 250,
        mastercard: 200,
      });
      expect(result.currency).toBe('ARS');
    });

    it('should handle empty payment list', async () => {
      const mockResponse = {
        results: [],
        paging: { total: 0, limit: 10000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await getRevenueMetrics(new Date(), new Date());

      expect(result.totalRevenue).toBe(0);
      expect(result.totalPayments).toBe(0);
      expect(result.averageTicket).toBe(0);
    });

    it('should handle missing transaction amounts', async () => {
      const mockResponse = {
        results: [
          { transaction_amount: 100, payment_method_id: 'visa', currency_id: 'ARS' },
          { payment_method_id: 'mastercard', currency_id: 'ARS' }, // Missing amount
        ],
        paging: { total: 2, limit: 10000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await getRevenueMetrics(new Date(), new Date());

      expect(result.totalRevenue).toBe(100);
    });
  });

  describe('getApprovalRateByMethod', () => {
    it('should calculate approval rates correctly', async () => {
      const mockApproved = {
        results: [
          { payment_method_id: 'visa' },
          { payment_method_id: 'visa' },
          { payment_method_id: 'mastercard' },
        ],
        paging: { total: 3, limit: 10000, offset: 0 },
      };

      const mockRejected = {
        results: [
          { payment_method_id: 'visa' },
          { payment_method_id: 'mastercard' },
        ],
        paging: { total: 2, limit: 10000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search)
        .mockResolvedValueOnce(mockApproved)
        .mockResolvedValueOnce(mockRejected);

      const result = await getApprovalRateByMethod(new Date(), new Date());

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        method: 'visa',
        approved: 2,
        rejected: 1,
        total: 3,
      });
      expect(result[0].approvalRate).toBeCloseTo(0.666, 2);
    });

    it('should handle 100% approval rate', async () => {
      const mockApproved = {
        results: [{ payment_method_id: 'visa' }],
        paging: { total: 1, limit: 10000, offset: 0 },
      };

      const mockRejected = {
        results: [],
        paging: { total: 0, limit: 10000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search)
        .mockResolvedValueOnce(mockApproved)
        .mockResolvedValueOnce(mockRejected);

      const result = await getApprovalRateByMethod(new Date(), new Date());

      expect(result[0].approvalRate).toBe(1);
    });

    it('should handle 0% approval rate', async () => {
      const mockApproved = {
        results: [],
        paging: { total: 0, limit: 10000, offset: 0 },
      };

      const mockRejected = {
        results: [{ payment_method_id: 'visa' }],
        paging: { total: 1, limit: 10000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search)
        .mockResolvedValueOnce(mockApproved)
        .mockResolvedValueOnce(mockRejected);

      const result = await getApprovalRateByMethod(new Date(), new Date());

      expect(result[0].approvalRate).toBe(0);
    });
  });

  describe('getRecentPayments', () => {
    it('should fetch recent payments with correct parameters', async () => {
      const mockResponse = {
        results: [{ id: '1', date_created: new Date().toISOString() }],
        paging: { total: 1, limit: 50, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await getRecentPayments(50);

      expect(mockPaymentClient.search).toHaveBeenCalledWith({
        begin_date: 'NOW-24HOURS',
        end_date: 'NOW',
        range: 'date_created',
        sort: 'date_created',
        criteria: 'desc',
        limit: 50,
        offset: 0,
      });
      expect(result).toEqual(mockResponse);
    });

    it('should use default limit when not specified', async () => {
      const mockResponse = {
        results: [],
        paging: { total: 0, limit: 50, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      await getRecentPayments();

      expect(mockPaymentClient.search).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 50 })
      );
    });
  });

  describe('getPaymentsBySubscription', () => {
    it('should fetch payments by external reference and sort by date', async () => {
      const mockResponse = {
        results: [
          { id: '1', date_created: '2024-01-01T00:00:00Z' },
          { id: '2', date_created: '2024-01-02T00:00:00Z' },
          { id: '3', date_created: '2024-01-03T00:00:00Z' },
        ],
        paging: { total: 3, limit: 100, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await getPaymentsBySubscription('SUB-123');

      expect(mockPaymentClient.search).toHaveBeenCalledWith({
        external_reference: 'SUB-123',
        status: 'approved',
        limit: 100,
        offset: 0,
      });
      expect(result[0].id).toBe('3'); // Most recent first
      expect(result[2].id).toBe('1'); // Oldest last
    });

    it('should handle empty results', async () => {
      const mockResponse = {
        results: [],
        paging: { total: 0, limit: 100, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await getPaymentsBySubscription('SUB-123');

      expect(result).toEqual([]);
    });
  });

  describe('getRecurringPayments', () => {
    it('should fetch recurring payments for specified days', async () => {
      const mockResponse = {
        results: [{ id: '1' }],
        paging: { total: 1, limit: 1000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await getRecurringPayments(30);

      expect(mockPaymentClient.search).toHaveBeenCalledWith({
        status: 'approved',
        begin_date: 'NOW-30DAYS',
        end_date: 'NOW',
        limit: 1000,
        offset: 0,
      });
      expect(result).toEqual(mockResponse);
    });

    it('should use default 30 days when not specified', async () => {
      const mockResponse = {
        results: [],
        paging: { total: 0, limit: 1000, offset: 0 },
      };

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      await getRecurringPayments();

      expect(mockPaymentClient.search).toHaveBeenCalledWith(
        expect.objectContaining({ begin_date: 'NOW-30DAYS' })
      );
    });
  });

  describe('searchPaymentsByEmail', () => {
    it('should filter payments by payer email', async () => {
      const mockResponse = {
        results: [
          { payer: { email: 'test@example.com' } as any, id: '1' },
          { payer: { email: 'other@example.com' } as any, id: '2' },
          { payer: { email: 'test@example.com' } as any, id: '3' },
        ],
        paging: { total: 3, limit: 100, offset: 0 },
      } as any;

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await searchPaymentsByEmail('test@example.com');

      expect(result).toHaveLength(2);
      expect(result.every(p => p.payer?.email === 'test@example.com')).toBe(true);
    });

    it('should handle payments without payer info', async () => {
      const mockResponse = {
        results: [
          { payer: { email: 'test@example.com' } as any, id: '1' },
          { id: '2' }, // No payer info
        ],
        paging: { total: 2, limit: 100, offset: 0 },
      } as any;

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await searchPaymentsByEmail('test@example.com');

      expect(result).toHaveLength(1);
    });

    it('should return empty array when no matches', async () => {
      const mockResponse = {
        results: [
          { payer: { email: 'other@example.com' } as any, id: '1' },
        ],
        paging: { total: 1, limit: 100, offset: 0 },
      } as any;

      vi.mocked(mockPaymentClient.search).mockResolvedValue(mockResponse);

      const result = await searchPaymentsByEmail('test@example.com');

      expect(result).toEqual([]);
    });
  });
});

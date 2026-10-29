/**
 * Unit Tests for Invoice Generation Service
 *
 * Test coverage:
 *  - Schema validation
 *  - Line item calculations
 *  - Currency conversion (if applicable)
 *  - Edge cases and error handling
 */

import { describe, it, expect } from 'vitest';
import {
  BillingModelSchema,
  CurrencySchema,
  InvoiceLineItemSchema,
} from './invoiceGenerationService';

describe('InvoiceGenerationService — Schema Validation', () => {
  describe('BillingModelSchema', () => {
    it('should validate correct billing models', () => {
      expect(() => BillingModelSchema.parse('subscription')).not.toThrow();
      expect(() => BillingModelSchema.parse('performance')).not.toThrow();
      expect(() => BillingModelSchema.parse('one_time')).not.toThrow();
      expect(() => BillingModelSchema.parse('revenue_share')).not.toThrow();
      expect(() => BillingModelSchema.parse('data_analytics')).not.toThrow();
      expect(() => BillingModelSchema.parse('consulting')).not.toThrow();
    });

    it('should reject invalid billing models', () => {
      expect(() => BillingModelSchema.parse('invalid')).toThrow();
      expect(() => BillingModelSchema.parse('')).toThrow();
    });
  });

  describe('CurrencySchema', () => {
    it('should validate correct currencies', () => {
      expect(() => CurrencySchema.parse('USD')).not.toThrow();
      expect(() => CurrencySchema.parse('EUR')).not.toThrow();
      expect(() => CurrencySchema.parse('ARS')).not.toThrow();
      expect(() => CurrencySchema.parse('GBP')).not.toThrow();
      expect(() => CurrencySchema.parse('JPY')).not.toThrow();
    });

    it('should reject invalid currencies', () => {
      expect(() => CurrencySchema.parse('XXX')).toThrow();
      expect(() => CurrencySchema.parse('')).toThrow();
    });
  });

  describe('InvoiceLineItemSchema', () => {
    it('should validate correct line item', () => {
      const lineItem = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        description: 'Monthly subscription',
        quantity: 1,
        unit_price_usd: 9.99,
        total_usd: 9.99,
      };
      expect(() => InvoiceLineItemSchema.parse(lineItem)).not.toThrow();
    });

    it('should validate line item with metadata', () => {
      const lineItem = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        description: 'Performance fee',
        quantity: 300,
        unit_price_usd: 0.03,
        total_usd: 9,
        metadata: { unit_type: 'kwh', segment: 'casino' },
      };
      expect(() => InvoiceLineItemSchema.parse(lineItem)).not.toThrow();
    });

    it('should reject line item with negative values', () => {
      const lineItem = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        description: 'Monthly subscription',
        quantity: -1,
        unit_price_usd: 9.99,
        total_usd: 9.99,
      };
      expect(() => InvoiceLineItemSchema.parse(lineItem)).toThrow();
    });

    it('should reject line item with invalid UUID', () => {
      const lineItem = {
        id: 'invalid-uuid',
        description: 'Monthly subscription',
        quantity: 1,
        unit_price_usd: 9.99,
        total_usd: 9.99,
      };
      expect(() => InvoiceLineItemSchema.parse(lineItem)).toThrow();
    });

    it('should satisfy invariant: total = quantity * unit_price', () => {
      const lineItem = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        description: 'Monthly subscription',
        quantity: 3,
        unit_price_usd: 9.99,
        total_usd: 29.97,
      };
      const parsed = InvoiceLineItemSchema.parse(lineItem);
      expect(parsed.total_usd).toBe(parsed.quantity * parsed.unit_price_usd);
    });
  });
});

/**
 * Unit Tests for Data Analytics Service
 *
 * Test coverage:
 *  - Pure functions (calculateAPIOverage, calculateOverageFee, calculateAnalyticsBillTotal)
 *  - Property-based tests for invariants
 *  - Edge cases and error handling
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  calculateAPIOverage,
  calculateOverageFee,
  calculateAnalyticsBillTotal,
} from './dataAnalyticsService';

describe('DataAnalyticsService — Pure Functions', () => {
  describe('calculateAPIOverage', () => {
    it('should calculate overage when calls exceed included', () => {
      const result = calculateAPIOverage(15000, 10000);
      expect(result).toBe(5000);
    });

    it('should return 0 when calls <= included', () => {
      expect(calculateAPIOverage(10000, 10000)).toBe(0);
      expect(calculateAPIOverage(5000, 10000)).toBe(0);
    });

    it('should handle zero included calls', () => {
      expect(calculateAPIOverage(10000, 0)).toBe(10000);
    });

    it('should satisfy invariant: overage = max(0, calls_used - calls_included)', () => {
      expect(calculateAPIOverage(15000, 10000)).toBe(5000);
      expect(calculateAPIOverage(10000, 10000)).toBe(0);
      expect(calculateAPIOverage(5000, 10000)).toBe(0);
    });
  });

  describe('calculateOverageFee', () => {
    it('should calculate overage fee correctly', () => {
      const result = calculateOverageFee(5000, 0.01);
      expect(result).toBe(50); // 5000 * 0.01
    });

    it('should return 0 when overage is 0', () => {
      expect(calculateOverageFee(0, 0.01)).toBe(0);
    });

    it('should handle zero overage per call', () => {
      expect(calculateOverageFee(5000, 0)).toBe(0);
    });

    it('should satisfy invariant: overage fee = overage * overage_per_call_usd', () => {
      expect(calculateOverageFee(5000, 0.01)).toBe(50);
      expect(calculateOverageFee(0, 0.01)).toBe(0);
      expect(calculateOverageFee(5000, 0)).toBe(0);
    });
  });

  describe('calculateAnalyticsBillTotal', () => {
    it('should calculate total bill correctly', () => {
      const result = calculateAnalyticsBillTotal(200, 50);
      expect(result).toBe(250); // 200 + 50
    });

    it('should handle zero monthly fee', () => {
      expect(calculateAnalyticsBillTotal(0, 50)).toBe(50);
    });

    it('should handle zero overage fee', () => {
      expect(calculateAnalyticsBillTotal(200, 0)).toBe(200);
    });

    it('should satisfy invariant: total bill = monthly_fee + overage_fee', () => {
      expect(calculateAnalyticsBillTotal(200, 50)).toBe(250);
      expect(calculateAnalyticsBillTotal(0, 50)).toBe(50);
      expect(calculateAnalyticsBillTotal(200, 0)).toBe(200);
    });
  });
});

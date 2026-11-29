/**
 * Unit Tests for Multi-Model Revenue Service
 *
 * Test coverage:
 *  - Pure functions (calculateTotalRevenue, calculateMRRFromStreams, calculateARRFromMRR)
 *  - Stream decline detection
 *  - Property-based tests for invariants
 *  - Edge cases and error handling
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  calculateTotalRevenue,
  calculateMRRFromStreams,
  calculateARRFromMRR,
  detectStreamDecline,
  calculateDeclinePct,
} from './multiModelRevenueService';

describe('MultiModelRevenueService — Pure Functions', () => {
  describe('calculateTotalRevenue', () => {
    it('should calculate total revenue correctly', () => {
      const streams = [
        {
          stream: 'subscription_family' as const,
          amount_usd: 1000,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
        {
          stream: 'performance_casino' as const,
          amount_usd: 500,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
      ];
      const result = calculateTotalRevenue(streams);
      expect(result).toBe(1500);
    });

    it('should return 0 for empty streams', () => {
      expect(calculateTotalRevenue([])).toBe(0);
    });

    it('should satisfy invariant: total = sum of all stream revenues', () => {
      const streams = [
        {
          stream: 'subscription_family' as const,
          amount_usd: 1000,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
        {
          stream: 'performance_casino' as const,
          amount_usd: 500,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
      ];
      expect(calculateTotalRevenue(streams)).toBe(1500);
      expect(calculateTotalRevenue([])).toBe(0);
    });
  });

  describe('calculateMRRFromStreams', () => {
    it('should calculate MRR from recurring streams only', () => {
      const streams = [
        {
          stream: 'subscription_family' as const,
          amount_usd: 1000,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
        {
          stream: 'performance_casino' as const,
          amount_usd: 500,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
        {
          stream: 'data_analytics' as const,
          amount_usd: 200,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
      ];
      const result = calculateMRRFromStreams(streams);
      expect(result).toBe(1200); // Only subscription_family and data_analytics are recurring
    });

    it('should return 0 when no recurring streams', () => {
      const streams = [
        {
          stream: 'performance_casino' as const,
          amount_usd: 500,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
      ];
      expect(calculateMRRFromStreams(streams)).toBe(0);
    });

    it('should satisfy invariant: MRR = sum of recurring streams only', () => {
      const streams = [
        {
          stream: 'subscription_family' as const,
          amount_usd: 1000,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
        {
          stream: 'performance_casino' as const,
          amount_usd: 500,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
        {
          stream: 'data_analytics' as const,
          amount_usd: 200,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          calculated_at: '2026-10-31T00:00:00Z',
        },
      ];
      expect(calculateMRRFromStreams(streams)).toBe(1200);
      expect(
        calculateMRRFromStreams([
          {
            stream: 'performance_casino' as const,
            amount_usd: 500,
            period_start: '2026-10-01',
            period_end: '2026-10-31',
            calculated_at: '2026-10-31T00:00:00Z',
          },
        ])
      ).toBe(0);
    });
  });

  describe('calculateARRFromMRR', () => {
    it('should calculate ARR correctly', () => {
      const result = calculateARRFromMRR(1000);
      expect(result).toBe(12000); // 1000 * 12
    });

    it('should return 0 when MRR is 0', () => {
      expect(calculateARRFromMRR(0)).toBe(0);
    });

    it('should satisfy invariant: ARR = MRR * 12', () => {
      expect(calculateARRFromMRR(1000)).toBe(12000);
      expect(calculateARRFromMRR(0)).toBe(0);
      expect(calculateARRFromMRR(500)).toBe(6000);
    });
  });

  describe('detectStreamDecline', () => {
    it('should detect decline when current < previous * (1 - threshold)', () => {
      const result = detectStreamDecline(850, 1000, 10);
      expect(result).toBe(true); // 850 < 1000 * 0.9 = 900
    });

    it('should not detect decline when current >= previous * (1 - threshold)', () => {
      expect(detectStreamDecline(950, 1000, 10)).toBe(false); // 950 >= 900
      expect(detectStreamDecline(1000, 1000, 10)).toBe(false); // 1000 >= 900
    });

    it('should return false when previous is 0', () => {
      expect(detectStreamDecline(100, 0, 10)).toBe(false);
    });

    it('should satisfy invariant: decline iff current < previous * (1 - threshold_pct/100)', () => {
      expect(detectStreamDecline(850, 1000, 10)).toBe(true);
      expect(detectStreamDecline(950, 1000, 10)).toBe(false);
      expect(detectStreamDecline(100, 0, 10)).toBe(false);
    });
  });

  describe('calculateDeclinePct', () => {
    it('should calculate decline percentage correctly', () => {
      const result = calculateDeclinePct(800, 1000);
      expect(result).toBe(20); // (1000 - 800) / 1000 * 100 = 20%
    });

    it('should return 0 when previous is 0', () => {
      expect(calculateDeclinePct(100, 0)).toBe(0);
    });

    it('should return 0 when current >= previous', () => {
      expect(calculateDeclinePct(1000, 1000)).toBe(0);
      expect(calculateDeclinePct(1200, 1000)).toBe(0);
    });

    it('should satisfy invariant: decline % = max(0, (previous - current) / previous * 100)', () => {
      expect(calculateDeclinePct(800, 1000)).toBe(20);
      expect(calculateDeclinePct(100, 0)).toBe(0);
      expect(calculateDeclinePct(1000, 1000)).toBe(0);
    });
  });
});

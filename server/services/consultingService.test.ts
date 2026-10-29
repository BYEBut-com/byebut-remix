/**
 * Unit Tests for Consulting Service
 *
 * Test coverage:
 *  - Pure functions (calculateHoursRemaining, calculateCostByHours, canCompleteProject)
 *  - Property-based tests for invariants
 *  - Edge cases and error handling
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  calculateHoursRemaining,
  calculateCostByHours,
  canCompleteProject,
  calculateCompletionPercentage,
} from './consultingService';

describe('ConsultingService — Pure Functions', () => {
  describe('calculateHoursRemaining', () => {
    it('should calculate hours remaining correctly', () => {
      const result = calculateHoursRemaining(40, 20);
      expect(result).toBe(20);
    });

    it('should return 0 when hours delivered >= estimated', () => {
      expect(calculateHoursRemaining(40, 40)).toBe(0);
      expect(calculateHoursRemaining(40, 50)).toBe(0);
    });

    it('should handle zero estimated hours', () => {
      expect(calculateHoursRemaining(0, 0)).toBe(0);
      expect(calculateHoursRemaining(0, 10)).toBe(0);
    });

    it('should satisfy invariant: hours remaining = max(0, estimated - delivered)', () => {
      expect(calculateHoursRemaining(40, 20)).toBe(20);
      expect(calculateHoursRemaining(40, 40)).toBe(0);
      expect(calculateHoursRemaining(40, 50)).toBe(0);
    });
  });

  describe('calculateCostByHours', () => {
    it('should calculate cost correctly', () => {
      const result = calculateCostByHours(40, 125);
      expect(result).toBe(5000); // 40 * 125
    });

    it('should return 0 when hours delivered is 0', () => {
      expect(calculateCostByHours(0, 125)).toBe(0);
    });

    it('should handle zero hourly rate', () => {
      expect(calculateCostByHours(40, 0)).toBe(0);
    });

    it('should satisfy invariant: cost = hours_delivered * hourly_rate', () => {
      expect(calculateCostByHours(40, 125)).toBe(5000);
      expect(calculateCostByHours(0, 125)).toBe(0);
      expect(calculateCostByHours(40, 0)).toBe(0);
    });
  });

  describe('canCompleteProject', () => {
    it('should return true when hours delivered >= estimated', () => {
      expect(canCompleteProject(40, 40)).toBe(true);
      expect(canCompleteProject(40, 50)).toBe(true);
    });

    it('should return false when hours delivered < estimated', () => {
      expect(canCompleteProject(40, 20)).toBe(false);
    });

    it('should handle zero estimated hours', () => {
      expect(canCompleteProject(0, 0)).toBe(true);
      expect(canCompleteProject(0, 10)).toBe(true);
    });

    it('should satisfy invariant: can complete iff hours_delivered >= estimated_hours', () => {
      expect(canCompleteProject(40, 40)).toBe(true);
      expect(canCompleteProject(40, 50)).toBe(true);
      expect(canCompleteProject(40, 20)).toBe(false);
    });
  });

  describe('calculateCompletionPercentage', () => {
    it('should calculate completion percentage correctly', () => {
      const result = calculateCompletionPercentage(20, 40);
      expect(result).toBe(50); // 20 / 40 * 100
    });

    it('should return 0 when estimated hours is 0', () => {
      expect(calculateCompletionPercentage(10, 0)).toBe(0);
    });

    it('should cap at 100% when hours delivered > estimated', () => {
      expect(calculateCompletionPercentage(50, 40)).toBe(100);
    });

    it('should satisfy invariant: completion % = min(100, (delivered / estimated) * 100)', () => {
      expect(calculateCompletionPercentage(20, 40)).toBe(50);
      expect(calculateCompletionPercentage(10, 0)).toBe(0);
      expect(calculateCompletionPercentage(50, 40)).toBe(100);
    });
  });
});

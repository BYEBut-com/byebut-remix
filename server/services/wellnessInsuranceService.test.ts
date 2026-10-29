/**
 * Wellness Insurance Service Tests
 * Property-based tests for wellness score calculation and insurance access validation
 *
 * Framework: vitest + fast-check (property-based testing)
 *
 * Properties Tested:
 * - P23: Wellness score is weighted sum normalized to [0, 1]
 * - P24: Individual data request validation (403 for user_id or device_id)
 *
 * Validates Requirements: 10.2, 10.3
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  calculateWellnessScore,
  validateNoIndividualData,
  WellnessMetrics,
  WellnessWeights,
  WellnessMetricsSchema,
  WellnessWeightsSchema,
} from './wellnessInsuranceService.js';

describe('WellnessInsuranceService - Pure Functions', () => {
  describe('calculateWellnessScore - Property 23: Weighted sum normalization', () => {
    /**
     * Property 23 (Requirements 10.2):
     * `calculateWellnessScore(metrics, weights)` is in [0, 1]
     * and equals the weighted sum normalized by total weight.
     *
     * Formula:
     *   screenScore = max(0, 1 - screenTimeRatio)
     *   raw = screenScore × screenTime + curfewAdherence × curfew
     *         + appDiversityIndex × appDiversity + co2ReductionPct × co2
     *   totalWeight = screenTime + curfew + appDiversity + co2
     *   score = raw / totalWeight
     *
     * Validates: Requirements 10.2
     */
    it('**Validates: Requirements 10.2** - Score is weighted sum in [0, 1]', () => {
      fc.assert(
        fc.property(
          fc.record({
            screenTimeRatio: fc.float({ min: 0, max: 2, noNaN: true }),
            curfewAdherence: fc.float({ min: 0, max: 1, noNaN: true }),
            appDiversityIndex: fc.float({ min: 0, max: 1, noNaN: true }),
            co2ReductionPct: fc.float({ min: 0, max: 1, noNaN: true }),
          }),
          (metrics: unknown) => {
            const validatedMetrics = WellnessMetricsSchema.parse(metrics);

            // Default weights (sum to 1.0)
            const weights: WellnessWeights = {
              screenTime: 0.35,
              curfew: 0.3,
              appDiversity: 0.2,
              co2: 0.15,
            };

            const score = calculateWellnessScore(validatedMetrics, weights);

            // Score must be in [0, 1]
            expect(score).toBeGreaterThanOrEqual(0);
            expect(score).toBeLessThanOrEqual(1);

            // Manually calculate expected score to verify
            const screenScore = Math.max(0, Math.min(1, 1 - validatedMetrics.screenTimeRatio));
            const rawScore =
              screenScore * weights.screenTime +
              validatedMetrics.curfewAdherence * weights.curfew +
              validatedMetrics.appDiversityIndex * weights.appDiversity +
              validatedMetrics.co2ReductionPct * weights.co2;

            const totalWeight =
              weights.screenTime + weights.curfew + weights.appDiversity + weights.co2;
            const expectedScore = parseFloat((rawScore / totalWeight).toFixed(4));

            expect(score).toBe(expectedScore);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('Score is 0 when all metrics are at worst values', () => {
      const metrics: WellnessMetrics = {
        screenTimeRatio: 2, // Double baseline (screen score = max(0, 1-2) = 0)
        curfewAdherence: 0,
        appDiversityIndex: 0,
        co2ReductionPct: 0,
      };

      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      const score = calculateWellnessScore(metrics, weights);
      expect(score).toBe(0);
    });

    it('Score is 1 when all metrics are at best values', () => {
      const metrics: WellnessMetrics = {
        screenTimeRatio: 0, // No screen time (screen score = max(0, 1-0) = 1)
        curfewAdherence: 1,
        appDiversityIndex: 1,
        co2ReductionPct: 1,
      };

      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      const score = calculateWellnessScore(metrics, weights);
      expect(score).toBe(1);
    });

    it('Score increases monotonically with curfew adherence', () => {
      const baseMetrics: WellnessMetrics = {
        screenTimeRatio: 1,
        curfewAdherence: 0.5,
        appDiversityIndex: 0.5,
        co2ReductionPct: 0.5,
      };

      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      const score1 = calculateWellnessScore(baseMetrics, weights);

      const improvedMetrics = { ...baseMetrics, curfewAdherence: 0.8 };
      const score2 = calculateWellnessScore(improvedMetrics, weights);

      expect(score2).toBeGreaterThan(score1);
    });

    it('Score decreases monotonically with screen time ratio', () => {
      const baseMetrics: WellnessMetrics = {
        screenTimeRatio: 0.5,
        curfewAdherence: 0.5,
        appDiversityIndex: 0.5,
        co2ReductionPct: 0.5,
      };

      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      const score1 = calculateWellnessScore(baseMetrics, weights);

      const worseMetrics = { ...baseMetrics, screenTimeRatio: 1.5 };
      const score2 = calculateWellnessScore(worseMetrics, weights);

      expect(score2).toBeLessThan(score1);
    });

    it('Weights are applied proportionally', () => {
      fc.assert(
        fc.property(
          fc.record({
            screenTime: fc.float({ min: 0, max: 0.5, noNaN: true }),
            curfew: fc.float({ min: 0, max: 0.5, noNaN: true }),
            appDiversity: fc.float({ min: 0, max: 0.5, noNaN: true }),
          }),
          (partialWeights: any) => {
            // Calculate co2 to make sum = 1.0
            const sum =
              partialWeights.screenTime + partialWeights.curfew + partialWeights.appDiversity;
            if (sum > 1.0) return; // Skip if already > 1

            const co2 = 1.0 - sum;

            const weights: WellnessWeights = {
              screenTime: partialWeights.screenTime,
              curfew: partialWeights.curfew,
              appDiversity: partialWeights.appDiversity,
              co2,
            };

            // All metrics at 0.5 (midpoint)
            const metrics: WellnessMetrics = {
              screenTimeRatio: 1,
              curfewAdherence: 0.5,
              appDiversityIndex: 0.5,
              co2ReductionPct: 0.5,
            };

            const score = calculateWellnessScore(metrics, weights);

            // Screen component: (1 - 1) * screenTime = 0 * screenTime
            // Other components: 0.5 * their weights
            const expectedScore =
              0 * weights.screenTime +
              0.5 * weights.curfew +
              0.5 * weights.appDiversity +
              0.5 * weights.co2;

            expect(score).toBeCloseTo(expectedScore, 4);
          }
        ),
        { numRuns: 50 }
      );
    });

    it('Rejects weights that do not sum to approximately 1.0', () => {
      const metrics: WellnessMetrics = {
        screenTimeRatio: 1,
        curfewAdherence: 0.5,
        appDiversityIndex: 0.5,
        co2ReductionPct: 0.5,
      };

      // Weights sum to 1.1 (outside tolerance)
      const invalidWeights = {
        screenTime: 0.4,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.2, // Total = 1.1
      };

      expect(() => {
        calculateWellnessScore(metrics, invalidWeights);
      }).toThrow('INVALID_WELLNESS_WEIGHTS');
    });

    it('Accepts weights within tolerance (0.001)', () => {
      const metrics: WellnessMetrics = {
        screenTimeRatio: 1,
        curfewAdherence: 0.5,
        appDiversityIndex: 0.5,
        co2ReductionPct: 0.5,
      };

      // Weights sum to 1.0005 (within 0.001 tolerance)
      const validWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15005,
      };

      // Should not throw
      expect(() => {
        calculateWellnessScore(metrics, validWeights);
      }).not.toThrow();
    });

    it('Rejects out-of-range metrics', () => {
      const metrics: any = {
        screenTimeRatio: -1, // Invalid: < 0
        curfewAdherence: 0.5,
        appDiversityIndex: 0.5,
        co2ReductionPct: 0.5,
      };

      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      expect(() => {
        calculateWellnessScore(metrics, weights);
      }).toThrow();
    });

    it('Score is deterministic (same inputs produce same output)', () => {
      const metrics: WellnessMetrics = {
        screenTimeRatio: 0.75,
        curfewAdherence: 0.8,
        appDiversityIndex: 0.6,
        co2ReductionPct: 0.4,
      };

      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      const score1 = calculateWellnessScore(metrics, weights);
      const score2 = calculateWellnessScore(metrics, weights);
      const score3 = calculateWellnessScore(metrics, weights);

      expect(score1).toBe(score2);
      expect(score2).toBe(score3);
    });

    it('Default weights with baseline metrics produce expected score', () => {
      // Baseline: all metrics at 0.5 (50th percentile)
      const metrics: WellnessMetrics = {
        screenTimeRatio: 1, // User is at baseline
        curfewAdherence: 0.5,
        appDiversityIndex: 0.5,
        co2ReductionPct: 0.5,
      };

      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      const score = calculateWellnessScore(metrics, weights);

      // Screen score = max(0, 1-1) = 0
      // raw = 0*0.35 + 0.5*0.30 + 0.5*0.20 + 0.5*0.15 = 0.15 + 0.10 + 0.075 = 0.325
      // score = 0.325 / 1.0 = 0.325
      expect(score).toBeCloseTo(0.325, 4);
    });
  });

  describe('validateNoIndividualData - Property 24: Individual data rejection', () => {
    /**
     * Property 24 (Requirements 10.3):
     * Any request that includes `user_id` or `device_id` in the request body
     * should be rejected before processing.
     *
     * This function validates that the request does NOT contain individual identifiers
     * that would violate privacy requirements.
     *
     * Forbidden fields: user_id, device_id, name, email
     *
     * Validates: Requirements 10.3
     */
    it('**Validates: Requirements 10.3** - Rejects request with user_id', () => {
      const requestBody = {
        cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
        user_id: 'u1234567-89ab-cdef-0123-456789abcdef', // FORBIDDEN
      };

      expect(() => {
        validateNoIndividualData(requestBody);
      }).toThrow('INDIVIDUAL_DATA_VIOLATION');
    });

    it('**Validates: Requirements 10.3** - Rejects request with device_id', () => {
      const requestBody = {
        cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
        device_id: 'device-12345', // FORBIDDEN
      };

      expect(() => {
        validateNoIndividualData(requestBody);
      }).toThrow('INDIVIDUAL_DATA_VIOLATION');
    });

    it('Rejects request with name', () => {
      const requestBody = {
        cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
        name: 'John Doe', // FORBIDDEN
      };

      expect(() => {
        validateNoIndividualData(requestBody);
      }).toThrow('INDIVIDUAL_DATA_VIOLATION');
    });

    it('Rejects request with email', () => {
      const requestBody = {
        cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
        email: 'john@example.com', // FORBIDDEN
      };

      expect(() => {
        validateNoIndividualData(requestBody);
      }).toThrow('INDIVIDUAL_DATA_VIOLATION');
    });

    it('Accepts request without individual data', () => {
      const requestBody = {
        cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
        partner_id: 'p1234567-89ab-cdef-0123-456789abcdef',
        month: '2026-09',
      };

      expect(() => {
        validateNoIndividualData(requestBody);
      }).not.toThrow();
    });

    it('Allows explicit null values for forbidden fields', () => {
      const requestBody = {
        cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
        user_id: null,
        device_id: null,
        name: null,
        email: null,
      };

      expect(() => {
        validateNoIndividualData(requestBody);
      }).not.toThrow();
    });

    it('Allows undefined values for forbidden fields', () => {
      const requestBody = {
        cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
        // user_id, device_id, name, email are undefined (not present)
      };

      expect(() => {
        validateNoIndividualData(requestBody);
      }).not.toThrow();
    });

    it('Rejects multiple forbidden fields', () => {
      const requestBody = {
        cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
        user_id: 'u1234567-89ab-cdef-0123-456789abcdef',
        device_id: 'device-12345',
        name: 'John Doe',
      };

      expect(() => {
        validateNoIndividualData(requestBody);
      }).toThrow('INDIVIDUAL_DATA_VIOLATION');
    });

    it('Detects all forbidden field types', () => {
      const forbiddenFields = ['user_id', 'device_id', 'name', 'email'];

      for (const field of forbiddenFields) {
        const requestBody = {
          cohort_id: 'c1234567-89ab-cdef-0123-456789abcdef',
          [field]: 'some-value',
        };

        expect(() => {
          validateNoIndividualData(requestBody);
        }).toThrow('INDIVIDUAL_DATA_VIOLATION');
      }
    });

    it('Empty request body is valid (no individual data)', () => {
      const requestBody = {};

      expect(() => {
        validateNoIndividualData(requestBody);
      }).not.toThrow();
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('Handles screen time ratio at boundaries (0 and 2)', () => {
      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      // Ratio = 0
      const metrics0 = {
        screenTimeRatio: 0,
        curfewAdherence: 0.5,
        appDiversityIndex: 0.5,
        co2ReductionPct: 0.5,
      };
      const score0 = calculateWellnessScore(metrics0, weights);
      expect(score0).toBeGreaterThan(0.5); // Better than baseline

      // Ratio = 2
      const metrics2 = {
        screenTimeRatio: 2,
        curfewAdherence: 0.5,
        appDiversityIndex: 0.5,
        co2ReductionPct: 0.5,
      };
      const score2 = calculateWellnessScore(metrics2, weights);
      expect(score2).toBeLessThan(0.5); // Worse than baseline
    });

    it('Score precision is limited to 4 decimal places', () => {
      const metrics: WellnessMetrics = {
        screenTimeRatio: 0.12345,
        curfewAdherence: 0.56789,
        appDiversityIndex: 0.23456,
        co2ReductionPct: 0.78901,
      };

      const weights: WellnessWeights = {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };

      const score = calculateWellnessScore(metrics, weights);
      const decimalPlaces = score.toString().split('.')[1]?.length || 0;
      expect(decimalPlaces).toBeLessThanOrEqual(4);
    });
  });
});

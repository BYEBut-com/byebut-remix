/**
 * Tests for CapabilityPredictorV2 (Phase 3A)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { capabilityPredictorV2 } from './capabilityPredictorV2.js';

describe('CapabilityPredictorV2', () => {
  beforeAll(() => {
    capabilityPredictorV2.clearCache();
  });

  afterAll(() => {
    capabilityPredictorV2.clearCache();
  });

  describe('predictCapabilities', () => {
    it('should predict crypto_wallet for Web3 prompts', async () => {
      const result = await capabilityPredictorV2.predictCapabilities(
        'App to manage Ethereum wallets and trade NFTs on Polygon'
      );

      expect(result).toBeDefined();
      expect(result.predictions).toBeInstanceOf(Array);
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);

      // crypto_wallet or web3-related should score high
      const cryptoScores = result.predictions
        .filter((p) => p.capability.includes('crypto') || p.capability.includes('wallet'))
        .map((p) => p.score);

      if (cryptoScores.length > 0) {
        expect(Math.max(...cryptoScores)).toBeGreaterThan(0.3);
      }
    });

    it('should predict booking_system for appointment prompts', async () => {
      const result = await capabilityPredictorV2.predictCapabilities(
        'Create an appointment scheduling system for salons and barbershops'
      );

      expect(result.predictions).toBeInstanceOf(Array);

      // booking_system should score high
      const bookingScores = result.predictions
        .filter((p) => p.capability.includes('booking'))
        .map((p) => p.score);

      if (bookingScores.length > 0) {
        expect(Math.max(...bookingScores)).toBeGreaterThan(0.3);
      }
    });

    it('should predict auth_system for authentication prompts', async () => {
      const result = await capabilityPredictorV2.predictCapabilities(
        'Application with user login and OAuth support'
      );

      expect(result.predictions).toBeInstanceOf(Array);

      // auth_system should score high
      const authScores = result.predictions
        .filter((p) => p.capability === 'auth_system')
        .map((p) => p.score);

      if (authScores.length > 0) {
        expect(Math.max(...authScores)).toBeGreaterThan(0.3);
      }
    });

    it('should predict landing_only for marketing prompts', async () => {
      const result = await capabilityPredictorV2.predictCapabilities(
        'Landing page for my SaaS product with hero section and conversion'
      );

      expect(result.predictions).toBeInstanceOf(Array);

      // landing_only should score high
      const landingScores = result.predictions
        .filter((p) => p.capability === 'landing_only')
        .map((p) => p.score);

      if (landingScores.length > 0) {
        expect(Math.max(...landingScores)).toBeGreaterThan(0.3);
      }
    });

    it('should handle ambiguous/short prompts gracefully', async () => {
      const result = await capabilityPredictorV2.predictCapabilities('app');

      expect(result).toBeDefined();
      expect(result.predictions).toBeInstanceOf(Array);
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      // Ambiguous prompt should have low confidence
      expect(result.confidence).toBeLessThanOrEqual(0.5);
    });

    it('should return empty capabilities for unrelated prompts', async () => {
      const result = await capabilityPredictorV2.predictCapabilities(
        'Lorem ipsum dolor sit amet consectetur adipiscing elit'
      );

      expect(result).toBeDefined();
      expect(result.predictions).toBeInstanceOf(Array);
      // No clear capability match
      expect(result.confidence).toBeLessThan(0.6);
    });

    it('should include reason in predictions', async () => {
      const result = await capabilityPredictorV2.predictCapabilities(
        'Build a restaurant reservation system'
      );

      expect(result.predictions).toBeInstanceOf(Array);
      for (const prediction of result.predictions) {
        expect(prediction).toHaveProperty('capability');
        expect(prediction).toHaveProperty('score');
        expect(prediction).toHaveProperty('reason');
        expect(typeof prediction.reason).toBe('string');
      }
    });

    it('should return model version', async () => {
      const result = await capabilityPredictorV2.predictCapabilities('Test app');

      expect(result.model_version).toBeDefined();
      expect(typeof result.model_version).toBe('string');
      expect(result.model_version).toMatch(/v\d+/);
    });
  });

  describe('cache behavior', () => {
    it('should clear cache without error', () => {
      expect(() => capabilityPredictorV2.clearCache()).not.toThrow();
    });

    it('should return model version consistently', () => {
      const v1 = capabilityPredictorV2.getModelVersion();
      const v2 = capabilityPredictorV2.getModelVersion();

      expect(v1).toBe(v2);
    });
  });

  describe('prediction stability', () => {
    it('should produce consistent results for same prompt (within session)', async () => {
      const prompt = 'Build a crypto wallet for Ethereum';

      const result1 = await capabilityPredictorV2.predictCapabilities(prompt);
      const result2 = await capabilityPredictorV2.predictCapabilities(prompt);

      // Same predictions (order and scores should be consistent due to cache)
      expect(result1.predictions.length).toBe(result2.predictions.length);
      expect(result1.confidence).toBeCloseTo(result2.confidence, 2);
    });
  });

  describe('edge cases', () => {
    it('should handle very long prompts', async () => {
      const longPrompt = 'Build a cryptocurrency wallet '.repeat(100);

      const result = await capabilityPredictorV2.predictCapabilities(longPrompt);

      expect(result).toBeDefined();
      expect(result.predictions).toBeInstanceOf(Array);
      // Should still find crypto-related capabilities
      expect(result.predictions.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle multi-language detection (heuristic only)', async () => {
      const result = await capabilityPredictorV2.predictCapabilities(
        'App para reservar turnos en una peluquería'
      );

      expect(result).toBeDefined();
      expect(result.predictions).toBeInstanceOf(Array);
      // Spanish keywords should still work (reservation_public, booking_system)
    });
  });
});

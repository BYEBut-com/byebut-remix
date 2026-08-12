/**
 * Unit Tests for Retention Service
 * Tests churn prediction, retention campaigns, and engagement tracking
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import retentionService from './retentionService';

// Mock dependencies
vi.mock('./supabaseClient');
vi.mock('./emailService');
vi.mock('./analytics');

describe('RetentionService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Churn Risk Calculation', () => {
    it('should calculate churn risk for a user', async () => {
      const userId = 'test-user-id';

      const riskProfile = await retentionService.calculateChurnRisk(userId);

      expect(riskProfile).toBeDefined();
      expect(riskProfile.user_id).toBe(userId);
      expect(riskProfile.risk_level).toBeDefined();
      expect(['low', 'medium', 'high', 'critical']).toContain(riskProfile.risk_level);
    });

    it('should provide risk factors in profile', async () => {
      const userId = 'test-user-id';

      const riskProfile = await retentionService.calculateChurnRisk(userId);

      expect(riskProfile.risk_factors).toBeDefined();
      expect(Array.isArray(riskProfile.risk_factors)).toBe(true);
    });

    it('should calculate risk score between 0 and 100', async () => {
      const userId = 'test-user-id';

      const riskProfile = await retentionService.calculateChurnRisk(userId);

      expect(riskProfile.risk_score).toBeDefined();
      expect(riskProfile.risk_score).toBeGreaterThanOrEqual(0);
      expect(riskProfile.risk_score).toBeLessThanOrEqual(100);
    });
  });

  describe('User Segmentation', () => {
    it('should segment users by risk level', async () => {
      const segmentation = await retentionService.segmentUsersByRisk();

      expect(segmentation).toBeDefined();
      expect(segmentation.low_risk).toBeDefined();
      expect(segmentation.medium_risk).toBeDefined();
      expect(segmentation.high_risk).toBeDefined();
      expect(segmentation.critical_risk).toBeDefined();
    });

    it('should return user counts for each segment', async () => {
      const segmentation = await retentionService.segmentUsersByRisk();

      expect(typeof segmentation.low_risk).toBe('number');
      expect(typeof segmentation.medium_risk).toBe('number');
      expect(typeof segmentation.high_risk).toBe('number');
      expect(typeof segmentation.critical_risk).toBe('number');
    });
  });

  describe('Retention Sequences', () => {
    it('should get users for a retention sequence', async () => {
      const sequenceId = 'onboarding_sequence';

      const userIds = await retentionService.getUsersForSequence(sequenceId);

      expect(Array.isArray(userIds)).toBe(true);
      userIds.forEach(id => {
        expect(typeof id).toBe('string');
      });
    });

    it('should send retention email to user', async () => {
      const userId = 'test-user-id';
      const emailTemplate = 'welcome_back';
      const variables = { name: 'Test User' };

      const result = await retentionService.sendRetentionEmail(userId, emailTemplate, variables);

      expect(result).toBeDefined();
      expect(result.sent).toBe(true);
    });
  });

  describe('Campaign Processing', () => {
    it('should process retention campaigns', async () => {
      const result = await retentionService.processRetentionCampaigns();

      expect(result).toBeDefined();
      expect(result.campaigns_processed).toBeDefined();
      expect(result.emails_sent).toBeDefined();
      expect(result.sequences_started).toBeDefined();
    });

    it('should provide campaign statistics', async () => {
      const result = await retentionService.processRetentionCampaigns();

      expect(typeof result.campaigns_processed).toBe('number');
      expect(typeof result.emails_sent).toBe('number');
      expect(typeof result.sequences_started).toBe('number');
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid user ID gracefully', async () => {
      const invalidId = 'invalid-id';

      const riskProfile = await retentionService.calculateChurnRisk(invalidId);

      expect(riskProfile).toBeDefined();
      expect(riskProfile.risk_level).toBe('unknown');
    });

    it('should handle invalid sequence ID gracefully', async () => {
      const invalidSequenceId = 'invalid_sequence';

      const userIds = await retentionService.getUsersForSequence(invalidSequenceId);

      expect(Array.isArray(userIds)).toBe(true);
      expect(userIds.length).toBe(0);
    });

    it('should handle email sending errors gracefully', async () => {
      const userId = 'test-user-id';
      const emailTemplate = 'invalid_template';

      const result = await retentionService.sendRetentionEmail(userId, emailTemplate, {});

      expect(result).toBeDefined();
      expect(result.sent).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});
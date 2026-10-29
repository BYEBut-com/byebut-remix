/**
 * Unit Tests for Retention Service
 * Tests churn prediction, retention campaigns, and engagement tracking
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import retentionService from './retentionService';

// Mock dependencies are configured in vitest.setup.ts

describe('RetentionService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Churn Risk Calculation', () => {
    it('should calculate churn risk for a user', async () => {
      const userId = 'test-user-id';

      const riskProfile = await retentionService.calculateChurnRisk(userId);

      expect(riskProfile).toBeDefined();
      expect(riskProfile).toHaveProperty('userId');
      expect(riskProfile).toHaveProperty('riskLevel');
      expect(riskProfile).toHaveProperty('riskScore');
      expect(typeof riskProfile.riskScore).toBe('number');
    });

    it('should handle risk calculation gracefully', async () => {
      const userId = 'test-user-id';

      const riskProfile = await retentionService.calculateChurnRisk(userId);

      expect(riskProfile).toBeDefined();
      expect(['low', 'medium', 'high', 'critical']).toContain(riskProfile.riskLevel);
    });
  });

  describe('User Segmentation', () => {
    it('should segment users by risk level', async () => {
      const segmentation = await retentionService.segmentUsersByRisk();

      expect(segmentation).toBeDefined();
      expect(segmentation).toHaveProperty('low');
      expect(segmentation).toHaveProperty('medium');
      expect(segmentation).toHaveProperty('high');
      expect(segmentation).toHaveProperty('critical');
      expect(Array.isArray(segmentation.low)).toBe(true);
      expect(Array.isArray(segmentation.medium)).toBe(true);
      expect(Array.isArray(segmentation.high)).toBe(true);
      expect(Array.isArray(segmentation.critical)).toBe(true);
    });
  });

  describe('Retention Sequences', () => {
    it('should get users for a retention sequence', async () => {
      const sequenceId = 'onboarding_sequence';

      const userIds = await retentionService.getUsersForSequence(sequenceId);

      expect(Array.isArray(userIds)).toBe(true);
      // Each user ID should be a string
      userIds.forEach((id) => {
        expect(typeof id).toBe('string');
      });
    });

    it('should send retention email to user', async () => {
      const userId = 'test-user-id';
      const emailTemplate = {
        dayOffset: 0,
        subject: 'Welcome back',
        template: 'welcome_back',
      };
      const sequenceId = 'test-sequence-id';

      const result = await retentionService.sendRetentionEmail(userId, emailTemplate, sequenceId);

      expect(result).toBeDefined();
      expect(result).toHaveProperty('success');
      // Message property may or may not exist depending on implementation
      if (result.success) {
        expect(result).toHaveProperty('message');
      }
    });
  });

  describe('Campaign Processing', () => {
    it('should process retention campaigns', async () => {
      const result = await retentionService.processRetentionCampaigns();

      expect(result).toBeDefined();
      expect(result).toHaveProperty('processed');
      expect(result).toHaveProperty('successful');
      expect(result).toHaveProperty('failed');
      expect(typeof result.processed).toBe('number');
      expect(typeof result.successful).toBe('number');
      expect(typeof result.failed).toBe('number');
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid user ID gracefully', async () => {
      const invalidId = 'invalid-id';

      const riskProfile = await retentionService.calculateChurnRisk(invalidId);

      expect(riskProfile).toBeDefined();
      expect(riskProfile.userId).toBe(invalidId);
    });

    it('should handle invalid sequence ID gracefully', async () => {
      const invalidSequenceId = 'invalid_sequence';

      const userIds = await retentionService.getUsersForSequence(invalidSequenceId);

      expect(Array.isArray(userIds)).toBe(true);
      expect(userIds.length).toBe(0); // Should return empty array for invalid sequence
    });
  });
});

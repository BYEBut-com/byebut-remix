/**
 * Unit Tests for Dunning Service
 * Tests payment retry logic, dunning state management, and notification systems
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import dunningService from './dunningService';

// Mock dependencies
vi.mock('./supabaseClient');
vi.mock('./emailService');
vi.mock('./mercadoPago');

describe('DunningService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Dunning State Management', () => {
    it('should create a new dunning state for failed payment', async () => {
      const subscriptionId = 'test-subscription-id';
      const userId = 'test-user-id';

      const result = await dunningService.initializeDunningState(subscriptionId, userId);

      expect(result).toBeDefined();
      expect(result.subscription_id).toBe(subscriptionId);
      expect(result.user_id).toBe(userId);
      expect(result.status).toBe('dunning_in_progress');
      expect(result.failed_payment_count).toBe(1);
    });

    it('should update dunning state after retry attempt', async () => {
      const subscriptionId = 'test-subscription-id';
      const success = false;
      const amount = 9.99;

      const result = await dunningService.updateDunningAfterRetry(subscriptionId, success, amount);

      expect(result).toBeDefined();
      expect(result.failed_payment_count).toBeGreaterThan(0);
    });

    it('should get dunning state by subscription ID', async () => {
      const subscriptionId = 'test-subscription-id';

      const state = await dunningService.getDunningState(subscriptionId);

      expect(state).toBeDefined();
      expect(state.subscription_id).toBe(subscriptionId);
    });

    it('should get all at-risk subscriptions', async () => {
      const atRiskSubs = await dunningService.getAtRiskSubscriptions();

      expect(Array.isArray(atRiskSubs)).toBe(true);
      atRiskSubs.forEach(sub => {
        expect(['dunning_in_progress', 'past_due']).toContain(sub.status);
      });
    });

    it('should get subscriptions due for retry', async () => {
      const dueForRetry = await dunningService.getSubscriptionsDueForRetry();

      expect(Array.isArray(dueForRetry)).toBe(true);
      dueForRetry.forEach(sub => {
        expect(sub.next_retry_date).toBeDefined();
      });
    });
  });

  describe('Manual Operations', () => {
    it('should allow manual retry subscription', async () => {
      const subscriptionId = 'test-subscription-id';
      const adminId = 'admin-id';

      const result = await dunningService.manualRetrySubscription(subscriptionId, adminId);

      expect(result).toBeDefined();
      expect(result.attempted).toBe(true);
    });

    it('should cancel dunning process', async () => {
      const subscriptionId = 'test-subscription-id';
      const reason = 'User requested cancellation';
      const adminId = 'admin-id';

      const result = await dunningService.cancelDunningProcess(subscriptionId, reason, adminId);

      expect(result).toBeDefined();
      expect(result.status).toBe('cancelled');
    });
  });

  describe('Scheduled Processing', () => {
    it('should process scheduled retries', async () => {
      const result = await dunningService.processScheduledRetries();

      expect(result).toBeDefined();
      expect(result.processed).toBeDefined();
      expect(result.successful).toBeDefined();
      expect(result.failed).toBeDefined();
    });
  });

  describe('Configuration', () => {
    it('should get dunning configuration', () => {
      const config = dunningService.getDunningConfig();

      expect(config).toBeDefined();
      expect(config.max_retries).toBeDefined();
      expect(config.retry_schedule).toBeDefined();
      expect(Array.isArray(config.retry_schedule)).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid subscription ID gracefully', async () => {
      const invalidId = 'invalid-id';

      const state = await dunningService.getDunningState(invalidId);

      expect(state).toBeNull();
    });

    it('should handle manual retry for non-existent subscription', async () => {
      const invalidId = 'invalid-id';
      const adminId = 'admin-id';

      const result = await dunningService.manualRetrySubscription(invalidId, adminId);

      expect(result).toBeDefined();
      expect(result.success).toBe(false);
    });
  });
});
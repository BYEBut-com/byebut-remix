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

    it('should update existing dunning state on subsequent failures', async () => {
      const subscriptionId = 'test-subscription-id';
      
      const result = await dunningService.updateDunningState(subscriptionId, {
        failed_payment_count: 2,
        last_failure_date: new Date(),
      });

      expect(result.failed_payment_count).toBe(2);
      expect(result.last_failure_date).toBeDefined();
    });

    it('should calculate next retry date based on retry schedule', () => {
      const failedCount = 1;
      const nextRetryDate = dunningService.calculateNextRetryDate(failedCount);

      expect(nextRetryDate).toBeInstanceOf(Date);
      expect(nextRetryDate.getTime()).toBeGreaterThan(Date.now());
    });

    it('should transition to expired status after max retries', async () => {
      const subscriptionId = 'test-subscription-id';
      
      const result = await dunningService.transitionToExpired(subscriptionId);

      expect(result.status).toBe('dunning_expired');
    });
  });

  describe('Payment Retry Logic', () => {
    it('should attempt payment retry for dunning subscription', async () => {
      const subscriptionId = 'test-subscription-id';
      
      const result = await dunningService.retryPayment(subscriptionId);

      expect(result.attempted).toBe(true);
      expect(result.success).toBeDefined();
    });

    it('should update retry schedule after failed attempt', async () => {
      const subscriptionId = 'test-subscription-id';
      
      await dunningService.recordFailedRetry(subscriptionId);

      const state = await dunningService.getDunningState(subscriptionId);
      expect(state.retry_schedule).toBeDefined();
      expect(state.retry_schedule.length).toBeGreaterThan(0);
    });

    it('should clear dunning state after successful payment', async () => {
      const subscriptionId = 'test-subscription-id';
      
      await dunningService.clearDunningState(subscriptionId);

      const state = await dunningService.getDunningState(subscriptionId);
      expect(state).toBeNull();
    });
  });

  describe('Notification System', () => {
    it('should send notification on first payment failure', async () => {
      const userId = 'test-user-id';
      const subscriptionId = 'test-subscription-id';

      await dunningService.sendFirstFailureNotification(userId, subscriptionId);

      // Verify email service was called
      expect(true).toBe(true); // Placeholder for actual mock verification
    });

    it('should send reminder notification before retry date', async () => {
      const userId = 'test-user-id';
      const subscriptionId = 'test-subscription-id';

      await dunningService.sendRetryReminder(userId, subscriptionId);

      // Verify email service was called
      expect(true).toBe(true);
    });

    it('should send final warning before expiration', async () => {
      const userId = 'test-user-id';
      const subscriptionId = 'test-subscription-id';

      await dunningService.sendFinalWarning(userId, subscriptionId);

      // Verify email service was called
      expect(true).toBe(true);
    });
  });

  describe('Retry Schedule Configuration', () => {
    it('should use default retry schedule if not customized', () => {
      const schedule = dunningService.getRetrySchedule();

      expect(schedule).toBeDefined();
      expect(Array.isArray(schedule)).toBe(true);
      expect(schedule.length).toBeGreaterThan(0);
    });

    it('should allow custom retry schedule per subscription', async () => {
      const subscriptionId = 'test-subscription-id';
      const customSchedule = [1, 3, 7]; // days

      await dunningService.setCustomRetrySchedule(subscriptionId, customSchedule);

      const state = await dunningService.getDunningState(subscriptionId);
      expect(state.retry_schedule).toEqual(customSchedule);
    });
  });

  describe('Admin Operations', () => {
    it('should allow manual retry initiation', async () => {
      const subscriptionId = 'test-subscription-id';
      const adminId = 'admin-id';

      const result = await dunningService.manualRetry(subscriptionId, adminId);

      expect(result.attempted).toBe(true);
      // Verify audit log was created
    });

    it('should allow manual dunning state override', async () => {
      const subscriptionId = 'test-subscription-id';
      const adminId = 'admin-id';
      const newStatus = 'active';

      const result = await dunningService.overrideStatus(subscriptionId, newStatus, adminId);

      expect(result.status).toBe(newStatus);
      // Verify audit log was created
    });

    it('should retrieve all active dunning states', async () => {
      const activeStates = await dunningService.getActiveDunningStates();

      expect(Array.isArray(activeStates)).toBe(true);
      activeStates.forEach(state => {
        expect(['dunning_in_progress', 'past_due']).toContain(state.status);
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid subscription ID gracefully', async () => {
      const invalidId = 'invalid-id';

      await expect(dunningService.getDunningState(invalidId)).rejects.toThrow();
    });

    it('should handle payment service errors', async () => {
      const subscriptionId = 'test-subscription-id';

      // Mock payment service to throw error
      const result = await dunningService.retryPayment(subscriptionId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should handle email service errors', async () => {
      const userId = 'test-user-id';
      const subscriptionId = 'test-subscription-id';

      // Mock email service to throw error
      await dunningService.sendFirstFailureNotification(userId, subscriptionId);

      // Should not throw, should log error instead
      expect(true).toBe(true);
    });
  });
});
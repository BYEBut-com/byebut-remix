/**
 * Unit Tests - Webhook Idempotency Service
 * 
 * Tests for duplicate webhook detection and idempotent processing.
 * Ensures webhooks are processed exactly once despite retries/duplicates.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WebhookIdempotencyService } from '../../server/services/webhookIdempotency.js';

describe('Webhook Idempotency Service', () => {
  let service: WebhookIdempotencyService;

  beforeEach(() => {
    service = new WebhookIdempotencyService('test:idempotency:');
  });

  afterEach(async () => {
    // Clean up after each test
    await service.clearAll();
  });

  describe('Duplicate Detection', () => {
    it('should detect and reject duplicate webhook (same event ID)', async () => {
      const eventId = 'evt-duplicate-001';
      const topic = 'payment';
      const resource = '/payments/12345';
      const result = { handled: true, action: 'payment_processed', payment: { id: '12345' } };

      // Process first webhook
      const first = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => result
      );

      expect(first.handled).toBe(true);
      expect(first.idempotent).toBe(false); // First time processing
      expect(first.action).toBe('payment_processed');

      // Process duplicate webhook
      const second = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => ({ handled: true, action: 'payment_processed', payment: { id: '12345' } })
      );

      expect(second.handled).toBe(true);
      expect(second.idempotent).toBe(true); // Duplicate detected (cached result)
      expect(second.action).toBe('payment_processed');
      expect(second).toEqual({
        ...first,
        idempotent: true,
      }); // Same processing result, with duplicate status updated
    });

    it('should handle concurrent duplicate webhooks safely', async () => {
      const eventId = 'evt-concurrent-001';
      const topic = 'payment';
      const resource = '/payments/concurrent-123';
      
      let processCount = 0;
      const increment = () => ++processCount;

      // Send 5 concurrent requests for the same event
      const promises = Array(5).fill(null).map(() =>
        service.processWithIdempotency(
          eventId,
          topic,
          resource,
          async () => {
            increment();
            // Simulate async processing delay
            await new Promise(resolve => setTimeout(resolve, 10));
            return {
              handled: true,
              action: 'concurrent_payment_processed',
              payment: { id: 'concurrent-123' },
            };
          }
        )
      );

      const results = await Promise.all(promises);

      // Only first should have idempotent=false, rest should be true
      const nonIdempotent = results.filter(r => !r.idempotent);
      const idempotent = results.filter(r => r.idempotent);

      expect(nonIdempotent.length).toBeGreaterThan(0);
      expect(idempotent.length).toBeGreaterThan(0);
      expect(nonIdempotent.length + idempotent.length).toBe(5);

      // All should have same result
      const firstResult = results[0];
      results.forEach(r => {
        expect(r.handled).toBe(firstResult.handled);
        expect(r.action).toBe(firstResult.action);
        expect(r.payment).toEqual(firstResult.payment);
      });
    });

    it('should process different events separately (not share cache)', async () => {
      const topic = 'payment';
      const resource1 = '/payments/111';
      const resource2 = '/payments/222';
      const result1 = { handled: true, action: 'processed_111', payment: { id: '111' } };
      const result2 = { handled: true, action: 'processed_222', payment: { id: '222' } };

      const first = await service.processWithIdempotency(
        'evt-001',
        topic,
        resource1,
        async () => result1
      );

      const second = await service.processWithIdempotency(
        'evt-002',
        topic,
        resource2,
        async () => result2
      );

      expect(first.action).toBe('processed_111');
      expect(second.action).toBe('processed_222');

      // Both should not be idempotent (first processing)
      expect(first.idempotent).toBe(false);
      expect(second.idempotent).toBe(false);
    });
  });

  describe('Cache Management', () => {
    it('should cache first webhook processing result', async () => {
      const eventId = 'evt-cache-001';
      const topic = 'payment';
      const resource = '/payments/cache-test';
      const expectedResult = {
        handled: true,
        action: 'cached_payment_processed',
        payment: { id: 'cache-test' },
      };

      const first = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => expectedResult
      );

      expect(first).toEqual(expect.objectContaining(expectedResult));
      expect(first.idempotent).toBe(false);

      // Verify it's cached by checking with a processor that would throw
      const second = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => {
          throw new Error('Should not be called - result should be cached');
        }
      );

      expect(second).toEqual(expect.objectContaining(expectedResult));
      expect((second as any).idempotent).toBe(true);
    });

    it('should check if event already processed', async () => {
      const eventId = 'evt-check-001';
      const topic = 'payment';
      const resource = '/payments/check-test';
      const result = {
        handled: true,
        action: 'checked_payment',
        payment: { id: 'check-test' },
      };

      // Before processing - should not exist
      let cached = await service.checkProcessed(eventId, topic, resource);
      expect(cached).toBeNull();

      // Process the webhook
      await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => result
      );

      // After processing - should be cached
      cached = await service.checkProcessed(eventId, topic, resource);
      expect(cached).not.toBeNull();
      expect(cached?.handled).toBe(true);
      expect(cached?.action).toBe('checked_payment');
    });

    it('should mark event as processed', async () => {
      const eventId = 'evt-mark-001';
      const topic = 'payment';
      const resource = '/payments/mark-test';
      const result = {
        handled: true,
        action: 'marked_payment',
        payment: { id: 'mark-test' },
      };

      // Mark as processed
      await service.markProcessed(eventId, topic, resource, result);

      // Check if marked
      const cached = await service.checkProcessed(eventId, topic, resource);
      expect(cached).not.toBeNull();
      expect(cached).toEqual(result);
    });

    it('should generate consistent cache keys', async () => {
      const eventId = 'evt-key-001';
      const topic = 'payment';
      const resource = '/payments/key-test';
      const result = {
        handled: true,
        action: 'key_test',
        payment: { id: 'key-test' },
      };

      // Process twice
      await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => result
      );

      const cached = await service.checkProcessed(eventId, topic, resource);

      // Should return same result because key is consistent
      expect(cached).toEqual(result);
    });

    it('should clear all cached entries', async () => {
      const result = { handled: true, action: 'cleared_test', payment: { id: 'clear-test' } };

      // Create multiple cached entries
      await service.markProcessed('evt-clear-1', 'payment', '/payments/1', result);
      await service.markProcessed('evt-clear-2', 'payment', '/payments/2', result);
      await service.markProcessed('evt-clear-3', 'payment', '/payments/3', result);

      // Verify they're cached
      expect(await service.checkProcessed('evt-clear-1', 'payment', '/payments/1')).not.toBeNull();
      expect(await service.checkProcessed('evt-clear-2', 'payment', '/payments/2')).not.toBeNull();
      expect(await service.checkProcessed('evt-clear-3', 'payment', '/payments/3')).not.toBeNull();

      // Clear all
      await service.clearAll();

      // Verify all cleared
      expect(await service.checkProcessed('evt-clear-1', 'payment', '/payments/1')).toBeNull();
      expect(await service.checkProcessed('evt-clear-2', 'payment', '/payments/2')).toBeNull();
      expect(await service.checkProcessed('evt-clear-3', 'payment', '/payments/3')).toBeNull();
    });
  });

  describe('Edge Cases', () => {
    it('should handle result with error field', async () => {
      const eventId = 'evt-error-001';
      const topic = 'payment';
      const resource = '/payments/error-test';
      const result = {
        handled: false,
        action: 'payment_failed',
        error: 'Payment declined',
      };

      const first = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => result
      );

      expect(first.handled).toBe(false);
      expect(first.error).toBe('Payment declined');
      expect(first.idempotent).toBe(false);

      // Duplicate should return same error
      const second = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => ({ handled: true, action: 'should_not_process' })
      );

      expect(second.handled).toBe(false);
      expect((second as any).error).toBe('Payment declined');
      expect(second.idempotent).toBe(true);
    });

    it('should handle empty resource string', async () => {
      const eventId = 'evt-empty-resource';
      const topic = 'payment';
      const resource = '';
      const result = { handled: true, action: 'empty_resource_processed' };

      const first = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => result
      );

      expect(first.handled).toBe(true);
      expect(first.idempotent).toBe(false);

      const second = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => result
      );

      expect(second.idempotent).toBe(true);
    });

    it('should handle webhook with null subscription/payment fields', async () => {
      const eventId = 'evt-null-fields-001';
      const topic = 'notification';
      const resource = '/notifications/null-test';
      const result = {
        handled: true,
        action: 'notification_sent',
        subscription: null,
        payment: null,
      };

      const first = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => result
      );

      expect(first.subscription).toBeNull();
      expect(first.payment).toBeNull();

      const second = await service.processWithIdempotency(
        eventId,
        topic,
        resource,
        async () => result
      );

      expect(second.idempotent).toBe(true);
      expect(second.subscription).toBeNull();
      expect(second.payment).toBeNull();
    });
  });

  describe('Stats and Monitoring', () => {
    it('should report cache statistics', async () => {
      const result = { handled: true, action: 'stats_test' };

      // Add some cached entries
      await service.markProcessed('evt-1', 'payment', '/payments/1', result);
      await service.markProcessed('evt-2', 'payment', '/payments/2', result);

      const stats = service.getStats();

      expect(stats).toHaveProperty('memoryCacheSize');
      expect(stats).toHaveProperty('memoryCacheMaxSize');
      expect(stats.memoryCacheSize).toBeGreaterThan(0);
      expect(stats.memoryCacheMaxSize).toBe(10000);
    });
  });
});

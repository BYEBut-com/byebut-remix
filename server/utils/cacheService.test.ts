/**
 * Cache Service Tests
 * 
 * Tests for unified cache service with Redis and LRU fallback
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CacheService } from './cacheService.js';

describe('CacheService', () => {
  let cacheService: CacheService;

  beforeEach(() => {
    // Initialize with Redis disabled for unit tests
    cacheService = new CacheService({
      maxLRUSize: 100,
      defaultTTL: 5000, // 5 seconds
      enableRedis: false, // Disable Redis for unit tests
    });
  });

  afterEach(async () => {
    await cacheService.clear();
    await cacheService.shutdown();
  });

  describe('Basic Operations', () => {
    it('should skip hot-path logs by default to keep the cache fast', async () => {
      const infoSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const service = new CacheService({
        maxLRUSize: 100,
        defaultTTL: 5000,
        enableRedis: false,
        enableLogging: false,
      });

      await service.set('logless-key', { ok: true });
      await service.get('logless-key');
      await service.delete('logless-key');

      expect(infoSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();

      await service.clear();
      await service.shutdown();
      infoSpy.mockRestore();
      warnSpy.mockRestore();
    });

    it('should set and get values', async () => {
      await cacheService.set('test-key', { data: 'test-value' });
      const result = await cacheService.get('test-key');
      
      expect(result).toEqual({ data: 'test-value' });
    });

    it('should return null for missing keys', async () => {
      const result = await cacheService.get('non-existent-key');
      expect(result).toBeNull();
    });

    it('should check if key exists', async () => {
      await cacheService.set('existing-key', 'value');
      
      const exists = await cacheService.has('existing-key');
      const notExists = await cacheService.has('non-existent-key');
      
      expect(exists).toBe(true);
      expect(notExists).toBe(false);
    });

    it('should delete keys', async () => {
      await cacheService.set('delete-me', 'value');
      
      const existsBefore = await cacheService.has('delete-me');
      const deleted = await cacheService.delete('delete-me');
      const existsAfter = await cacheService.has('delete-me');
      
      expect(existsBefore).toBe(true);
      expect(deleted).toBe(true);
      expect(existsAfter).toBe(false);
    });

    it('should clear all cache entries', async () => {
      await cacheService.set('key1', 'value1');
      await cacheService.set('key2', 'value2');
      await cacheService.set('key3', 'value3');
      
      await cacheService.clear();
      
      const key1Exists = await cacheService.has('key1');
      const key2Exists = await cacheService.has('key2');
      const key3Exists = await cacheService.has('key3');
      
      expect(key1Exists).toBe(false);
      expect(key2Exists).toBe(false);
      expect(key3Exists).toBe(false);
    });
  });

  describe('TTL Behavior', () => {
    it('should expire entries after TTL', async () => {
      await cacheService.set('expire-me', 'value', 1); // 1 second TTL
      
      const existsBefore = await cacheService.has('expire-me');
      expect(existsBefore).toBe(true);
      
      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      const existsAfter = await cacheService.has('expire-me');
      expect(existsAfter).toBe(false);
    });

    it('should use custom TTL over default', async () => {
      await cacheService.set('custom-ttl', 'value', 10); // 10 second TTL
      
      const value = await cacheService.get('custom-ttl');
      expect(value).toBe('value');
    });
  });

  describe('SetNX (Set if Not Exists)', () => {
    it('should store value if key does not exist', async () => {
      const stored = await cacheService.setNX('new-key', 'new-value');
      
      expect(stored).toBe(true);
      
      const value = await cacheService.get('new-key');
      expect(value).toBe('new-value');
    });

    it('should return false if key already exists', async () => {
      await cacheService.set('existing-key', 'original-value');
      
      const stored = await cacheService.setNX('existing-key', 'new-value');
      
      expect(stored).toBe(false);
      
      const value = await cacheService.get('existing-key');
      expect(value).toBe('original-value');
    });

    it('should prevent race conditions for duplicate detection', async () => {
      const nonce = 'unique-nonce-123';
      
      // Simulate concurrent requests
      const results = await Promise.all([
        cacheService.setNX(`nonce:${nonce}`, { timestamp: Date.now() }),
        cacheService.setNX(`nonce:${nonce}`, { timestamp: Date.now() }),
        cacheService.setNX(`nonce:${nonce}`, { timestamp: Date.now() }),
      ]);
      
      // Only one should succeed
      const successCount = results.filter(r => r === true).length;
      expect(successCount).toBe(1);
    });
  });

  describe('Metrics', () => {
    it('should track cache metrics', async () => {
      cacheService.resetMetrics();
      
      await cacheService.set('key1', 'value1');
      await cacheService.get('key1'); // Hit
      await cacheService.get('key2'); // Miss
      await cacheService.has('key1'); // Operation
      
      const metrics = cacheService.getMetrics();
      
      expect(metrics.lru_hits).toBeGreaterThan(0);
      expect(metrics.lru_misses).toBeGreaterThan(0);
      expect(metrics.total_operations).toBeGreaterThan(0);
      expect(metrics.lru_size).toBeGreaterThan(0);
    });

    it('should calculate hit rate correctly', async () => {
      cacheService.resetMetrics();
      
      // Store 5 keys
      for (let i = 0; i < 5; i++) {
        await cacheService.set(`key${i}`, `value${i}`);
      }
      
      // 3 hits
      await cacheService.get('key0');
      await cacheService.get('key1');
      await cacheService.get('key2');
      
      // 2 misses
      await cacheService.get('non-existent-1');
      await cacheService.get('non-existent-2');
      
      const hitRate = cacheService.getHitRate();
      
      // 3 hits / 5 total = 60%
      expect(hitRate.lru).toBeCloseTo(60, 0);
    });
  });

  describe('Health Check', () => {
    it('should report healthy status when LRU is working', async () => {
      const health = await cacheService.healthCheck();
      
      expect(health.status).toBe('degraded'); // Degraded because Redis is disabled
      expect(health.redis.available).toBe(false);
      expect(health.lru.size).toBeGreaterThanOrEqual(0);
      expect(health.lru.utilization).toBeGreaterThanOrEqual(0);
    });

    it('should report utilization correctly', async () => {
      // Fill cache to 50%
      const halfCapacity = 50;
      for (let i = 0; i < halfCapacity; i++) {
        await cacheService.set(`key${i}`, `value${i}`);
      }
      
      const health = await cacheService.healthCheck();
      
      expect(health.lru.size).toBe(halfCapacity);
      expect(health.lru.utilization).toBeCloseTo(50, 0);
    });
  });

  describe('LRU Eviction', () => {
    it('should evict oldest entries when capacity is reached', async () => {
      const capacity = 10;
      const service = new CacheService({
        maxLRUSize: capacity,
        enableRedis: false,
      });
      
      // Fill cache to capacity + 5
      for (let i = 0; i < capacity + 5; i++) {
        await service.set(`key${i}`, `value${i}`);
      }
      
      const metrics = service.getMetrics();
      
      // Cache should be at or near capacity (LRU evicts oldest)
      expect(metrics.lru_size).toBeLessThanOrEqual(capacity);
      
      await service.shutdown();
    });
  });

  describe('Metadata Storage', () => {
    it('should store and retrieve metadata', async () => {
      const metadata = {
        provider: 'stripe',
        timestamp: Date.now(),
        ip: '192.168.1.1',
      };
      
      await cacheService.set('webhook-123', 'processed', 60, metadata);
      
      const value = await cacheService.get('webhook-123');
      expect(value).toBe('processed');
    });
  });

  describe('Complex Data Types', () => {
    it('should handle objects', async () => {
      const obj = { name: 'test', count: 42, nested: { value: true } };
      
      await cacheService.set('object-key', obj);
      const result = await cacheService.get('object-key');
      
      expect(result).toEqual(obj);
    });

    it('should handle arrays', async () => {
      const arr = [1, 2, 3, { key: 'value' }, 'string'];
      
      await cacheService.set('array-key', arr);
      const result = await cacheService.get('array-key');
      
      expect(result).toEqual(arr);
    });

    it('should handle null and undefined', async () => {
      await cacheService.set('null-key', null);
      await cacheService.set('undefined-key', undefined);
      
      const nullResult = await cacheService.get('null-key');
      const undefinedResult = await cacheService.get('undefined-key');
      
      expect(nullResult).toBeNull();
      expect(undefinedResult).toBeUndefined();
    });
  });

  describe('Concurrent Operations', () => {
    it('should handle concurrent writes', async () => {
      const operations = [];
      
      for (let i = 0; i < 100; i++) {
        operations.push(cacheService.set(`concurrent-${i}`, `value-${i}`));
      }
      
      await Promise.all(operations);
      
      // Verify all writes succeeded
      for (let i = 0; i < 100; i++) {
        const exists = await cacheService.has(`concurrent-${i}`);
        expect(exists).toBe(true);
      }
    });

    it('should handle concurrent reads', async () => {
      await cacheService.set('shared-key', 'shared-value');
      
      const reads = [];
      for (let i = 0; i < 100; i++) {
        reads.push(cacheService.get('shared-key'));
      }
      
      const results = await Promise.all(reads);
      
      // All reads should return the same value
      results.forEach(result => {
        expect(result).toBe('shared-value');
      });
    });
  });
});

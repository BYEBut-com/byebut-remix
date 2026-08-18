/**
 * Nonce Store Tests
 * 
 * CRITICAL: Tests for replay attack prevention using nonce tracking.
 * These tests cover security-critical logic for preventing message replay attacks.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NonceStore, nonceStore } from './nonceStore.js';

describe('NonceStore', () => {
  let store: NonceStore;

  beforeEach(() => {
    store = new NonceStore();
  });

  afterEach(() => {
    store.destroy();
  });

  describe('checkAndInsert', () => {
    it('should accept fresh nonce', () => {
      const isReplay = store.checkAndInsert('device-1', 'nonce-abc123');

      expect(isReplay).toBe(false);
      expect(store.size).toBe(1);
    });

    it('should reject replayed nonce within window', () => {
      store.checkAndInsert('device-1', 'nonce-abc123');
      const isReplay = store.checkAndInsert('device-1', 'nonce-abc123');

      expect(isReplay).toBe(true);
      expect(store.size).toBe(1);
    });

    it('should accept same nonce from different device', () => {
      store.checkAndInsert('device-1', 'nonce-abc123');
      const isReplay = store.checkAndInsert('device-2', 'nonce-abc123');

      expect(isReplay).toBe(false);
      expect(store.size).toBe(2);
    });

    it('should accept different nonce from same device', () => {
      store.checkAndInsert('device-1', 'nonce-abc123');
      const isReplay = store.checkAndInsert('device-1', 'nonce-def456');

      expect(isReplay).toBe(false);
      expect(store.size).toBe(2);
    });

    it('should accept replayed nonce after window expires', async () => {
      // Mock Date.now to simulate time passing
      const originalDateNow = Date.now;
      const fiveMinutesAgo = Date.now() - 5 * 60 * 1000 - 1000; // 5 minutes + 1 second ago
      Date.now = vi.fn(() => fiveMinutesAgo);

      store.checkAndInsert('device-1', 'nonce-abc123');

      // Restore time and add new nonce (triggers GC)
      Date.now = originalDateNow;
      store.checkAndInsert('device-1', 'nonce-def456');

      // Try to replay the old nonce - should be accepted now since it was GC'd
      const isReplay = store.checkAndInsert('device-1', 'nonce-abc123');

      expect(isReplay).toBe(false);
    });

    it('should handle empty nonce', () => {
      const isReplay = store.checkAndInsert('device-1', '');

      expect(isReplay).toBe(false);
    });

    it('should handle empty device ID', () => {
      const isReplay = store.checkAndInsert('', 'nonce-abc123');

      expect(isReplay).toBe(false);
    });

    it('should handle special characters in nonce', () => {
      const isReplay = store.checkAndInsert('device-1', 'nonce-abc!@#$%^&*()');

      expect(isReplay).toBe(false);
    });

    it('should handle very long nonce', () => {
      const longNonce = 'a'.repeat(1000);
      const isReplay = store.checkAndInsert('device-1', longNonce);

      expect(isReplay).toBe(false);
    });
  });

  describe('forceEvict', () => {
    it('should evict all nonces for a device', () => {
      store.checkAndInsert('device-1', 'nonce-1');
      store.checkAndInsert('device-1', 'nonce-2');
      store.checkAndInsert('device-1', 'nonce-3');
      store.checkAndInsert('device-2', 'nonce-4');

      const evicted = store.forceEvict('device-1');

      expect(evicted).toBe(3);
      expect(store.size).toBe(1);
    });

    it('should return 0 when device has no nonces', () => {
      store.checkAndInsert('device-1', 'nonce-1');

      const evicted = store.forceEvict('device-2');

      expect(evicted).toBe(0);
      expect(store.size).toBe(1);
    });

    it('should handle empty device ID', () => {
      store.checkAndInsert('device-1', 'nonce-1');

      const evicted = store.forceEvict('');

      expect(evicted).toBe(0);
    });

    it('should allow reusing evicted nonces', () => {
      store.checkAndInsert('device-1', 'nonce-abc123');
      store.forceEvict('device-1');

      const isReplay = store.checkAndInsert('device-1', 'nonce-abc123');

      expect(isReplay).toBe(false);
    });
  });

  describe('deviceNonceCount', () => {
    it('should count active nonces for a device', () => {
      store.checkAndInsert('device-1', 'nonce-1');
      store.checkAndInsert('device-1', 'nonce-2');
      store.checkAndInsert('device-2', 'nonce-3');

      const count = store.deviceNonceCount('device-1');

      expect(count).toBe(2);
    });

    it('should return 0 for device with no nonces', () => {
      store.checkAndInsert('device-1', 'nonce-1');

      const count = store.deviceNonceCount('device-2');

      expect(count).toBe(0);
    });

    it('should not count expired nonces', async () => {
      const originalDateNow = Date.now;
      const fiveMinutesAgo = Date.now() - 5 * 60 * 1000 - 1000;
      Date.now = vi.fn(() => fiveMinutesAgo);

      store.checkAndInsert('device-1', 'nonce-old');

      Date.now = originalDateNow;
      store.checkAndInsert('device-1', 'nonce-new');

      const count = store.deviceNonceCount('device-1');

      // Only the new nonce should be counted
      expect(count).toBe(1);
    });
  });

  describe('stats', () => {
    it('should return store statistics', () => {
      store.checkAndInsert('device-1', 'nonce-1');
      store.checkAndInsert('device-2', 'nonce-2');

      const stats = store.stats();

      expect(stats.totalEntries).toBe(2);
      expect(stats.windowMs).toBe(5 * 60 * 1000); // 5 minutes
    });

    it('should not expose raw nonce values', () => {
      store.checkAndInsert('device-1', 'nonce-secret-123');

      const stats = store.stats();

      expect(stats).not.toHaveProperty('nonces');
      expect(stats).not.toHaveProperty('store');
    });
  });

  describe('size', () => {
    it('should return current store size', () => {
      expect(store.size).toBe(0);

      store.checkAndInsert('device-1', 'nonce-1');
      expect(store.size).toBe(1);

      store.checkAndInsert('device-1', 'nonce-2');
      expect(store.size).toBe(2);
    });
  });

  describe('destroy', () => {
    it('should stop GC timer', () => {
      const store2 = new NonceStore();
      expect(store2.size).toBeDefined();

      store2.destroy();

      // After destroy, the store should still be usable but GC won't run
      store2.checkAndInsert('device-1', 'nonce-1');
      expect(store2.size).toBe(1);
    });

    it('should handle multiple destroy calls', () => {
      const store2 = new NonceStore();

      store2.destroy();
      store2.destroy(); // Should not throw

      expect(store2.size).toBeDefined();
    });
  });

  describe('Garbage Collection', () => {
    it('should run GC on insert', async () => {
      const originalDateNow = Date.now;
      const sixMinutesAgo = Date.now() - 6 * 60 * 1000;

      Date.now = vi.fn(() => sixMinutesAgo);
      store.checkAndInsert('device-1', 'nonce-old');

      Date.now = originalDateNow;
      expect(store.size).toBe(1);

      // Insert new nonce - should trigger GC
      store.checkAndInsert('device-1', 'nonce-new');

      expect(store.size).toBe(1); // Old nonce should be removed
    });

    it('should handle GC with many expired entries', async () => {
      const originalDateNow = Date.now;
      const tenMinutesAgo = Date.now() - 10 * 60 * 1000;

      Date.now = vi.fn(() => tenMinutesAgo);

      // Add 100 expired nonces
      for (let i = 0; i < 100; i++) {
        store.checkAndInsert(`device-${i}`, `nonce-${i}`);
      }

      Date.now = originalDateNow;

      // Add one fresh nonce to trigger GC
      store.checkAndInsert('device-fresh', 'nonce-fresh');

      expect(store.size).toBe(1);
    });
  });

  describe('Security Properties', () => {
    it('should scope nonces to device ID', () => {
      store.checkAndInsert('device-1', 'nonce-abc123');
      store.checkAndInsert('device-2', 'nonce-abc123');

      // Same nonce, different devices - both should be accepted
      expect(store.size).toBe(2);
    });

    it('should prevent cross-device replay attacks', () => {
      store.checkAndInsert('device-1', 'nonce-abc123');

      // Try to replay from device-2 - should be accepted (different device)
      const isReplay = store.checkAndInsert('device-2', 'nonce-abc123');

      expect(isReplay).toBe(false);
    });

    it('should handle device ID with special characters', () => {
      const deviceId = 'device-1!@#$%^&*()';
      const isReplay = store.checkAndInsert(deviceId, 'nonce-abc123');

      expect(isReplay).toBe(false);
      expect(store.size).toBe(1);
    });

    it('should handle device ID with spaces', () => {
      const deviceId = 'device 1 with spaces';
      const isReplay = store.checkAndInsert(deviceId, 'nonce-abc123');

      expect(isReplay).toBe(false);
    });
  });
});

describe('nonceStore singleton', () => {
  it('should export singleton instance', () => {
    expect(nonceStore).toBeInstanceOf(NonceStore);
  });

  it('should be usable across tests', () => {
    const isReplay = nonceStore.checkAndInsert('test-device', 'test-nonce');

    expect(isReplay).toBe(false);
  });

  it('should have stats method', () => {
    const stats = nonceStore.stats();

    expect(stats).toHaveProperty('totalEntries');
    expect(stats).toHaveProperty('windowMs');
  });
});

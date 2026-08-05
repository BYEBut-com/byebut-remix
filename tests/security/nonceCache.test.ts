/**
 * Unit Tests - Nonce Cache (Replay Attack Prevention)
 * 
 * Tests LRU cache behavior for webhook nonces
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  storeNonce,
  hasNonce,
  getNonce,
  clearCache,
  getCacheStats,
  resetMetrics,
} from '../../server/utils/nonceCache.js';

describe('Nonce Cache', () => {
  beforeEach(() => {
    clearCache();
    resetMetrics();
  });

  it('should store and retrieve nonces', () => {
    const stored = storeNonce('test-provider', 'nonce-123', { test: true });
    expect(stored).toBe(true);

    const exists = hasNonce('test-provider', 'nonce-123');
    expect(exists).toBe(true);
  });

  it('should detect duplicate nonces', () => {
    const first = storeNonce('test-provider', 'nonce-123', {});
    expect(first).toBe(true);

    const second = storeNonce('test-provider', 'nonce-123', {});
    expect(second).toBe(false); // Duplicate
  });

  it('should retrieve nonce with metadata', () => {
    const metadata = { timestamp: Date.now(), test: true };
    storeNonce('test-provider', 'nonce-456', metadata);

    const retrieved = getNonce('test-provider', 'nonce-456');
    expect(retrieved).toBeDefined();
    expect(retrieved?.provider).toBe('test-provider');
    expect(retrieved?.metadata).toEqual(metadata);
  });

  it('should return undefined for non-existent nonces', () => {
    const nonce = getNonce('test-provider', 'non-existent');
    expect(nonce).toBeUndefined();
  });

  it('should track cache statistics', () => {
    // Store nonces
    storeNonce('provider1', 'nonce1', {});
    storeNonce('provider1', 'nonce2', {});
    storeNonce('provider1', 'nonce1', {}); // Duplicate

    // Check nonces
    hasNonce('provider1', 'nonce1'); // Hit
    hasNonce('provider1', 'nonce-missing'); // Miss

    const stats = getCacheStats();
    expect(stats.size).toBe(2); // Only 2 unique nonces
    expect(stats.metrics.sets).toBe(2);
    expect(stats.metrics.duplicates).toBe(1);
    expect(stats.metrics.hits).toBeGreaterThan(0);
    expect(stats.metrics.misses).toBeGreaterThan(0);
  });

  it('should calculate hit rate correctly', () => {
    storeNonce('provider', 'nonce1', {});
    storeNonce('provider', 'nonce2', {});

    // Generate hits and misses
    hasNonce('provider', 'nonce1'); // Hit
    hasNonce('provider', 'nonce1'); // Hit
    hasNonce('provider', 'missing'); // Miss

    const stats = getCacheStats();
    expect(stats.hitRate).toBeGreaterThan(0);
    expect(stats.hitRate).toBeLessThanOrEqual(100);
  });

  it('should calculate duplicate rate correctly', () => {
    storeNonce('provider', 'nonce1', {});
    storeNonce('provider', 'nonce1', {}); // Duplicate
    storeNonce('provider', 'nonce2', {});
    storeNonce('provider', 'nonce2', {}); // Duplicate

    const stats = getCacheStats();
    expect(stats.duplicateRate).toBeGreaterThan(0);
    expect(stats.metrics.duplicates).toBe(2);
  });

  it('should clear cache completely', () => {
    storeNonce('provider', 'nonce1', {});
    storeNonce('provider', 'nonce2', {});
    storeNonce('provider', 'nonce3', {});

    const statsBefore = getCacheStats();
    expect(statsBefore.size).toBe(3);

    clearCache();

    const statsAfter = getCacheStats();
    expect(statsAfter.size).toBe(0);
  });

  it('should handle multiple providers independently', () => {
    storeNonce('provider1', 'nonce1', {});
    storeNonce('provider2', 'nonce1', {}); // Same nonce, different provider

    expect(hasNonce('provider1', 'nonce1')).toBe(true);
    expect(hasNonce('provider2', 'nonce1')).toBe(true);
    expect(hasNonce('provider1', 'nonce2')).toBe(false);
  });

  it('should handle high volume of nonces', () => {
    const nonces = Array.from({ length: 1000 }, (_, i) => `nonce-${i}`);

    for (const nonce of nonces) {
      const stored = storeNonce('bulk-provider', nonce, { index: nonce });
      expect(stored).toBe(true);
    }

    const stats = getCacheStats();
    expect(stats.size).toBe(1000);
    expect(stats.metrics.sets).toBe(1000);
  });
});

describe('Nonce Cache - Edge Cases', () => {
  beforeEach(() => {
    clearCache();
    resetMetrics();
  });

  it('should handle empty nonces', () => {
    const stored = storeNonce('provider', '', {});
    expect(stored).toBe(true);

    const exists = hasNonce('provider', '');
    expect(exists).toBe(true);
  });

  it('should handle special characters in nonces', () => {
    const specialNonces = [
      'nonce-with-dash',
      'nonce:with:colon',
      'nonce.with.dot',
      'nonce_with_underscore',
      'nonce@with@at',
    ];

    for (const nonce of specialNonces) {
      const stored = storeNonce('provider', nonce, {});
      expect(stored).toBe(true);
      expect(hasNonce('provider', nonce)).toBe(true);
    }
  });

  it('should handle very long nonces', () => {
    const longNonce = 'a'.repeat(1000);
    const stored = storeNonce('provider', longNonce, {});
    expect(stored).toBe(true);
    expect(hasNonce('provider', longNonce)).toBe(true);
  });
});

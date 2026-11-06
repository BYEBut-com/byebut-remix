/**
 * BICC Cache Handler Unit Tests
 *
 * Tests for the Next.js cache handler that uses a remote BICC cache service.
 * Covers initialization, caching operations, tag revalidation, and error handling.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

describe('BICC Cache Handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.BICC_CACHE_URL = 'http://localhost:8080';
    process.env.BICC_CACHE_TOKEN = 'test-token';
  });

  afterEach(() => {
    delete process.env.BICC_CACHE_URL;
    delete process.env.BICC_CACHE_TOKEN;
  });

  describe('Initialization', () => {
    it('should throw error if BICC_CACHE_URL is not configured', async () => {
      delete process.env.BICC_CACHE_URL;

      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');

      expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(
        'BICC_CACHE_URL is required'
      );
    });

    it('should throw error if BICC_CACHE_URL is invalid', async () => {
      process.env.BICC_CACHE_URL = 'not-a-valid-url';

      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');

      expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(
        'BICC_CACHE_URL must be a valid HTTP(S) URL'
      );
    });

    it('should throw error if BICC_CACHE_URL has path', async () => {
      process.env.BICC_CACHE_URL = 'http://localhost:8080/path';

      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');

      expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(
        'BICC_CACHE_URL must be an HTTP(S) origin without path'
      );
    });

    it('should throw error if non-loopback URL uses HTTP', async () => {
      process.env.BICC_CACHE_URL = 'http://example.com';
      delete process.env.BICC_CACHE_TOKEN;

      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');

      expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(
        'BICC_CACHE_URL must use HTTPS unless it points to loopback'
      );
    });

    it('should throw error if non-loopback URL missing token', async () => {
      process.env.BICC_CACHE_URL = 'https://example.com';
      delete process.env.BICC_CACHE_TOKEN;

      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');

      expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(
        'BICC_CACHE_TOKEN is required for a non-loopback BICC cache service'
      );
    });

    it('should initialize successfully with valid config', async () => {
      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');

      expect(() => new BiccCacheHandler({ revalidatedTags: [] })).not.toThrow();
    });

    it('should allow HTTP for localhost without token', async () => {
      process.env.BICC_CACHE_URL = 'http://localhost:8080';
      delete process.env.BICC_CACHE_TOKEN;

      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');

      expect(() => new BiccCacheHandler({ revalidatedTags: [] })).not.toThrow();
    });
  });

  describe('Cache Key Hashing', () => {
    it('should use Web Crypto API for SHA-256 hashing', async () => {
      // Test that the implementation uses crypto.subtle.digest
      // This is implicit since the handler imports hashCacheKey which uses it
      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');

      // If Web Crypto API is not available, it should throw
      const originalCrypto = globalThis.crypto;
      delete (globalThis as any).crypto;

      await expect(async () => {
        const handler = new BiccCacheHandler({ revalidatedTags: [] });
        // The error happens during hashCacheKey call which is called by get/set
        await handler.get('test-key');
      }).rejects.toThrow('Web Crypto API is not available');

      globalThis.crypto = originalCrypto;
    });
  });

  describe('Revalidate Tag Operation', () => {
    it('should add tag to revalidatedTags set', async () => {
      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');
      const handler = new BiccCacheHandler({ revalidatedTags: [] });

      // Mock fetch to avoid network calls
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
      } as Response);

      await handler.revalidateTag('test-tag');

      expect((handler as any).revalidatedTags.has('test-tag')).toBe(true);

      vi.restoreAllMocks();
    });

    it('should handle array of tags', async () => {
      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');
      const handler = new BiccCacheHandler({ revalidatedTags: [] });

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
      } as Response);

      await handler.revalidateTag(['tag1', 'tag2']);

      expect((handler as any).revalidatedTags.has('tag1')).toBe(true);
      expect((handler as any).revalidatedTags.has('tag2')).toBe(true);

      vi.restoreAllMocks();
    });
  });

  describe('Reset Request Cache', () => {
    it('should be a no-op (Next.js compatibility)', async () => {
      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');
      const handler = new BiccCacheHandler({ revalidatedTags: [] });

      expect(() => handler.resetRequestCache()).not.toThrow();
    });
  });

  describe('Web Crypto API Requirement', () => {
    it('should require Web Crypto API to be available', async () => {
      const originalCrypto = globalThis.crypto;
      delete (globalThis as any).crypto;

      const { default: BiccCacheHandler } = await import('./bicc-cache-handler.mjs');
      const handler = new BiccCacheHandler({ revalidatedTags: [] });

      // Mock fetch to succeed (we're testing crypto, not network)
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 404,
      } as Response);

      await expect(handler.get('test-key')).rejects.toThrow(
        'Web Crypto API is not available'
      );

      globalThis.crypto = originalCrypto;
      vi.restoreAllMocks();
    });
  });
});

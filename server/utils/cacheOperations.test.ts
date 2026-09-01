/**
 * Cache Operations Tests
 * 
 * Tests for specialized cache operations (nonce, checksum, DPA, public keys)
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  storeWebhookNonce,
  hasWebhookNonce,
  deleteWebhookNonce,
  cacheChecksum,
  getCachedChecksum,
  invalidateChecksum,
  cacheDPAStatus,
  getCachedDPAStatus,
  invalidateDPACache,
  cachePublicKey,
  getCachedPublicKey,
  invalidatePublicKey,
  clearAllCache,
} from './cacheOperations.js';
import { initializeCacheService, shutdownCacheService } from './cacheService.js';

describe('Cache Operations', () => {
  beforeEach(async () => {
    // Initialize cache service with Redis disabled for tests
    await initializeCacheService({
      enableRedis: false,
      maxLRUSize: 100,
      defaultTTL: 5000,
    });
  });

  afterEach(async () => {
    await clearAllCache();
    await shutdownCacheService();
  });

  describe('Webhook Nonce Operations', () => {
    it('should store fresh nonce successfully', async () => {
      const stored = await storeWebhookNonce('stripe', 'nonce-123');
      expect(stored).toBe(true);
    });

    it('should reject duplicate nonce', async () => {
      const nonce = 'unique-nonce-456';
      
      const firstStore = await storeWebhookNonce('stripe', nonce);
      const secondStore = await storeWebhookNonce('stripe', nonce);
      
      expect(firstStore).toBe(true);
      expect(secondStore).toBe(false);
    });

    it('should check if nonce exists', async () => {
      await storeWebhookNonce('mercadopago', 'nonce-789');
      
      const exists = await hasWebhookNonce('mercadopago', 'nonce-789');
      const notExists = await hasWebhookNonce('mercadopago', 'different-nonce');
      
      expect(exists).toBe(true);
      expect(notExists).toBe(false);
    });

    it('should delete nonce', async () => {
      await storeWebhookNonce('stripe', 'nonce-to-delete');
      
      const existsBefore = await hasWebhookNonce('stripe', 'nonce-to-delete');
      const deleted = await deleteWebhookNonce('stripe', 'nonce-to-delete');
      const existsAfter = await hasWebhookNonce('stripe', 'nonce-to-delete');
      
      expect(existsBefore).toBe(true);
      expect(deleted).toBe(true);
      expect(existsAfter).toBe(false);
    });

    it('should isolate nonces by provider', async () => {
      await storeWebhookNonce('stripe', 'shared-nonce');
      await storeWebhookNonce('mercadopago', 'shared-nonce');
      
      const stripeExists = await hasWebhookNonce('stripe', 'shared-nonce');
      const mercadopagoExists = await hasWebhookNonce('mercadopago', 'shared-nonce');
      
      expect(stripeExists).toBe(true);
      expect(mercadopagoExists).toBe(true);
    });

    it('should expire nonce after TTL', async () => {
      await storeWebhookNonce('stripe', 'expire-nonce', 1); // 1 second TTL
      
      const existsBefore = await hasWebhookNonce('stripe', 'expire-nonce');
      expect(existsBefore).toBe(true);
      
      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      const existsAfter = await hasWebhookNonce('stripe', 'expire-nonce');
      expect(existsAfter).toBe(false);
    });
  });

  describe('Checksum Caching Operations', () => {
    it('should cache and retrieve checksum', async () => {
      const checksum = 'a1b2c3d4e5f6';
      
      await cacheChecksum('windows', 'x64', '1.0.0', checksum);
      
      const cached = await getCachedChecksum('windows', 'x64', '1.0.0');
      
      expect(cached).not.toBeNull();
      expect(cached?.checksum).toBe(checksum);
      expect(cached?.platform).toBe('windows');
      expect(cached?.architecture).toBe('x64');
      expect(cached?.version).toBe('1.0.0');
    });

    it('should return null for non-existent checksum', async () => {
      const cached = await getCachedChecksum('linux', 'arm64', '2.0.0');
      expect(cached).toBeNull();
    });

    it('should cache checksum with file size', async () => {
      const checksum = 'sha256hash';
      const fileSize = 1024 * 1024; // 1MB
      
      await cacheChecksum('macos', 'arm64', '1.5.0', checksum, 86400, fileSize);
      
      const cached = await getCachedChecksum('macos', 'arm64', '1.5.0');
      
      expect(cached?.file_size).toBe(fileSize);
    });

    it('should invalidate checksum cache', async () => {
      await cacheChecksum('windows', 'x64', '1.0.0', 'old-checksum');
      
      const existsBefore = await getCachedChecksum('windows', 'x64', '1.0.0');
      expect(existsBefore).not.toBeNull();
      
      const invalidated = await invalidateChecksum('windows', 'x64', '1.0.0');
      expect(invalidated).toBe(true);
      
      const existsAfter = await getCachedChecksum('windows', 'x64', '1.0.0');
      expect(existsAfter).toBeNull();
    });

    it('should handle multiple platform versions', async () => {
      await cacheChecksum('windows', 'x64', '1.0.0', 'hash-1.0.0');
      await cacheChecksum('windows', 'x64', '1.1.0', 'hash-1.1.0');
      await cacheChecksum('windows', 'x64', '2.0.0', 'hash-2.0.0');
      
      const v1 = await getCachedChecksum('windows', 'x64', '1.0.0');
      const v2 = await getCachedChecksum('windows', 'x64', '1.1.0');
      const v3 = await getCachedChecksum('windows', 'x64', '2.0.0');
      
      expect(v1?.checksum).toBe('hash-1.0.0');
      expect(v2?.checksum).toBe('hash-1.1.0');
      expect(v3?.checksum).toBe('hash-2.0.0');
    });
  });

  describe('DPA Provider Status Operations', () => {
    it('should cache and retrieve DPA status', async () => {
      const status = {
        name: 'SendGrid',
        status: 'signed' as const,
        dpa_signed_at: '2024-01-01T00:00:00Z',
        dpa_expires_at: '2025-01-01T00:00:00Z',
        dpa_version: 'v2.1',
        dpa_document_url: 'https://example.com/dpa.pdf',
      };
      
      await cacheDPAStatus('sendgrid', status);
      
      const cached = await getCachedDPAStatus('sendgrid');
      
      expect(cached).not.toBeNull();
      expect(cached?.name).toBe('SendGrid');
      expect(cached?.status).toBe('signed');
      expect(cached?.dpa_version).toBe('v2.1');
    });

    it('should handle different DPA statuses', async () => {
      await cacheDPAStatus('provider-signed', {
        name: 'Provider Signed',
        status: 'signed',
        dpa_signed_at: '2024-01-01',
        dpa_expires_at: '2025-01-01',
        dpa_version: 'v1.0',
        dpa_document_url: null,
      });
      
      await cacheDPAStatus('provider-expired', {
        name: 'Provider Expired',
        status: 'expired',
        dpa_signed_at: '2023-01-01',
        dpa_expires_at: '2024-01-01',
        dpa_version: 'v1.0',
        dpa_document_url: null,
      });
      
      await cacheDPAStatus('provider-unsigned', {
        name: 'Provider Unsigned',
        status: 'unsigned',
        dpa_signed_at: null,
        dpa_expires_at: null,
        dpa_version: null,
        dpa_document_url: null,
      });
      
      const signed = await getCachedDPAStatus('provider-signed');
      const expired = await getCachedDPAStatus('provider-expired');
      const unsigned = await getCachedDPAStatus('provider-unsigned');
      
      expect(signed?.status).toBe('signed');
      expect(expired?.status).toBe('expired');
      expect(unsigned?.status).toBe('unsigned');
    });

    it('should invalidate DPA cache', async () => {
      await cacheDPAStatus('cloudflare', {
        name: 'Cloudflare',
        status: 'signed',
        dpa_signed_at: '2024-01-01',
        dpa_expires_at: '2025-01-01',
        dpa_version: 'v1.0',
        dpa_document_url: null,
      });
      
      const existsBefore = await getCachedDPAStatus('cloudflare');
      expect(existsBefore).not.toBeNull();
      
      const invalidated = await invalidateDPACache('cloudflare');
      expect(invalidated).toBe(true);
      
      const existsAfter = await getCachedDPAStatus('cloudflare');
      expect(existsAfter).toBeNull();
    });

    it('should return null for non-existent provider', async () => {
      const cached = await getCachedDPAStatus('non-existent-provider');
      expect(cached).toBeNull();
    });
  });

  describe('Ed25519 Public Key Operations', () => {
    it('should cache and retrieve public key', async () => {
      const publicKey = 'ed25519_public_key_base64_encoded';
      const deviceId = 'device-123';
      
      await cachePublicKey(deviceId, publicKey);
      
      const cached = await getCachedPublicKey(deviceId);
      
      expect(cached).not.toBeNull();
      expect(cached?.public_key).toBe(publicKey);
      expect(cached?.device_id).toBe(deviceId);
    });

    it('should invalidate public key cache', async () => {
      const deviceId = 'device-456';
      
      await cachePublicKey(deviceId, 'old-public-key');
      
      const existsBefore = await getCachedPublicKey(deviceId);
      expect(existsBefore).not.toBeNull();
      
      const invalidated = await invalidatePublicKey(deviceId);
      expect(invalidated).toBe(true);
      
      const existsAfter = await getCachedPublicKey(deviceId);
      expect(existsAfter).toBeNull();
    });

    it('should handle multiple devices', async () => {
      await cachePublicKey('device-1', 'key-1');
      await cachePublicKey('device-2', 'key-2');
      await cachePublicKey('device-3', 'key-3');
      
      const key1 = await getCachedPublicKey('device-1');
      const key2 = await getCachedPublicKey('device-2');
      const key3 = await getCachedPublicKey('device-3');
      
      expect(key1?.public_key).toBe('key-1');
      expect(key2?.public_key).toBe('key-2');
      expect(key3?.public_key).toBe('key-3');
    });

    it('should return null for non-existent device', async () => {
      const cached = await getCachedPublicKey('non-existent-device');
      expect(cached).toBeNull();
    });
  });

  describe('Integration Tests', () => {
    it('should handle mixed operations concurrently', async () => {
      const operations = [
        storeWebhookNonce('stripe', 'nonce-1'),
        cacheChecksum('windows', 'x64', '1.0.0', 'hash-1'),
        cacheDPAStatus('provider-1', {
          name: 'Provider 1',
          status: 'signed',
          dpa_signed_at: '2024-01-01',
          dpa_expires_at: '2025-01-01',
          dpa_version: 'v1.0',
          dpa_document_url: null,
        }),
        cachePublicKey('device-1', 'pubkey-1'),
      ];
      
      await Promise.all(operations);
      
      const [nonce, checksum, dpa, pubkey] = await Promise.all([
        hasWebhookNonce('stripe', 'nonce-1'),
        getCachedChecksum('windows', 'x64', '1.0.0'),
        getCachedDPAStatus('provider-1'),
        getCachedPublicKey('device-1'),
      ]);
      
      expect(nonce).toBe(true);
      expect(checksum).not.toBeNull();
      expect(dpa).not.toBeNull();
      expect(pubkey).not.toBeNull();
    });

    it('should clear all cache types', async () => {
      // Store different cache types
      await storeWebhookNonce('stripe', 'nonce-clear');
      await cacheChecksum('windows', 'x64', '1.0.0', 'hash-clear');
      await cacheDPAStatus('provider-clear', {
        name: 'Provider Clear',
        status: 'signed',
        dpa_signed_at: '2024-01-01',
        dpa_expires_at: '2025-01-01',
        dpa_version: 'v1.0',
        dpa_document_url: null,
      });
      
      await clearAllCache();
      
      const nonce = await hasWebhookNonce('stripe', 'nonce-clear');
      const checksum = await getCachedChecksum('windows', 'x64', '1.0.0');
      const dpa = await getCachedDPAStatus('provider-clear');
      
      expect(nonce).toBe(false);
      expect(checksum).toBeNull();
      expect(dpa).toBeNull();
    });
  });
});

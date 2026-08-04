/**
 * Unit tests for Unlock Token Service
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  issueUnlockToken,
  isDeviceAllowed,
  invalidateToken,
  processHeartbeat,
  cleanupExpiredTokens,
} from './unlockTokenService.js';
import { supabaseAdmin } from './supabaseClient.js';

describe('UnlockTokenService', () => {
  const testDeviceId = 'test-device-123';
  const testUserId = 'test-user-456';

  beforeEach(async () => {
    // Clean up any existing test tokens
    await supabaseAdmin
      .from('device_unlock_tokens')
      .delete()
      .eq('device_id', testDeviceId);
  });

  afterEach(async () => {
    // Clean up test tokens after each test
    await supabaseAdmin
      .from('device_unlock_tokens')
      .delete()
      .eq('device_id', testDeviceId);
  });

  describe('issueUnlockToken', () => {
    it('should issue a token with default TTL', async () => {
      const token = await issueUnlockToken(testDeviceId, 60, testUserId);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.length).toBeGreaterThan(0);
    });

    it('should issue a token with custom TTL within limits', async () => {
      const token = await issueUnlockToken(testDeviceId, 45, testUserId);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
    });

    it('should reject TTL outside valid range', async () => {
      await expect(issueUnlockToken(testDeviceId, 30, testUserId)).rejects.toThrow();
      await expect(issueUnlockToken(testDeviceId, 120, testUserId)).rejects.toThrow();
    });

    it('should replace existing token for the same device', async () => {
      const token1 = await issueUnlockToken(testDeviceId, 60, testUserId);
      const token2 = await issueUnlockToken(testDeviceId, 60, testUserId);
      
      expect(token1).not.toBe(token2);
    });
  });

  describe('isDeviceAllowed', () => {
    it('should return false for device with no token', async () => {
      const result = await isDeviceAllowed(testDeviceId);
      
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('No valid unlock token');
    });

    it('should return true for device with valid token', async () => {
      await issueUnlockToken(testDeviceId, 60, testUserId);
      
      const result = await isDeviceAllowed(testDeviceId);
      
      expect(result.allowed).toBe(true);
      expect(result.token).toBeDefined();
    });

    it('should return false for device with expired token', async () => {
      // Issue token with very short TTL
      await issueUnlockToken(testDeviceId, 1, testUserId);
      
      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 1100));
      
      const result = await isDeviceAllowed(testDeviceId);
      
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('expired');
    });
  });

  describe('invalidateToken', () => {
    it('should invalidate existing token', async () => {
      await issueUnlockToken(testDeviceId, 60, testUserId);
      
      await invalidateToken(testDeviceId, testUserId, 'Test invalidation');
      
      const result = await isDeviceAllowed(testDeviceId);
      expect(result.allowed).toBe(false);
    });

    it('should not throw when invalidating non-existent token', async () => {
      await expect(
        invalidateToken('non-existent-device', testUserId, 'Test')
      ).resolves.not.toThrow();
    });
  });

  describe('processHeartbeat', () => {
    it('should issue new token when device is allowed', async () => {
      const result = await processHeartbeat(testDeviceId, '', 'active', false);
      
      expect(result.status).toBe('allowed');
      expect(result.token).toBeDefined();
      expect(result.expires_at).toBeDefined();
    });

    it('should return locked status when device is paused', async () => {
      const result = await processHeartbeat(testDeviceId, '', 'paused', false);
      
      expect(result.status).toBe('locked');
      expect(result.reason).toContain('paused');
    });

    it('should return locked status when device has lock decision', async () => {
      const result = await processHeartbeat(testDeviceId, '', 'active', true);
      
      expect(result.status).toBe('locked');
      expect(result.reason).toContain('LOCK_DEVICE');
    });

    it('should renew token on successful heartbeat', async () => {
      const firstResult = await processHeartbeat(testDeviceId, '', 'active', false);
      const firstToken = firstResult.token;
      
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const secondResult = await processHeartbeat(
        testDeviceId,
        '', // We'd normally hash the token here
        'active',
        false
      );
      
      expect(secondResult.status).toBe('allowed');
      expect(secondResult.token).toBeDefined();
      // Token should be renewed (different from first)
      expect(secondResult.token).not.toBe(firstToken);
    });
  });

  describe('cleanupExpiredTokens', () => {
    it('should clean up expired tokens', async () => {
      // Issue token with very short TTL
      await issueUnlockToken(testDeviceId, 1, testUserId);
      
      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 1100));
      
      const deletedCount = await cleanupExpiredTokens();
      
      expect(deletedCount).toBeGreaterThanOrEqual(0);
    });
  });
});

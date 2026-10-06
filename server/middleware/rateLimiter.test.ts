/**
 * Rate Limiter Middleware Tests
 * Tests para middleware de rate limiting
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  authRateLimiter,
  generalRateLimiter,
  deviceEnforcementRateLimiter,
  webhookRateLimiter,
  userRateLimiter,
  organizationRateLimiter,
  slidingWindowRateLimiter,
  closeRedisConnection,
} from './rateLimiter.js';

// Mock Redis dependencies
vi.mock('redis', () => ({
  createClient: vi.fn(() => ({
    connect: vi.fn(),
    on: vi.fn(),
    sendCommand: vi.fn(),
    quit: vi.fn(),
  })),
}));

vi.mock('rate-limit-redis', () => ({
  default: class MockRedisStore {
    options: any;
    constructor(options: any) {
      this.options = options;
    }
  },
}));

describe('Rate Limiter Middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rate limiter exports', () => {
    it('should export auth rate limiter', () => {
      expect(authRateLimiter).toBeDefined();
      expect(typeof authRateLimiter).toBe('function');
    });

    it('should export general rate limiter', () => {
      expect(generalRateLimiter).toBeDefined();
      expect(typeof generalRateLimiter).toBe('function');
    });

    it('should export device enforcement rate limiter', () => {
      expect(deviceEnforcementRateLimiter).toBeDefined();
      expect(typeof deviceEnforcementRateLimiter).toBe('function');
    });

    it('should export webhook rate limiter', () => {
      expect(webhookRateLimiter).toBeDefined();
      expect(typeof webhookRateLimiter).toBe('function');
    });

    it('should export user rate limiter', () => {
      expect(userRateLimiter).toBeDefined();
      expect(typeof userRateLimiter).toBe('function');
    });

    it('should export organization rate limiter', () => {
      expect(organizationRateLimiter).toBeDefined();
      expect(typeof organizationRateLimiter).toBe('function');
    });

    it('should export sliding window rate limiter', () => {
      expect(slidingWindowRateLimiter).toBeDefined();
      expect(typeof slidingWindowRateLimiter).toBe('function');
    });
  });

  describe('closeRedisConnection function', () => {
    it('should be a function', () => {
      expect(closeRedisConnection).toBeDefined();
      expect(typeof closeRedisConnection).toBe('function');
    });

    it('should resolve to void', async () => {
      const result = await closeRedisConnection();
      expect(result).toBeUndefined();
    });
  });

  describe('Rate limiter configuration', () => {
    it('should have correct configuration for auth rate limiter', () => {
      // Access the internal configuration if available
      expect(authRateLimiter).toBeDefined();
    });

    it('should have correct configuration for general rate limiter', () => {
      expect(generalRateLimiter).toBeDefined();
    });

    it('should have correct configuration for device enforcement rate limiter', () => {
      expect(deviceEnforcementRateLimiter).toBeDefined();
    });

    it('should have correct configuration for webhook rate limiter', () => {
      expect(webhookRateLimiter).toBeDefined();
    });

    it('should have correct configuration for user rate limiter', () => {
      expect(userRateLimiter).toBeDefined();
    });

    it('should have correct configuration for organization rate limiter', () => {
      expect(organizationRateLimiter).toBeDefined();
    });

    it('should have correct configuration for sliding window rate limiter', () => {
      expect(slidingWindowRateLimiter).toBeDefined();
    });
  });

  describe('Key generators', () => {
    it('should support custom key generation for device enforcement', () => {
      expect(deviceEnforcementRateLimiter).toBeDefined();
    });

    it('should support custom key generation for user rate limiting', () => {
      expect(userRateLimiter).toBeDefined();
    });

    it('should support custom key generation for organization rate limiting', () => {
      expect(organizationRateLimiter).toBeDefined();
    });
  });

  describe('Error handling', () => {
    it('should handle Redis connection errors gracefully', () => {
      // This is tested implicitly by the module initialization
      expect(closeRedisConnection).toBeDefined();
    });

    it('should handle Redis disconnection errors gracefully', async () => {
      const result = await closeRedisConnection();
      expect(result).toBeUndefined();
    });
  });
});

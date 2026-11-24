import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./logger.js', () => ({
  logger: {
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('./redisCache.js', () => ({
  redisCache: {
    client: null,
    connected: false,
    initPromise: Promise.resolve(),
  },
}));

vi.mock('../middleware/metrics.js', () => ({
  recordRaceCondition: vi.fn(),
}));

import {
  acquireLock,
  releaseLock,
  withLock,
  detectRaceCondition,
  LockContext,
  getDeviceHeartbeatLockKey,
  getDeviceRegistrationLockKey,
  getStorageModeLockKey,
} from './distributedLock.js';
import { redisCache } from './redisCache.js';
import { recordRaceCondition } from '../middleware/metrics.js';

describe('DistributedLock', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    (redisCache as any).client = {
      set: vi.fn(),
      del: vi.fn(),
      exists: vi.fn(),
    };
    (redisCache as any).connected = true;
    (redisCache as any).initPromise = Promise.resolve();
  });

  describe('acquireLock', () => {
    it('should acquire lock successfully on first attempt', async () => {
      (redisCache as any).client.set.mockResolvedValue('OK');

      const acquired = await acquireLock('test-lock');

      expect(acquired).toBe(true);
      expect((redisCache as any).client.set).toHaveBeenCalledWith(
        'lock:test-lock',
        '1',
        'EX',
        10,
        'NX'
      );
    });

    it('should retry when lock is busy', async () => {
      (redisCache as any).client.set
        .mockResolvedValueOnce(null) // First attempt fails
        .mockResolvedValueOnce('OK'); // Second attempt succeeds

      const acquired = await acquireLock('test-lock', {
        retryDelay: 10,
        maxRetries: 2,
      });

      expect(acquired).toBe(true);
      expect((redisCache as any).client.set).toHaveBeenCalledTimes(2);
    });

    it('should return false after max retries', async () => {
      (redisCache as any).client.set.mockResolvedValue(null);

      const acquired = await acquireLock('test-lock', {
        retryDelay: 10,
        maxRetries: 3,
      });

      expect(acquired).toBe(false);
      expect((redisCache as any).client.set).toHaveBeenCalledTimes(3);
    });

    it('should use custom TTL', async () => {
      (redisCache as any).client.set.mockResolvedValue('OK');

      await acquireLock('test-lock', { ttl: 30 });

      expect((redisCache as any).client.set).toHaveBeenCalledWith(
        'lock:test-lock',
        '1',
        'EX',
        30,
        'NX'
      );
    });

    it('should handle Redis errors gracefully', async () => {
      (redisCache as any).client.set.mockRejectedValue(new Error('Redis error'));

      const acquired = await acquireLock('test-lock');

      expect(acquired).toBe(false);
    });
  });

  describe('releaseLock', () => {
    it('should release lock successfully', async () => {
      (redisCache as any).client.del.mockResolvedValue(1);

      const released = await releaseLock('test-lock');

      expect(released).toBe(true);
      expect((redisCache as any).client.del).toHaveBeenCalledWith('lock:test-lock');
    });

    it('should return false when lock does not exist', async () => {
      (redisCache as any).client.del.mockResolvedValue(0);

      const released = await releaseLock('test-lock');

      expect(released).toBe(false);
    });

    it('should handle Redis errors gracefully', async () => {
      (redisCache as any).client.del.mockRejectedValue(new Error('Redis error'));

      const released = await releaseLock('test-lock');

      expect(released).toBe(false);
    });
  });

  describe('withLock', () => {
    it('should execute function with lock and release after completion', async () => {
      (redisCache as any).client.set.mockResolvedValue('OK');
      (redisCache as any).client.del.mockResolvedValue(1);

      const mockFn = vi.fn().mockResolvedValue({ result: 'success' });

      const result = await withLock('test-lock', mockFn);

      expect(result).toEqual({ result: 'success' });
      expect(mockFn).toHaveBeenCalled();
      expect((redisCache as any).client.set).toHaveBeenCalled();
      expect((redisCache as any).client.del).toHaveBeenCalledWith('lock:test-lock');
    });

    it('should release lock even when function throws error', async () => {
      (redisCache as any).client.set.mockResolvedValue('OK');
      (redisCache as any).client.del.mockResolvedValue(1);

      const mockFn = vi.fn().mockRejectedValue(new Error('Function error'));

      await expect(withLock('test-lock', mockFn)).rejects.toThrow('Function error');

      expect((redisCache as any).client.del).toHaveBeenCalledWith('lock:test-lock');
    });

    it('should return null when lock cannot be acquired', async () => {
      (redisCache as any).client.set.mockResolvedValue(null);

      const mockFn = vi.fn().mockResolvedValue({ result: 'success' });

      const result = await withLock('test-lock', mockFn);

      expect(result).toBeNull();
      expect(mockFn).not.toHaveBeenCalled();
    });

    it('should pass lock options to acquireLock', async () => {
      (redisCache as any).client.set.mockResolvedValue('OK');
      (redisCache as any).client.del.mockResolvedValue(1);

      const mockFn = vi.fn().mockResolvedValue({ result: 'success' });

      await withLock('test-lock', mockFn, { ttl: 20, maxRetries: 5 });

      expect((redisCache as any).client.set).toHaveBeenCalledWith(
        'lock:test-lock',
        '1',
        'EX',
        20,
        'NX'
      );
    });
  });

  describe('detectRaceCondition', () => {
    it('should return true when lock exists (race condition detected)', async () => {
      (redisCache as any).client.exists.mockResolvedValue(1);

      const detected = await detectRaceCondition('test-lock');

      expect(detected).toBe(true);
      expect((redisCache as any).client.exists).toHaveBeenCalledWith('lock:test-lock');
      expect(recordRaceCondition).toHaveBeenCalledWith('test-lock');
    });

    it('should return false when lock does not exist', async () => {
      (redisCache as any).client.exists.mockResolvedValue(0);

      const detected = await detectRaceCondition('test-lock');

      expect(detected).toBe(false);
      expect(recordRaceCondition).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      (redisCache as any).client.exists.mockRejectedValue(new Error('Redis error'));

      const detected = await detectRaceCondition('test-lock');

      expect(detected).toBe(false);
      expect(recordRaceCondition).not.toHaveBeenCalled();
    });
  });

  describe('LockContext', () => {
    it('should acquire and release lock with context manager', async () => {
      (redisCache as any).client.set.mockResolvedValue('OK');
      (redisCache as any).client.del.mockResolvedValue(1);

      const lockContext = new LockContext('test-lock');

      const acquired = await lockContext.acquire();

      expect(acquired).toBe(true);
      expect(lockContext.isLocked()).toBe(true);

      const released = await lockContext.release();

      expect(released).toBe(true);
      expect(lockContext.isLocked()).toBe(false);
    });

    it('should not release lock if not acquired', async () => {
      const lockContext = new LockContext('test-lock');

      const released = await lockContext.release();

      expect(released).toBe(false);
    });

    it('should handle acquire failure', async () => {
      (redisCache as any).client.set.mockResolvedValue(null);

      const lockContext = new LockContext('test-lock');

      const acquired = await lockContext.acquire();

      expect(acquired).toBe(false);
      expect(lockContext.isLocked()).toBe(false);
    });
  });

  describe('Lock key helpers', () => {
    it('should generate device heartbeat lock key', () => {
      const key = getDeviceHeartbeatLockKey('laptop-123');
      expect(key).toBe('device:heartbeat:laptop-123');
    });

    it('should generate device registration lock key', () => {
      const key = getDeviceRegistrationLockKey('tv-456');
      expect(key).toBe('device:registration:tv-456');
    });

    it('should generate storage mode lock key', () => {
      const key = getStorageModeLockKey('tablet-789');
      expect(key).toBe('device:storage-mode:tablet-789');
    });
  });
});

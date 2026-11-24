/**
 * Redis Cache Infrastructure
 *
 * Provides connection pooling, caching utilities, and error handling for Redis.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Key naming convention: byebut:{feature}:{resource_id}
 * Example: byebut:dashboard:{accountId}
 *
 * Spec: specs/unified-platform-dashboard/design.md §13 Performance Strategy
 * Task: 1.7 Set up Redis cache infrastructure
 */

import Redis from 'ioredis';
import { logger } from '../services/logger';
import { registerRedisCloser } from '../services/redisLifecycle.js';

// Constants
const REDIS_URL_ENV = 'REDIS_URL';
const DEFAULT_REDIS_HOST = 'localhost';
const DEFAULT_REDIS_PORT = 6379;
const DEFAULT_TTL = 3600;
const KEY_PREFIX = 'byebut';

export interface CacheOptions {
  ttl?: number;
  prefix?: string;
}

export interface CacheValue<T = unknown> {
  value: T;
  timestamp: number;
  ttl?: number;
}

let redisClient: Redis | null = null;
let redisConnected = false;

/**
 * Get or create Redis connection
 *
 * - Attempts to connect to REDIS_URL if provided
 * - If REDIS_URL not configured, returns null (graceful degradation)
 * - If Redis unavailable, operations return falsy values (graceful degradation)
 */
export function getRedisClient(): Redis | null {
  if (redisClient) {
    return redisClient;
  }

  const redisUrl = process.env.REDIS_URL;

  // If REDIS_URL not configured or empty, return null for graceful degradation
  if (!redisUrl || redisUrl.trim() === '') {
    logger.debug('REDIS_URL not configured, Redis unavailable');
    return null;
  }

  try {
    redisClient = new Redis(redisUrl, {
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        logger.warn(`Redis reconnect attempt ${times}, waiting ${delay}ms`);
        return delay;
      },
      enableReadyCheck: true,
      maxRetriesPerRequest: 3,
      enableOfflineQueue: true,
      connectTimeout: 10000,
      commandTimeout: 5000,
    });

    redisClient.on('connect', () => {
      redisConnected = true;
      logger.info('✅ Redis connected');
    });

    redisClient.on('ready', () => {
      logger.info('✅ Redis ready (handshake completo)');
    });

    redisClient.on('reconnecting', (delay: number) => {
      logger.warn(`⚠️ Redis reconnecting in ${delay}ms`);
    });

    redisClient.on('error', (err) => {
      redisConnected = false;
      logger.error('❌ Redis error:', err);
    });

    redisClient.on('close', () => {
      redisConnected = false;
      logger.warn('⚠️ Redis connection closed');
    });

    return redisClient;
  } catch (error) {
    logger.error('Failed to initialize Redis:', error);
    return null;
  }
}

/**
 * Check if Redis is available
 */
export function isRedisAvailable(): boolean {
  return redisConnected && redisClient !== null;
}

// ============================================
// CACHE UTILITY FUNCTIONS
// ============================================

/**
 * Build cache key with prefix
 *
 * Convention: byebut:{feature}:{resource_id}
 *
 * @example
 * buildCacheKey('dashboard', 'acc-123') // "byebut:dashboard:acc-123"
 */
export function buildCacheKey(feature: string, resourceId: string): string {
  return `byebut:${feature}:${resourceId}`;
}

/**
 * Set cache value
 *
 * @param key - Cache key (will be auto-prefixed if needed)
 * @param value - Value to cache (will be serialized to JSON)
 * @param ttl - Time to live in seconds (default: 300s = 5 minutes)
 *
 * @returns true if set successfully, false if Redis unavailable
 *
 * @example
 * await cacheSet('dashboard:acc-123', { devices: [...] }, 900);
 */
export async function cacheSet<T>(key: string, value: T, ttl: number = 300): Promise<boolean> {
  const redis = getRedisClient();
  if (!redis) {
    logger.debug(`Redis unavailable, skipping cache SET for key: ${key}`);
    return false;
  }

  try {
    const serialized = JSON.stringify(value);
    await redis.setex(key, ttl, serialized);
    logger.debug(`✓ Cache SET: ${key} (ttl: ${ttl}s)`);
    return true;
  } catch (error) {
    logger.error(`Cache SET failed for key ${key}:`, error);
    return false;
  }
}

/**
 * Get cache value
 *
 * @param key - Cache key
 *
 * @returns Cached value if exists and valid, null otherwise
 *
 * @example
 * const dashboardConfig = await cacheGet('dashboard:acc-123');
 */
export async function cacheGet<T = any>(key: string): Promise<T | null> {
  const redis = getRedisClient();
  if (!redis) {
    logger.debug(`Redis unavailable, skipping cache GET for key: ${key}`);
    return null;
  }

  try {
    const cached = await redis.get(key);
    if (!cached) {
      logger.debug(`✗ Cache MISS: ${key}`);
      return null;
    }

    const value = JSON.parse(cached);
    logger.debug(`✓ Cache HIT: ${key}`);
    return value;
  } catch (error) {
    logger.error(`Cache GET failed for key ${key}:`, error);
    return null;
  }
}

/**
 * Delete cache key(s)
 *
 * @param keys - One or more cache keys to delete
 *
 * @returns Number of keys deleted
 *
 * @example
 * await cacheDelete('dashboard:acc-123', 'stats:acc-123', 'widgets:acc-123');
 */
export async function cacheDelete(...keys: string[]): Promise<number> {
  const redis = getRedisClient();
  if (!redis || keys.length === 0) {
    return 0;
  }

  try {
    const deleted = await redis.del(...keys);
    logger.debug(`✓ Cache DELETE: ${keys.length} keys (deleted: ${deleted})`);
    return deleted;
  } catch (error) {
    logger.error(`Cache DELETE failed for keys ${keys}:`, error);
    return 0;
  }
}

/**
 * Invalidate all cache keys matching a pattern
 *
 * WARNING: Uses SCAN which may be slow on large datasets
 *
 * @param pattern - Redis pattern (e.g., "byebut:dashboard:*")
 *
 * @returns Number of keys deleted
 *
 * @example
 * await cacheInvalidatePattern('byebut:dashboard:acc-*');
 */
export async function cacheInvalidatePattern(pattern: string): Promise<number> {
  const redis = getRedisClient();
  if (!redis) {
    logger.debug(`Redis unavailable, skipping cache INVALIDATE for pattern: ${pattern}`);
    return 0;
  }

  try {
    const stream = redis.scanStream({ match: pattern, count: 100 });
    let deleted = 0;

    return new Promise((resolve, reject) => {
      stream.on('data', async (keys) => {
        if (keys.length > 0) {
          deleted += await redis.del(...keys);
        }
      });

      stream.on('end', () => {
        logger.debug(`✓ Cache INVALIDATE: ${pattern} (deleted: ${deleted})`);
        resolve(deleted);
      });

      stream.on('error', (error) => {
        logger.error(`Cache INVALIDATE failed for pattern ${pattern}:`, error);
        reject(error);
      });
    });
  } catch (error) {
    logger.error(`Cache INVALIDATE failed for pattern ${pattern}:`, error);
    return 0;
  }
}

/**
 * Get or set cache (cache-aside pattern)
 *
 * If cache HIT: returns cached value
 * If cache MISS: calls fetcher, caches result, returns result
 *
 * @param key - Cache key
 * @param fetcher - Async function to fetch value if not cached
 * @param ttl - Time to live in seconds (default: 300s)
 *
 * @returns Value from cache or fetcher
 *
 * @example
 * const stats = await cacheGetOrSet(
 *   'dashboard:acc-123',
 *   () => fetchDashboardStats('acc-123'),
 *   900
 * );
 */
export async function cacheGetOrSet<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttl: number = 300
): Promise<T> {
  // Try to get from cache first
  const cached = await cacheGet<T>(key);
  if (cached !== null) {
    return cached;
  }

  // Cache miss: fetch value
  const value = await fetcher();

  // Update cache (fire-and-forget)
  cacheSet(key, value, ttl).catch((err) => {
    logger.error(`Failed to cache value for key ${key}:`, err);
  });

  return value;
}

/**
 * Increment counter (atomic)
 *
 * Useful for rate limiting, metrics, statistics
 *
 * @param key - Counter key
 * @param increment - Amount to increment (default: 1)
 * @param ttl - Time to live in seconds (set on first creation)
 *
 * @returns New counter value
 *
 * @example
 * const requestCount = await cacheIncrement('rate_limit:user-123', 1, 60);
 */
export async function cacheIncrement(
  key: string,
  increment: number = 1,
  ttl?: number
): Promise<number> {
  const redis = getRedisClient();
  if (!redis) {
    logger.debug(`Redis unavailable, skipping cache INCR for key: ${key}`);
    return increment; // Return at least the increment value
  }

  try {
    const value = await redis.incrby(key, increment);

    // Set TTL on first creation if provided
    if (value === increment && ttl) {
      await redis.expire(key, ttl);
    }

    logger.debug(`✓ Cache INCR: ${key} (value: ${value})`);
    return value;
  } catch (error) {
    logger.error(`Cache INCR failed for key ${key}:`, error);
    return increment;
  }
}

/**
 * Get counter value
 *
 * @param key - Counter key
 *
 * @returns Counter value or 0 if not found
 */
export async function cacheGetCounter(key: string): Promise<number> {
  const redis = getRedisClient();
  if (!redis) {
    return 0;
  }

  try {
    const value = await redis.get(key);
    return value ? parseInt(value, 10) : 0;
  } catch (error) {
    logger.error(`Cache GETCOUNT failed for key ${key}:`, error);
    return 0;
  }
}

/**
 * Store session data with automatic expiry
 *
 * Sessions always expire (TTL enforced)
 *
 * @param sessionId - Unique session ID
 * @param data - Session data
 * @param ttl - Time to live in seconds (default: 3600 = 1 hour)
 *
 * @returns true if stored successfully
 */
export async function sessionSet<T>(
  sessionId: string,
  data: T,
  ttl: number = 3600
): Promise<boolean> {
  const key = `byebut:session:${sessionId}`;
  return cacheSet(key, data, ttl);
}

/**
 * Retrieve session data
 *
 * @param sessionId - Session ID
 *
 * @returns Session data or null if expired/not found
 */
export async function sessionGet<T = any>(sessionId: string): Promise<T | null> {
  const key = `byebut:session:${sessionId}`;
  return cacheGet<T>(key);
}

/**
 * Destroy session
 *
 * @param sessionId - Session ID
 *
 * @returns true if session existed and was deleted
 */
export async function sessionDestroy(sessionId: string): Promise<boolean> {
  const key = `byebut:session:${sessionId}`;
  const deleted = await cacheDelete(key);
  return deleted > 0;
}

// ============================================
// HEARTBEAT BUFFER
// ============================================

/**
 * Buffer device heartbeat in Redis before persisting to DB
 *
 * Reduces database load by batching heartbeats
 *
 * @param deviceId - Device ID
 * @param heartbeatData - Heartbeat data
 * @param ttl - Buffer TTL (default: 60s, heartbeats written every 60s)
 */
export async function bufferHeartbeat(
  deviceId: string,
  heartbeatData: Record<string, any>,
  ttl: number = 60
): Promise<boolean> {
  const key = `byebut:heartbeat:${deviceId}`;
  return cacheSet(key, heartbeatData, ttl);
}

/**
 * Get and clear buffered heartbeat
 *
 * @param deviceId - Device ID
 *
 * @returns Heartbeat data or null if not found
 */
export async function getAndClearHeartbeat(deviceId: string): Promise<any | null> {
  const key = `byebut:heartbeat:${deviceId}`;
  const data = await cacheGet(key);
  if (data) {
    await cacheDelete(key);
  }
  return data;
}

// ============================================
// SHUTDOWN
// ============================================

/**
 * Close Redis connection (call on server shutdown)
 */
export async function closeRedis(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
      redisClient = null;
      redisConnected = false;
      logger.info('✅ Redis connection closed gracefully');
    } catch (error) {
      logger.error('Error closing Redis connection:', error);
      redisClient = null;
      redisConnected = false;
    }
  }
}

registerRedisCloser('lib-redis', closeRedis);

// ============================================
// HEALTH CHECK
// ============================================

/**
 * Check Redis connection health
 *
 * @returns true if connected and responsive, false otherwise
 */
export async function checkRedisHealth(): Promise<boolean> {
  const redis = getRedisClient();
  if (!redis) {
    return false;
  }

  try {
    const pong = await redis.ping();
    return pong === 'PONG';
  } catch (error) {
    logger.error('Redis health check failed:', error);
    return false;
  }
}

// ============================================
// EXPORT DEFAULT
// ============================================

export const redisService = {
  getClient: getRedisClient,
  isAvailable: isRedisAvailable,
  buildKey: buildCacheKey,
  set: cacheSet,
  get: cacheGet,
  delete: cacheDelete,
  invalidatePattern: cacheInvalidatePattern,
  getOrSet: cacheGetOrSet,
  increment: cacheIncrement,
  getCounter: cacheGetCounter,
  session: {
    set: sessionSet,
    get: sessionGet,
    destroy: sessionDestroy,
  },
  heartbeat: {
    buffer: bufferHeartbeat,
    getAndClear: getAndClearHeartbeat,
  },
  close: closeRedis,
  checkHealth: checkRedisHealth,
};

export default redisService;

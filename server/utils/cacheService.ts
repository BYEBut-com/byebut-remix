/**
 * Unified Cache Service - Redis with LRU Fallback
 *
 * Purpose:
 * - Provide unified caching interface for nonce storage and checksum caching
 * - Automatic fallback to in-memory LRU cache when Redis is unavailable
 * - Retry logic for Redis connection failures
 * - Health monitoring and metrics
 *
 * Requirements: 9.2, 9.5, 6.4
 *
 * Design:
 * - Redis is preferred for production (distributed cache)
 * - LRU cache is fallback for development and Redis failures
 * - Transparent switching based on Redis availability
 */

import { LRUCache } from 'lru-cache';
import Redis from 'ioredis';
import { getRedisClient, checkRedisHealth, initializeRedis, closeRedis } from './redis.js';

// ============================================
// TYPES
// ============================================

export interface CacheEntry<T = any> {
  value: T;
  timestamp: number;
  metadata?: Record<string, any>;
}

export interface CacheMetrics {
  redis_hits: number;
  redis_misses: number;
  lru_hits: number;
  lru_misses: number;
  redis_errors: number;
  total_operations: number;
  redis_available: boolean;
  lru_size: number;
  lru_max_size: number;
}

export interface CacheConfig {
  maxLRUSize?: number;
  defaultTTL?: number;
  enableRedis?: boolean;
  enableLogging?: boolean;
  redisRetries?: number;
  redisRetryDelay?: number;
}

// ============================================
// LRU CACHE CONFIGURATION
// ============================================

const DEFAULT_LRU_SIZE = 10000;
const DEFAULT_TTL_MS = 15 * 60 * 1000; // 15 minutes

// ============================================
// UNIFIED CACHE SERVICE
// ============================================

export class CacheService {
  private lruCache: LRUCache<string, CacheEntry>;
  private redisClient: Redis | null = null;
  private redisAvailable = false;
  private metrics: CacheMetrics;
  private config: Required<CacheConfig>;
  private initializationPromise: Promise<void> | null = null;

  constructor(config?: CacheConfig) {
    this.config = {
      maxLRUSize: config?.maxLRUSize ?? DEFAULT_LRU_SIZE,
      defaultTTL: config?.defaultTTL ?? DEFAULT_TTL_MS,
      enableRedis: config?.enableRedis ?? true,
      enableLogging: config?.enableLogging ?? false,
      redisRetries: config?.redisRetries ?? 3,
      redisRetryDelay: config?.redisRetryDelay ?? 1000,
    };

    // Initialize LRU cache
    this.lruCache = new LRUCache<string, CacheEntry>({
      max: this.config.maxLRUSize,
      ttl: this.config.defaultTTL,
      updateAgeOnGet: false,
      updateAgeOnHas: false,
    });

    // Initialize metrics
    this.metrics = {
      redis_hits: 0,
      redis_misses: 0,
      lru_hits: 0,
      lru_misses: 0,
      redis_errors: 0,
      total_operations: 0,
      redis_available: false,
      lru_size: 0,
      lru_max_size: this.config.maxLRUSize,
    };

    // Initialize Redis connection (async, non-blocking)
    if (this.config.enableRedis) {
      this.initializeRedisConnection();
    }
  }

  private log(level: 'info' | 'warn' | 'error', message: string, ...args: unknown[]): void {
    if (!this.config.enableLogging) {
      return;
    }

    const logger =
      level === 'warn' ? console.warn : level === 'error' ? console.error : console.log;
    logger(message, ...args);
  }

  /**
   * Initialize Redis connection with retry logic
   */
  private async initializeRedisConnection(): Promise<void> {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = (async () => {
      let retries = 0;

      while (retries < this.config.redisRetries) {
        try {
          this.log(
            'info',
            `[CacheService] Attempting Redis connection (attempt ${retries + 1}/${this.config.redisRetries})`
          );

          this.redisClient = await getRedisClient();

          // Verify connection with ping
          const health = await checkRedisHealth();

          if (health.status === 'healthy') {
            this.redisAvailable = true;
            this.metrics.redis_available = true;
            this.log(
              'info',
              `[CacheService] ✅ Redis connected successfully (latency: ${health.latency_ms}ms)`
            );
            return;
          }

          throw new Error(`Redis health check failed: ${health.error}`);
        } catch (error: any) {
          retries++;
          this.metrics.redis_errors++;

          this.log(
            'warn',
            `[CacheService] ⚠️  Redis connection failed (attempt ${retries}/${this.config.redisRetries}): ${error.message}`
          );

          if (retries >= this.config.redisRetries) {
            this.log(
              'error',
              `[CacheService] ❌ Redis unavailable after ${this.config.redisRetries} retries. Falling back to LRU cache only.`
            );
            this.redisAvailable = false;
            this.metrics.redis_available = false;
            return;
          }

          // Exponential backoff
          const delay = this.config.redisRetryDelay * Math.pow(2, retries - 1);
          this.log('info', `[CacheService] Retrying in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    })();

    return this.initializationPromise;
  }

  /**
   * Set cache entry with TTL
   * Tries Redis first, falls back to LRU on failure
   */
  async set(
    key: string,
    value: any,
    ttlSeconds?: number,
    metadata?: Record<string, any>
  ): Promise<boolean> {
    this.metrics.total_operations++;

    const entry: CacheEntry = {
      value,
      timestamp: Date.now(),
      metadata,
    };

    // Try Redis first if available
    if (this.redisAvailable && this.redisClient) {
      try {
        const ttl = ttlSeconds ?? Math.floor(this.config.defaultTTL / 1000);
        await this.redisClient.setex(key, ttl, JSON.stringify(entry));
        this.log('info', `[CacheService] ✅ Redis SET: ${key} (TTL: ${ttl}s)`);
        return true;
      } catch (error: any) {
        this.metrics.redis_errors++;
        this.log(
          'warn',
          `[CacheService] ⚠️  Redis SET failed for ${key}: ${error.message}. Using LRU fallback.`
        );
        // Don't mark Redis as unavailable on single error, let it retry
      }
    }

    // Fallback to LRU cache
    const ttlMs = ttlSeconds ? ttlSeconds * 1000 : this.config.defaultTTL;
    this.lruCache.set(key, entry, { ttl: ttlMs });
    this.metrics.lru_size = this.lruCache.size;
    this.log('info', `[CacheService] ✅ LRU SET: ${key} (TTL: ${ttlMs}ms)`);

    return true;
  }

  /**
   * Get cache entry
   * Tries Redis first, falls back to LRU on failure or miss
   */
  async get<T = any>(key: string): Promise<T | null> {
    this.metrics.total_operations++;

    // Try Redis first if available
    if (this.redisAvailable && this.redisClient) {
      try {
        const data = await this.redisClient.get(key);

        if (typeof data === 'string' && data) {
          this.metrics.redis_hits++;
          const entry = JSON.parse(data) as CacheEntry<T>;
          this.log('info', `[CacheService] ✅ Redis HIT: ${key}`);
          return entry.value;
        }

        this.metrics.redis_misses++;
      } catch (error: any) {
        this.metrics.redis_errors++;
        this.log(
          'warn',
          `[CacheService] ⚠️  Redis GET failed for ${key}: ${error.message}. Using LRU fallback.`
        );
      }
    }

    // Fallback to LRU cache
    const lruEntry = this.lruCache.get(key);

    if (lruEntry) {
      this.metrics.lru_hits++;
      this.log('info', `[CacheService] ✅ LRU HIT: ${key}`);
      return lruEntry.value as T;
    }

    this.metrics.lru_misses++;
    return null;
  }

  /**
   * Check if key exists in cache
   */
  async has(key: string): Promise<boolean> {
    this.metrics.total_operations++;

    // Try Redis first if available
    if (this.redisAvailable && this.redisClient) {
      try {
        const exists = await this.redisClient.exists(key);
        return exists === 1;
      } catch (error: any) {
        this.metrics.redis_errors++;
        this.log('warn', `[CacheService] ⚠️  Redis EXISTS failed for ${key}: ${error.message}`);
      }
    }

    // Fallback to LRU cache
    return this.lruCache.has(key);
  }

  /**
   * Delete cache entry
   */
  async delete(key: string): Promise<boolean> {
    this.metrics.total_operations++;
    let redisDeleted = false;
    let lruDeleted = false;

    // Try Redis first if available
    if (this.redisAvailable && this.redisClient) {
      try {
        const result = await this.redisClient.del(key);
        redisDeleted = result > 0;
      } catch (error: any) {
        this.metrics.redis_errors++;
        this.log('warn', `[CacheService] ⚠️  Redis DEL failed for ${key}: ${error.message}`);
      }
    }

    // Also delete from LRU cache
    lruDeleted = this.lruCache.delete(key);
    this.metrics.lru_size = this.lruCache.size;

    return redisDeleted || lruDeleted;
  }

  /**
   * Set if not exists (atomic operation for nonce storage)
   */
  async setNX(key: string, value: any, ttlSeconds?: number): Promise<boolean> {
    this.metrics.total_operations++;

    // Try Redis first if available (supports atomic SETNX)
    if (this.redisAvailable && this.redisClient) {
      try {
        const ttl = ttlSeconds ?? Math.floor(this.config.defaultTTL / 1000);
        const entry: CacheEntry = {
          value,
          timestamp: Date.now(),
        };

        const result = await this.redisClient.setnx(key, JSON.stringify(entry));
        const success = typeof result === 'number' ? result === 1 : result;

        if (success) {
          await this.redisClient.expire(key, ttl);
          this.log('info', `[CacheService] ✅ Redis SETNX: ${key} (TTL: ${ttl}s)`);
          return true;
        }

        this.log('info', `[CacheService] ⚠️  Redis SETNX failed: ${key} already exists`);
        return false;
      } catch (error: any) {
        this.metrics.redis_errors++;
        this.log(
          'warn',
          `[CacheService] ⚠️  Redis SETNX failed for ${key}: ${error.message}. Using LRU fallback.`
        );
      }
    }

    // Fallback to LRU cache (not atomic, but best effort)
    if (this.lruCache.has(key)) {
      return false;
    }

    const ttlMs = ttlSeconds ? ttlSeconds * 1000 : this.config.defaultTTL;
    const entry: CacheEntry = {
      value,
      timestamp: Date.now(),
    };

    this.lruCache.set(key, entry, { ttl: ttlMs });
    this.metrics.lru_size = this.lruCache.size;
    this.log('info', `[CacheService] ✅ LRU SETNX: ${key} (TTL: ${ttlMs}ms)`);

    return true;
  }

  /**
   * Clear all cache entries
   */
  async clear(): Promise<void> {
    // Clear Redis if available
    if (this.redisAvailable && this.redisClient) {
      try {
        await this.redisClient.flushdb();
        this.log('info', '[CacheService] ✅ Redis cache cleared');
      } catch (error: any) {
        this.metrics.redis_errors++;
        this.log('warn', `[CacheService] ⚠️  Redis FLUSHDB failed: ${error.message}`);
      }
    }

    // Clear LRU cache
    this.lruCache.clear();
    this.metrics.lru_size = 0;
    this.log('info', '[CacheService] ✅ LRU cache cleared');
  }

  /**
   * Get cache metrics and statistics
   */
  getMetrics(): CacheMetrics {
    return {
      ...this.metrics,
      lru_size: this.lruCache.size,
      lru_max_size: this.config.maxLRUSize,
    };
  }

  /**
   * Get hit rate percentage
   */
  getHitRate(): { redis: number; lru: number; combined: number } {
    const redisTotal = this.metrics.redis_hits + this.metrics.redis_misses;
    const lruTotal = this.metrics.lru_hits + this.metrics.lru_misses;
    const combinedTotal = redisTotal + lruTotal;

    return {
      redis: redisTotal > 0 ? (this.metrics.redis_hits / redisTotal) * 100 : 0,
      lru: lruTotal > 0 ? (this.metrics.lru_hits / lruTotal) * 100 : 0,
      combined:
        combinedTotal > 0
          ? ((this.metrics.redis_hits + this.metrics.lru_hits) / combinedTotal) * 100
          : 0,
    };
  }

  /**
   * Health check for cache service
   */
  async healthCheck(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    redis: { available: boolean; latency?: number; error?: string };
    lru: { size: number; utilization: number };
    metrics: CacheMetrics;
  }> {
    // Check Redis health
    const redisHealth =
      this.redisAvailable && this.redisClient
        ? await checkRedisHealth()
        : { status: 'unhealthy' as const, error: 'Redis not initialized' };

    const lruUtilization = (this.lruCache.size / this.config.maxLRUSize) * 100;

    let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';

    // Degraded if Redis is down but LRU is working
    if (redisHealth.status !== 'healthy') {
      status = 'degraded';
    }

    // Unhealthy if LRU is over capacity
    if (lruUtilization > 95) {
      status = 'unhealthy';
    }

    return {
      status,
      redis: {
        available: this.redisAvailable,
        latency: redisHealth.latency_ms,
        error: redisHealth.error,
      },
      lru: {
        size: this.lruCache.size,
        utilization: Math.round(lruUtilization * 100) / 100,
      },
      metrics: this.getMetrics(),
    };
  }

  /**
   * Reset metrics (for testing)
   */
  resetMetrics(): void {
    this.metrics = {
      redis_hits: 0,
      redis_misses: 0,
      lru_hits: 0,
      lru_misses: 0,
      redis_errors: 0,
      total_operations: 0,
      redis_available: this.redisAvailable,
      lru_size: this.lruCache.size,
      lru_max_size: this.config.maxLRUSize,
    };
  }

  /**
   * Graceful shutdown
   */
  async shutdown(): Promise<void> {
    this.log('info', '[CacheService] 🛑 Shutting down...');

    if (this.redisClient) {
      await closeRedis();
    }

    this.lruCache.clear();

    this.log('info', '[CacheService] ✅ Shutdown complete');
  }
}

// ============================================
// SINGLETON INSTANCE
// ============================================

let cacheServiceInstance: CacheService | null = null;

/**
 * Get singleton cache service instance
 */
export function getCacheService(config?: CacheConfig): CacheService {
  if (!cacheServiceInstance) {
    cacheServiceInstance = new CacheService(config);
  }
  return cacheServiceInstance;
}

/**
 * Initialize cache service with custom configuration
 */
export async function initializeCacheService(config?: CacheConfig): Promise<CacheService> {
  if (cacheServiceInstance) {
    const logger = config?.enableLogging ? console.warn : () => undefined;
    logger('[CacheService] Service already initialized');
    return cacheServiceInstance;
  }

  cacheServiceInstance = new CacheService(config);

  // Wait for Redis initialization if enabled
  if (config?.enableRedis !== false) {
    await cacheServiceInstance['initializeRedisConnection']();
  }

  return cacheServiceInstance;
}

/**
 * Shutdown cache service singleton
 */
export async function shutdownCacheService(): Promise<void> {
  if (cacheServiceInstance) {
    await cacheServiceInstance.shutdown();
    cacheServiceInstance = null;
  }
}

// ============================================
// GRACEFUL SHUTDOWN HANDLERS
// ============================================

process.on('SIGINT', async () => {
  if (process.env.CACHE_SERVICE_DEBUG === 'true') {
    console.log('[CacheService] 🛑 SIGINT received');
  }
  await shutdownCacheService();
});

process.on('SIGTERM', async () => {
  if (process.env.CACHE_SERVICE_DEBUG === 'true') {
    console.log('[CacheService] 🛑 SIGTERM received');
  }
  await shutdownCacheService();
});

// ============================================
// EXPORTS
// ============================================

export default {
  CacheService,
  getCacheService,
  initializeCacheService,
  shutdownCacheService,
};

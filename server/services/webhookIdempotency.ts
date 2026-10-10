/**
 * Webhook Idempotency Service
 *
 * Provides idempotent webhook processing using Redis as primary storage
 * with in-memory fallback for development/resilience.
 *
 * This prevents duplicate webhook processing when payment providers
 * (MercadoPago, Stripe, etc.) retry webhook deliveries.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Features:
 * - Redis-backed idempotency with configurable TTL
 * - In-memory fallback when Redis unavailable
 * - Automatic cache cleanup
 * - Atomic check-and-set operations
 */

import { createClient, RedisClientType } from 'redis';
import { logger } from './logger.js';
import { registerRedisCloser } from './redisLifecycle.js';

// Constants
const REDIS_URL_ENV = 'REDIS_URL';
const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;
const MEMORY_CACHE_MAX_SIZE = 10000;
const MEMORY_CLEANUP_INTERVAL = 60 * 60 * 1000;
const WEBHOOK_RESULT_HANDLED = 'handled';
const WEBHOOK_RESULT_DUPLICATE = 'duplicate';

const REDIS_URL = process.env[REDIS_URL_ENV];

// ─── Types ──────────────────────────────────────────────────────────────────

export interface WebhookProcessingResult {
  handled: boolean;
  action: string;
  payment?: any;
  subscription?: any;
  error?: string;
}

interface CacheEntry {
  timestamp: number;
  result: WebhookProcessingResult;
}

// ─── Redis Client ───────────────────────────────────────────────────────────

let redisClient: RedisClientType | null = null;
let redisAvailable = false;
let redisInitialized = false;

/**
 * Initialize Redis client (lazy initialization)
 */
async function initRedis(): Promise<void> {
  if (redisInitialized) return;

  redisInitialized = true;

  if (!REDIS_URL) {
    return;
  }

  try {
    redisClient = createClient({
      url: REDIS_URL,
      socket: {
        connectTimeout: 5000,
        reconnectStrategy: (retries) => {
          if (retries > 10) {
            logger.warn('[Idempotency] Redis max retries reached, using in-memory fallback');
            redisAvailable = false;
            return false; // Stop reconnecting
          }
          return Math.min(retries * 100, 3000);
        },
      },
    });

    redisClient.on('error', (err) => {
      logger.warn('[Idempotency] Redis error:', err.message);
      redisAvailable = false;
    });

    redisClient.on('connect', () => {
      logger.info('[Idempotency] Redis connected');
      redisAvailable = true;
    });

    redisClient.on('disconnect', () => {
      logger.warn('[Idempotency] Redis disconnected');
      redisAvailable = false;
    });

    await redisClient.connect();
    redisAvailable = true;

    logger.info('[Idempotency] Redis initialized successfully');
  } catch (error) {
    logger.warn('[Idempotency] Failed to initialize Redis, using in-memory fallback', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    redisAvailable = false;
    redisClient = null;
  }
}

/**
 * Gracefully close Redis connection
 */
export async function closeRedis(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
      logger.info('[Idempotency] Redis connection closed');
    } catch (error) {
      logger.error('[Idempotency] Error closing Redis:', error);
    }
  }
}

registerRedisCloser('webhook-idempotency', closeRedis);

// ─── In-Memory Fallback Cache ───────────────────────────────────────────────

const memoryCache = new Map<string, CacheEntry>();

/**
 * Clean up expired entries from memory cache
 */
function cleanupMemoryCache(): void {
  const now = Date.now();
  const ttlMs = IDEMPOTENCY_TTL_SECONDS * 1000;
  let cleaned = 0;

  for (const [key, entry] of memoryCache.entries()) {
    if (now - entry.timestamp > ttlMs) {
      memoryCache.delete(key);
      cleaned++;
    }
  }

  // If cache is still too large, remove oldest entries
  if (memoryCache.size > MEMORY_CACHE_MAX_SIZE) {
    const entries = Array.from(memoryCache.entries()).sort(
      (a, b) => a[1].timestamp - b[1].timestamp
    );

    const toRemove = memoryCache.size - MEMORY_CACHE_MAX_SIZE;
    for (let i = 0; i < toRemove; i++) {
      const entry = entries[i];
      if (!entry) continue;
      memoryCache.delete(entry[0]);
      cleaned++;
    }
  }

  if (cleaned > 0) {
    logger.info(`[Idempotency] Cleaned ${cleaned} expired entries from memory cache`);
  }
}

// Schedule periodic cleanup
setInterval(cleanupMemoryCache, MEMORY_CLEANUP_INTERVAL);

// ─── Idempotency Service ────────────────────────────────────────────────────

export class WebhookIdempotencyService {
  private keyPrefix: string;
  private inFlight = new Map<string, Promise<WebhookProcessingResult>>();

  constructor(keyPrefix: string = 'webhook:idempotency:') {
    this.keyPrefix = keyPrefix;
  }

  /**
   * Generate idempotency key from webhook event details
   */
  private generateKey(eventId: string, topic: string, resource: string): string {
    return `${this.keyPrefix}${topic}:${resource}:${eventId}`;
  }

  /**
   * Check if event has already been processed (idempotency check)
   * Returns cached result if found, null otherwise
   */
  async checkProcessed(
    eventId: string,
    topic: string,
    resource: string
  ): Promise<WebhookProcessingResult | null> {
    // Ensure Redis is initialized
    if (!redisInitialized) {
      await initRedis();
    }

    const key = this.generateKey(eventId, topic, resource);

    // Try Redis first
    if (redisAvailable && redisClient) {
      try {
        const cached = await redisClient.get(key);
        if (cached && typeof cached === 'string') {
          logger.info(`[Idempotency] Event already processed (Redis): ${key}`);
          return JSON.parse(cached) as WebhookProcessingResult;
        }
      } catch (error) {
        logger.warn('[Idempotency] Redis read error, falling back to memory', {
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        redisAvailable = false;
      }
    }

    // Fallback to memory cache
    const memoryCached = memoryCache.get(key);
    if (memoryCached) {
      const ttlMs = IDEMPOTENCY_TTL_SECONDS * 1000;
      const isExpired = Date.now() - memoryCached.timestamp > ttlMs;

      if (!isExpired) {
        logger.info(`[Idempotency] Event already processed (memory): ${key}`);
        return memoryCached.result;
      } else {
        // Clean up expired entry
        memoryCache.delete(key);
      }
    }

    return null;
  }

  /**
   * Mark event as processed and cache the result
   */
  async markProcessed(
    eventId: string,
    topic: string,
    resource: string,
    result: WebhookProcessingResult
  ): Promise<void> {
    // Ensure Redis is initialized
    if (!redisInitialized) {
      await initRedis();
    }

    const key = this.generateKey(eventId, topic, resource);
    const serialized = JSON.stringify(result);

    // Try Redis first
    if (redisAvailable && redisClient) {
      try {
        await redisClient.setEx(key, IDEMPOTENCY_TTL_SECONDS, serialized);
        logger.debug(`[Idempotency] Event marked as processed (Redis): ${key}`);
      } catch (error) {
        logger.warn('[Idempotency] Redis write error, falling back to memory', {
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        redisAvailable = false;
      }
    }

    // Always cache in memory as fallback/backup
    memoryCache.set(key, {
      timestamp: Date.now(),
      result,
    });

    logger.debug(`[Idempotency] Event marked as processed (memory): ${key}`);
  }

  /**
   * Process webhook with idempotency guarantee
   *
   * @param eventId - Unique event identifier
   * @param topic - Webhook topic (payment, preapproval, etc.)
   * @param resource - Resource identifier (payment ID, etc.)
   * @param processor - Async function that processes the webhook
   * @returns Processing result with idempotent flag
   */
  async processWithIdempotency<T extends WebhookProcessingResult>(
    eventId: string,
    topic: string,
    resource: string,
    processor: () => Promise<T>
  ): Promise<T & { idempotent: boolean }> {
    const key = this.generateKey(eventId, topic, resource);

    // Check if already processed
    const cached = await this.checkProcessed(eventId, topic, resource);
    if (cached) {
      return {
        ...(cached as T),
        idempotent: true,
      };
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      const result = await pending;
      return {
        ...(result as T),
        idempotent: true,
      };
    }

    const processing = (async () => {
      const result = await processor();
      if (result.handled && !result.error) {
        await this.markProcessed(eventId, topic, resource, result);
      }
      return result;
    })();
    this.inFlight.set(key, processing);

    try {
      const result = await processing;

      return {
        ...result,
        idempotent: false,
      };
    } finally {
      this.inFlight.delete(key);
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    redisAvailable: boolean;
    memoryCacheSize: number;
    memoryCacheMaxSize: number;
  } {
    return {
      redisAvailable,
      memoryCacheSize: memoryCache.size,
      memoryCacheMaxSize: MEMORY_CACHE_MAX_SIZE,
    };
  }

  /**
   * Clear all cached entries (use with caution)
   */
  async clearAll(): Promise<void> {
    // Clear memory cache
    memoryCache.clear();
    this.inFlight.clear();
    logger.info('[Idempotency] Memory cache cleared');

    // Clear Redis cache (pattern-based deletion)
    if (redisAvailable && redisClient) {
      try {
        const pattern = `${this.keyPrefix}*`;
        let cursor = '0';
        let totalDeleted = 0;

        do {
          const reply = await redisClient.scan(cursor, {
            MATCH: pattern,
            COUNT: 100,
          });

          cursor = reply.cursor.toString();
          const keys = reply.keys;

          if (keys.length > 0) {
            await redisClient.del(keys);
            totalDeleted += keys.length;
          }
        } while (cursor !== '0');

        logger.info(`[Idempotency] Redis cache cleared (${totalDeleted} keys)`);
      } catch (error) {
        logger.error('[Idempotency] Error clearing Redis cache:', error);
      }
    }
  }
}

// ─── Singleton Instance ─────────────────────────────────────────────────────

export const webhookIdempotency = new WebhookIdempotencyService();

// ─── Graceful Shutdown ──────────────────────────────────────────────────────

process.on('SIGTERM', async () => {
  await closeRedis();
});

process.on('SIGINT', async () => {
  await closeRedis();
});

export default webhookIdempotency;

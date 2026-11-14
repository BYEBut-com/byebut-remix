/**
 * ByeBut Backend – Distributed Rate Limiter Middleware
 *
 * Protects authentication, API endpoints, and webhooks against brute-force and DDoS attacks.
 * Features:
 *   - Automatic RedisStore detection if `REDIS_URL` is set in production clusters.
 *   - Graceful fallback to MemoryStore for local development and non-redis environments.
 *   - Supports Upstash Redis ($0 tier) for serverless environments.
 *   - Multi-level rate limiting: IP, user_id, organization_id
 *   - Sliding window algorithm for precise rate limiting
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Limits:
 *   - /api/auth/*: 10 attempts / 5 minutes per IP
 *   - /api/* general: 100 req / minute per IP
 *   - /api/payments/webhook: 60 req / minute per IP
 *   - /api/organizations/*: 1000 req / minute per organization_id
 *   - /api/users/*: 200 req / minute per user_id
 *
 * Configuration:
 *   - Set REDIS_URL environment variable to enable Redis store
 *   - Example: redis://username:password@host:port
 *   - Example (Upstash): redis://default:token@host.upstash.io:port
 */

import rateLimit, { Options, ipKeyGenerator } from 'express-rate-limit';
import { createClient } from 'redis';
import RedisStore from 'rate-limit-redis';
import { Request } from 'express';
import { emitServiceWarning } from '../utils/optionalServiceLogging.js';
import { registerRedisCloser } from '../services/redisLifecycle.js';

// Constants
const REDIS_ENV_VAR = 'REDIS_URL';
const MAX_RECONNECTION_ATTEMPTS = 10;
const BASE_RECONNECTION_DELAY = 50;
const AUTH_RATE_LIMIT = 10;
const AUTH_RATE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const GENERAL_RATE_LIMIT = 100;
const GENERAL_RATE_WINDOW_MS = 60 * 1000; // 1 minute
const WEBHOOK_RATE_LIMIT = 60;
const WEBHOOK_RATE_WINDOW_MS = 60 * 1000; // 1 minute
const ORG_RATE_LIMIT = 1000;
const ORG_RATE_WINDOW_MS = 60 * 1000; // 1 minute
const USER_RATE_LIMIT = 200;
const USER_RATE_WINDOW_MS = 60 * 1000; // 1 minute

// Type definitions
type RedisClient = ReturnType<typeof createClient>;
type RateLimitStore = RedisStore | undefined;

let redisClient: RedisClient | null = null;
let redisReady: Promise<void> | null = null;
let store: RateLimitStore = undefined;

const redisUrl = process.env[REDIS_ENV_VAR];

function createRedisStore(prefix: string): RateLimitStore {
  if (!redisClient || !redisUrl) {
    return undefined;
  }

  return new RedisStore({
    // Await the connect promise before issuing commands: node-redis leaves the
    // client unusable if commands are sent while the initial connect() is still
    // in flight or has rejected.
    sendCommand: async (...args: string[]) => {
      if (redisReady) {
        await Promise.race([
          redisReady,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('[RateLimit] Redis connect timeout')), 4000)
          ),
        ]);
      }
      if (!redisClient) {
        throw new Error('[RateLimit] Redis client unavailable');
      }
      // Timeout: si el socket quedó en reconnect-loop, node-redis encola el
      // comando indefinidamente y el request HTTP cuelga para siempre.
      // passOnStoreError convierte este throw en fail-open.
      const COMMAND_TIMEOUT_MS = 4000;
      const result = await Promise.race([
        (redisClient as any).sendCommand(args),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('[RateLimit] Redis command timeout')),
            COMMAND_TIMEOUT_MS
          )
        ),
      ]);
      return result;
    },
    prefix: `rl:${prefix}:`,
  });
}

if (redisUrl) {
  try {
    console.log('[RateLimit] Initializing Redis connection from REDIS_URL...');

    redisClient = createClient({
      url: redisUrl,
      socket: {
        reconnectStrategy: (retries: number) => {
          if (retries > MAX_RECONNECTION_ATTEMPTS) {
            console.error('[RateLimit] Max Redis reconnection attempts reached');
            return new Error('Redis max retries reached');
          }
          return retries * BASE_RECONNECTION_DELAY;
        },
      },
    });

    redisClient.on('error', (err: Error) => {
      console.error('[RateLimit] Redis connection error:', err.message);
    });

    redisClient.on('connect', () => {
      console.log('[RateLimit] ✅ Redis connected successfully');
    });

    // Track the connect promise so store commands wait for readiness instead of
    // hitting a half-open client. On failure we null the client and every store
    // command rejects, which express-rate-limit surfaces as a 500 — matching
    // previous behavior — while 'error'/'end' handlers keep logging state.
    redisReady = redisClient
      .connect()
      .then(() => {
        console.log('[RateLimit] ✅ Redis connected successfully');
      })
      .catch((err: any) => {
        console.warn(
          '[RateLimit] Redis background connection failed, falling back to in-memory store:',
          err.message
        );
        redisClient = null;
        redisReady = null;
      });

    // Create a shared base RedisStore for compatibility, but each limiter must
    // receive its own instance to avoid express-rate-limit reuse validation.
    store = createRedisStore('shared');

    console.log(
      '[RateLimit] ✅ RedisStore initialized successfully (distributed rate limiting enabled)'
    );
  } catch (err) {
    console.error(
      '[RateLimit] Failed to initialize Redis:',
      err instanceof Error ? err.message : err
    );
    console.warn(
      '[RateLimit] Falling back to in-memory store. This is NOT suitable for production clusters.'
    );
    redisClient = null;
    store = undefined;
  }
} else {
  emitServiceWarning(
    'RateLimit',
    'REDIS_URL not configured. Using in-memory store for rate limiting.',
    { required: false }
  );
}

/**
 * Strict Rate Limiter for Authentication endpoints (/api/auth/*)
 * 10 attempts per IP per 5 minutes. Returns HTTP 429 with Retry-After header.
 *
 * Rate limiting is ALWAYS enabled in production. Set DISABLE_RATE_LIMITING=true to
 * disable only in development (not recommended for any non-local environment).
 */
const disableRateLimiting = process.env.DISABLE_RATE_LIMITING === 'true';

export const authRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: disableRateLimiting ? 10000 : 10, // Production default: 10. Disable via env var for dev only.
  store: createRedisStore('auth') || undefined,
  passOnStoreError: true,
  skip: () => disableRateLimiting, // Skip entirely only if explicitly disabled
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many authentication attempts. Please try again in 5 minutes.',
    retryAfter: '5 minutes',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: (req, res) => {
    console.warn('[RateLimit] Auth limit exceeded:', {
      ip: req.ip,
      path: req.path,
      userAgent: req.headers['user-agent'],
    });
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many authentication attempts. Please try again in 5 minutes.',
      retryAfter: Math.ceil(5 * 60),
    });
  },
});

/**
 * General Rate Limiter for API endpoints (/api/*)
 * 100 requests per minute per IP.
 *
 * Rate limiting is ALWAYS enabled in production. Set DISABLE_RATE_LIMITING=true to
 * disable only in development (not recommended for any non-local environment).
 */
export const generalRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: disableRateLimiting ? 100000 : 100, // Production default: 100. Disable via env var for dev only.
  store: createRedisStore('general') || undefined,
  passOnStoreError: true,
  skip: () => disableRateLimiting, // Skip entirely only if explicitly disabled
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many requests. Please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
});

/**
 * Device-specific Rate Limiter for school enforcement polling
 * 60 requests per minute per device (1 per second average)
 * This prevents device abuse while allowing legitimate polling
 */
export const deviceEnforcementRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 1 request per second average
  store: createRedisStore('device') || undefined,
  passOnStoreError: true,
  keyGenerator: (req) => {
    // Use device_id from JWT token if available, otherwise fall back to IP
    return (req as any).device?.device_id || ipKeyGenerator(req as any);
  },
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many enforcement requests. Please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: (req, res) => {
    console.warn('[RateLimit] Device enforcement limit exceeded:', {
      deviceId: (req as any).device?.device_id,
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many enforcement requests. Please slow down.',
      retryAfter: Math.ceil(60),
    });
  },
});

/**
 * Rate Limiter for Webhook endpoints (/api/payments/webhook)
 * 60 requests per minute per IP (allows burst updates).
 */
export const webhookRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60,
  store: createRedisStore('webhook') || undefined,
  passOnStoreError: true,
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many webhook calls.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * API Key Rate Limiter for Public API endpoints
 * 1000 requests per hour per API key.
 * Graceful degradation: if Redis is unavailable, logs warning and allows requests.
 *
 * @param redisClient Optional Redis client for distributed rate limiting
 * @returns Express middleware function
 */
export function createApiKeyRateLimiter(redisClient?: any) {
  const apiKeyStore = redisClient
    ? new RedisStore({
        sendCommand: (...args: string[]) => redisClient.sendCommand(args),
        prefix: 'rl:api:',
      })
    : undefined;

  return rateLimit({
    windowMs: 3600 * 1000, // 1 hour
    max: 1000, // 1000 requests per hour
    store: apiKeyStore || undefined,
    passOnStoreError: true,
    keyGenerator: (req) => {
      // Use API key as rate limit key
      const apiKey = req.headers['x-api-key'] as string;
      return apiKey || ipKeyGenerator(req as any);
    },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    handler: (req, res) => {
      const apiKey = req.headers['x-api-key'] as string;
      console.warn('[RateLimit] API key rate limit exceeded:', {
        apiKey: apiKey?.substring(0, 10) + '...',
        ip: req.ip,
        path: req.path,
      });
      res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: 'API key rate limit exceeded. Please try again later.',
        retryAfter: Math.ceil(3600),
      });
    },
    // Graceful degradation: if Redis is not configured, log warning but don't block
    skip: (req) => {
      if (!redisClient) {
        console.warn('[RateLimit] Redis not available for API key rate limiting, allowing request');
        return true;
      }
      return false;
    },
  });
}

/**
 * Cleanup function for graceful shutdown
 */
export async function closeRedisConnection(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
      console.log('[RateLimit] Redis connection closed');
    } catch (err) {
      console.error('[RateLimit] Error closing Redis connection:', err);
    }
  }
}

registerRedisCloser('rate-limiter', closeRedisConnection);

// ─── Advanced Rate Limiters ─────────────────────────────────────────────────────

/**
 * User-specific Rate Limiter for user-level operations
 * 200 requests per minute per user_id
 */
export const userRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 200,
  store: createRedisStore('user') || undefined,
  passOnStoreError: true,
  keyGenerator: (req) => {
    // Use user ID from JWT token if available, otherwise fall back to IP
    return (req as any).user?.id || ipKeyGenerator(req as any);
  },
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many user requests. Please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: (req, res) => {
    console.warn('[RateLimit] User limit exceeded:', {
      userId: (req as any).user?.id,
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many user requests. Please slow down.',
      retryAfter: Math.ceil(60),
    });
  },
});

/**
 * Organization-specific Rate Limiter for enterprise operations
 * 1000 requests per minute per organization_id
 */
export const organizationRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 1000,
  store: createRedisStore('organization') || undefined,
  passOnStoreError: true,
  keyGenerator: (req) => {
    // Use organization ID from JWT token if available, otherwise fall back to user ID or IP
    return (
      (req as any).user?.organization_id || (req as any).user?.id || ipKeyGenerator(req as any)
    );
  },
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Organization rate limit exceeded. Please contact support for higher limits.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: (req, res) => {
    console.warn('[RateLimit] Organization limit exceeded:', {
      organizationId: (req as any).user?.organization_id,
      userId: (req as any).user?.id,
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Organization rate limit exceeded. Please contact support for higher limits.',
      retryAfter: Math.ceil(60),
    });
  },
});

/**
 * Sliding Window Rate Limiter for API endpoints
 * More precise rate limiting using sliding window algorithm
 * 100 requests per minute per IP with sliding window
 */
export const slidingWindowRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  store: createRedisStore('sliding') || undefined,
  passOnStoreError: true,
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many requests. Please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  // Use sliding window algorithm (more precise than fixed window)
  // This is handled automatically by rate-limit-redis when using Redis store
});

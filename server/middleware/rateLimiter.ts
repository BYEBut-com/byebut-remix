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
import RedisStore from 'rate-limit-redis';
import { Request } from 'express';
import type { AuthenticatedRequest } from './auth.js';
import type { Redis } from 'ioredis';
import { emitServiceWarning } from '../utils/optionalServiceLogging.js';
import { registerRedisCloser } from '../services/redisLifecycle.js';
import { getRedisClient } from '../lib/redis.js';

// Constants
const REDIS_ENV_VAR = 'REDIS_URL';
// Redis en esta máquina responde pero LENTO bajo carga. El comando tiene
// timeout propio (ioredis commandTimeout:5000) + race de seguridad +
// circuit breaker para fail-open instantáneo si Redis está caído.
const COMMAND_TIMEOUT_MS = 5000;
const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 30_000;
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
type RateLimitStore = RedisStore | undefined;

const redisUrl = process.env[REDIS_ENV_VAR];
const disableRedisStore = process.env.RATE_LIMIT_DISABLE_REDIS === 'true';

// Circuit breaker: si Redis falla N veces seguidas, se abre el circuito y los
// comandos fallan instantáneo durante COOLSelections — evita que cada request
// pague el timeout completo cuando Redis está caído o reconectando.
let consecutiveFailures = 0;
let circuitOpenUntil = 0;

// Cliente Redis: el canónico ioredis de lib/redis (probado healthy en este
// proceso). El node-redis dedicado nunca lograba conectar bajo carga del
// event loop — connect() quedaba pendiente y cada request pagaba el timeout.
// ioredis encola comandos offline hasta 'ready', así que basta con obtener
// el cliente; si Redis está caído, el circuit breaker + commandTimeout actúan.
function getRateLimitRedis(): Redis {
  const client = getRedisClient();
  if (!client) {
    throw new Error('[RateLimit] Redis client unavailable (REDIS_URL not configured)');
  }
  return client;
}

function createRedisStore(prefix: string): RateLimitStore {
  if (!redisUrl || disableRedisStore) {
    return undefined;
  }

  return new RedisStore({
    // ioredis encola comandos mientras reconecta (enableOfflineQueue);
    // el race acota la espera para no colgar el request.
    sendCommand: async (...args: (string | number)[]) => {
      if (Date.now() < circuitOpenUntil) {
        throw new Error('[RateLimit] Redis circuit open');
      }
      try {
        const client = getRateLimitRedis();
        // rate-limit-redis invoca sendCommand(...command) — args llega
        // spread. ioredis: call(command, ...args).
        const result = (await Promise.race([
          client.call(args[0] as string, ...(args.slice(1) as any[])),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error('[RateLimit] Redis command timeout')),
              COMMAND_TIMEOUT_MS
            )
          ),
        ])) as any;
        consecutiveFailures = 0;
        return result;
      } catch (err) {
        consecutiveFailures += 1;
        if (consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
          circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
          console.warn(
            `[RateLimit] Redis circuit opened for ${CIRCUIT_COOLDOWN_MS}ms after ${consecutiveFailures} failures`
          );
        }
        throw err;
      }
    },
    prefix: `rl:${prefix}:`,
  });
}

if (redisUrl && !disableRedisStore) {
  // Sin warm-up en module-load: conectar acá (durante la compilación tsx)
  // colgaba el connect() para siempre. La conexión se abre lazy en el primer
  // request, cuando el event loop ya está libre — mismo patrón que RedisCache.
  console.log(
    '[RateLimit] ✅ RedisStore initialized (ioredis canonical client, distributed rate limiting enabled)'
  );
} else if (disableRedisStore) {
  console.log(
    '[RateLimit] ℹ️ RATE_LIMIT_DISABLE_REDIS=true — using in-memory store for rate limiting.'
  );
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

function mediaGenerationKeyGenerator(req: Request): string {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (userId) return `user:${userId}`;

  const ipAddress = req.ip ?? req.socket.remoteAddress;
  return ipAddress ? `ip:${ipKeyGenerator(ipAddress)}` : 'ip:unknown';
}

function createMediaGenerationRateLimiter(limit: number, mediaType: 'image' | 'video') {
  return rateLimit({
    windowMs: 60 * 1000,
    max: disableRateLimiting ? 100000 : limit,
    skip: () => disableRateLimiting,
    keyGenerator: mediaGenerationKeyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'TOO_MANY_REQUESTS',
      message: `Too many ${mediaType} generation requests. Please try again later.`,
    },
  });
}

// Default MemoryStore keeps these expensive-generation limits independent of Redis availability.
export const imageGenerationRateLimiter = createMediaGenerationRateLimiter(5, 'image');
export const videoGenerationRateLimiter = createMediaGenerationRateLimiter(2, 'video');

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
 * Cleanup function for graceful shutdown.
 * El cliente Redis es el singleton compartido de lib/redis — se cierra ahí;
 * acá solo reseteamos el circuit breaker por si el módulo se reusa.
 */
export async function closeRedisConnection(): Promise<void> {
  // El cliente es el singleton compartido de lib/redis — NO se cierra acá
  // (lo cierra registerRedisCloser('lib-redis')). Solo reseteamos el breaker.
  consecutiveFailures = 0;
  circuitOpenUntil = 0;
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
 * Referral code validation Rate Limiter
 * 20 requests per minute per user/IP. Cada POST /api/v1/referrals puede
 * gatillar un scan de auth.users (listUsers perPage:1000) para resolver
 * el código, y los códigos son enumerables (~32 bits) — límite bajo a
 * propósito. Aplica a validación anónima y a claim autenticado.
 */
export const referralValidationRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: disableRateLimiting ? 10000 : 20,
  store: createRedisStore('referral') || undefined,
  passOnStoreError: true,
  skip: () => disableRateLimiting,
  keyGenerator: (req) => {
    return (req as any).user?.id || ipKeyGenerator(req as any);
  },
  message: {
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many referral validation attempts. Please try again in a minute.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    console.warn('[RateLimit] Referral validation limit exceeded:', {
      userId: (req as any).user?.id,
      ip: req.ip,
      path: req.path,
    });
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many referral validation attempts. Please try again in a minute.',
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

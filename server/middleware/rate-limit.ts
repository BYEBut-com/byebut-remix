/**
 * Rate Limiting Middleware
 *
 * Redis-based rate limiting to prevent abuse and ensure fair resource usage.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Task: 1.11 Implement rate limiting
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §12.2 Security Implementation
 */

import { Request, Response, NextFunction } from 'express';
import { cacheIncrement, cacheGetCounter } from '../lib/redis';
import { logger } from '../services/logger';

// Constants
const DEFAULT_WINDOW_SECONDS = 60;
const DEFAULT_MAX_REQUESTS = 100;
const RATE_LIMIT_PREFIX = 'byebut:ratelimit';
const X_FORWARDED_FOR_HEADER = 'x-forwarded-for';
const USER_ID_HEADER = 'x-user-id';
const UNKNOWN_IP = 'unknown';
const CUSTOM_MESSAGE_DEFAULT = 'Too many requests, please try again later';

export interface RateLimitConfig {
  windowSeconds: number;
  maxRequests: number;
  message?: string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
}

export interface RateLimitKeyGenerator {
  (req: Request): string | null;
}

/**
 * Generate rate limit key based on IP address
 */
export function keyGeneratorIP(): RateLimitKeyGenerator {
  return (req: Request) => {
    const ip =
      (req.headers[X_FORWARDED_FOR_HEADER] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      UNKNOWN_IP;
    return `${RATE_LIMIT_PREFIX}:ip:${ip}`;
  };
}

/**
 * Generate rate limit key based on user ID
 */
export function keyGeneratorUser(): RateLimitKeyGenerator {
  return (req: Request) => {
    const userId = (req as any).user?.id;
    if (!userId) return null; // Skip if no user
    return `byebut:ratelimit:user:${userId}`;
  };
}

/**
 * Generate rate limit key based on user + endpoint
 */
export function keyGeneratorUserEndpoint(): RateLimitKeyGenerator {
  return (req: Request) => {
    const userId = (req as any).user?.id;
    if (!userId) return null;
    const endpoint = `${req.method}:${req.path}`;
    return `byebut:ratelimit:user-endpoint:${userId}:${endpoint}`;
  };
}

/**
 * Generate rate limit key based on API key
 */
export function keyGeneratorApiKey(): RateLimitKeyGenerator {
  return (req: Request) => {
    const apiKey = req.headers['x-api-key'] as string;
    if (!apiKey) return null;
    return `byebut:ratelimit:apikey:${apiKey}`;
  };
}

/**
 * Custom key generator combining multiple sources
 */
export function keyGeneratorCustom(
  fn: (req: Request) => string | null
): RateLimitKeyGenerator {
  return fn;
}

// ============================================
// RATE LIMIT MIDDLEWARE
// ============================================

/**
 * Create rate limit middleware
 * 
 * @param config - Rate limit configuration
 * @param keyGenerator - Function to generate rate limit key
 * 
 * @returns Express middleware
 * 
 * @example
 * // Limit by IP: 100 requests per minute
 * app.use(rateLimit(
 *   { windowSeconds: 60, maxRequests: 100 },
 *   keyGeneratorIP()
 * ));
 * 
 * @example
 * // Limit by user: 1000 requests per hour
 * app.use(rateLimit(
 *   { windowSeconds: 3600, maxRequests: 1000 },
 *   keyGeneratorUser()
 * ));
 */
export function rateLimit(
  config: RateLimitConfig,
  keyGenerator: RateLimitKeyGenerator
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const key = keyGenerator(req);

    // Skip rate limiting if key generator returns null
    if (!key) {
      return next();
    }

    try {
      // Increment counter (auto-expires after windowSeconds)
      const currentCount = await cacheIncrement(key, 1, config.windowSeconds);

      // Add rate limit headers
      res.setHeader('X-RateLimit-Limit', config.maxRequests);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, config.maxRequests - currentCount));
      res.setHeader(
        'X-RateLimit-Reset',
        Math.floor(Date.now() / 1000) + config.windowSeconds
      );

      // Check if limit exceeded
      if (currentCount > config.maxRequests) {
        logger.warn(
          `Rate limit exceeded for key: ${key} (${currentCount}/${config.maxRequests})`
        );

        res.setHeader('Retry-After', config.windowSeconds);

        return res.status(429).json({
          error: 'Too Many Requests',
          message: config.message || 'Rate limit exceeded. Please try again later.',
          retryAfter: config.windowSeconds,
        });
      }

      logger.debug(`Rate limit check passed: ${key} (${currentCount}/${config.maxRequests})`);
      next();
    } catch (error) {
      logger.error('Rate limit check failed:', error);
      // On error, allow request to proceed (fail open)
      next();
    }
  };
}

// ============================================
// PREDEFINED LIMITERS
// ============================================

/**
 * Standard limiter: 100 requests per minute by IP
 */
export function standardLimiter() {
  return rateLimit(
    {
      windowSeconds: 60,
      maxRequests: 100,
      message: 'Too many requests from this IP. Please try again in a minute.',
    },
    keyGeneratorIP()
  );
}

/**
 * Strict limiter: 10 requests per minute by IP
 * 
 * For sensitive endpoints (login, password reset, etc.)
 */
export function strictLimiter() {
  return rateLimit(
    {
      windowSeconds: 60,
      maxRequests: 10,
      message: 'Too many attempts. Please try again later.',
    },
    keyGeneratorIP()
  );
}

/**
 * Auth limiter: 5 attempts per 5 minutes
 * 
 * For login and registration endpoints
 */
export function authLimiter() {
  return rateLimit(
    {
      windowSeconds: 300,
      maxRequests: 5,
      message: 'Too many authentication attempts. Please try again after 5 minutes.',
    },
    keyGeneratorIP()
  );
}

/**
 * API limiter: 1000 requests per hour by user
 */
export function apiLimiter() {
  return rateLimit(
    {
      windowSeconds: 3600,
      maxRequests: 1000,
      message: 'API quota exceeded. Please upgrade your plan for higher limits.',
    },
    keyGeneratorUser()
  );
}

/**
 * Per-endpoint limiter: 100 requests per 10 minutes per user per endpoint
 */
export function perEndpointLimiter() {
  return rateLimit(
    {
      windowSeconds: 600,
      maxRequests: 100,
      message: 'Too many requests to this endpoint. Please try again later.',
    },
    keyGeneratorUserEndpoint()
  );
}

// ============================================
// HELPER: CREATE CUSTOM LIMITER
// ============================================

/**
 * Create a custom rate limiter
 * 
 * @param maxRequests - Max requests allowed
 * @param windowMinutes - Time window in minutes
 * @param keyGenerator - Key generation function
 * @param message - Optional error message
 * 
 * @returns Express middleware
 * 
 * @example
 * const limiter = createLimiter(
 *   50,              // 50 requests
 *   5,               // per 5 minutes
 *   keyGeneratorUser(),
 *   'Custom limit exceeded'
 * );
 * app.post('/api/sensitive', limiter, (req, res) => { ... });
 */
export function createLimiter(
  maxRequests: number,
  windowMinutes: number,
  keyGenerator: RateLimitKeyGenerator,
  message?: string
) {
  return rateLimit(
    {
      windowSeconds: windowMinutes * 60,
      maxRequests,
      message: message || `Rate limit exceeded (${maxRequests} requests per ${windowMinutes} minutes)`,
    },
    keyGenerator
  );
}

// ============================================
// EXPORT
// ============================================

export const rateLimitService = {
  middleware: rateLimit,
  keyGenerators: {
    ip: keyGeneratorIP,
    user: keyGeneratorUser,
    userEndpoint: keyGeneratorUserEndpoint,
    apiKey: keyGeneratorApiKey,
    custom: keyGeneratorCustom,
  },
  limiters: {
    standard: standardLimiter,
    strict: strictLimiter,
    auth: authLimiter,
    api: apiLimiter,
    perEndpoint: perEndpointLimiter,
  },
  create: createLimiter,
};

export default rateLimitService;

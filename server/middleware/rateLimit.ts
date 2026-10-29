/**
 * Rate Limiting Middleware
 *
 * Limits autonomous agent executions per user to prevent abuse
 * Quotas based on subscription plan
 */

import type { Request, Response, NextFunction } from 'express';

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

interface RateLimitStore {
  [key: string]: {
    count: number;
    resetTime: number;
  };
}

const store: RateLimitStore = {};

const configs: Record<string, RateLimitConfig> = {
  free: { windowMs: 60000, maxRequests: 10 }, // 10 requests per minute
  basic: { windowMs: 60000, maxRequests: 50 }, // 50 requests per minute
  pro: { windowMs: 60000, maxRequests: 200 }, // 200 requests per minute
  enterprise: { windowMs: 60000, maxRequests: 1000 }, // 1000 requests per minute
};

/**
 * Rate limit middleware for autonomous agent endpoints
 */
export function rateAutonomousAgent(req: Request, res: Response, next: NextFunction): void {
  const user = (req as any).user;
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const userId = user.id;
  const plan = user.plan || 'free';
  let config: RateLimitConfig;

  switch (plan) {
    case 'basic':
      config = { windowMs: 60000, maxRequests: 50 };
      break;
    case 'pro':
      config = { windowMs: 60000, maxRequests: 200 };
      break;
    case 'enterprise':
      config = { windowMs: 60000, maxRequests: 1000 };
      break;
    default:
      config = { windowMs: 60000, maxRequests: 10 };
      break;
  }

  const now = Date.now();
  const userStore: { count: number; resetTime: number } = store[userId] ?? {
    count: 0,
    resetTime: now + config.windowMs,
  };

  // Reset window if expired
  if (now > userStore.resetTime) {
    userStore.count = 0;
    userStore.resetTime = now + config.windowMs;
  }

  // Check limit
  if (userStore.count >= config.maxRequests) {
    const retryAfter = Math.ceil((userStore.resetTime - now) / 1000);
    res.setHeader('Retry-After', retryAfter.toString());
    res.status(429).json({
      error: 'Rate limit exceeded',
      retryAfter,
      message: `Too many autonomous agent requests. Try again in ${retryAfter} seconds.`,
    });
    return;
  }

  // Increment count
  userStore.count += 1;
  store[userId] = userStore;

  next();
}

/**
 * Rate limit middleware for specific endpoints
 */
export function rateLimit(options: RateLimitConfig) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as any).user;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const config: RateLimitConfig = options ?? { windowMs: 60000, maxRequests: 60 };
    const userId = user.id;
    const now = Date.now();
    const userStore: { count: number; resetTime: number } = store[userId] ?? {
      count: 0,
      resetTime: now + config.windowMs,
    };

    // Reset window if expired
    if (now > userStore.resetTime) {
      userStore.count = 0;
      userStore.resetTime = now + config.windowMs;
    }

    // Check limit
    if (userStore.count >= config.maxRequests) {
      const retryAfter = Math.ceil((userStore.resetTime - now) / 1000);
      res.setHeader('Retry-After', retryAfter.toString());
      res.status(429).json({
        error: 'Rate limit exceeded',
        retryAfter,
      });
      return;
    }

    // Increment count
    userStore.count += 1;
    store[userId] = userStore;

    next();
  };
}

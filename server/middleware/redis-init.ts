/**
 * Redis Initialization Middleware
 * 
 * Initializes Redis connection pool on server startup and adds it to request context.
 * 
 * Task: 1.7 Set up Redis cache infrastructure
 */

import { Request, Response, NextFunction } from 'express';
import { getRedisClient, isRedisAvailable, checkRedisHealth } from '../lib/redis';
import { logger } from '../services/logger';

/**
 * Initialize Redis connection pool
 * 
 * Call this middleware early in your app initialization
 */
export function initializeRedis() {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Only initialize once (skip on subsequent requests)
    if ((global as any).__redisInitialized) {
      return next();
    }

    try {
      const redis = getRedisClient();
      if (redis) {
        const healthy = await checkRedisHealth();
        if (healthy) {
          logger.info('✅ Redis pool initialized and healthy');
          (global as any).__redisInitialized = true;
        } else {
          logger.warn('⚠️ Redis pool initialized but unhealthy (running in degraded mode)');
          (global as any).__redisInitialized = true;
        }
      } else {
        logger.warn('⚠️ Redis unavailable (running without cache)');
        (global as any).__redisInitialized = true;
      }
    } catch (error) {
      logger.error('Failed to initialize Redis:', error);
      (global as any).__redisInitialized = true;
    }

    next();
  };
}

/**
 * Health check endpoint for Redis
 * 
 * Returns 200 if Redis is healthy, 503 otherwise
 */
export async function redisHealthCheck(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const available = isRedisAvailable();
  if (!available) {
    return res.status(503).json({
      status: 'error',
      message: 'Redis is unavailable',
    });
  }

  try {
    const healthy = await checkRedisHealth();
    if (healthy) {
      return res.status(200).json({
        status: 'ok',
        message: 'Redis is healthy',
      });
    } else {
      return res.status(503).json({
        status: 'error',
        message: 'Redis is unhealthy',
      });
    }
  } catch (error) {
    logger.error('Redis health check error:', error);
    return res.status(503).json({
      status: 'error',
      message: 'Redis health check failed',
    });
  }
}

/**
 * Attach Redis client to request context
 * 
 * Makes redis service available as req.redis in all routes
 */
export function attachRedisToRequest() {
  return (req: Request, res: Response, next: NextFunction) => {
    const redis = getRedisClient();
    (req as any).redis = redis;
    next();
  };
}

/**
 * ByeBut Backend – Redis Health Check Service
 *
 * Verifica el estado de conexión Redis con degradación elegante.
 * Si Redis no está configurado o no responde, el sistema continúa funcionando
 * pero reporta estado "degraded" en el health check.
 */

import { getRedisClient } from '../utils/redis.js';
import { emitServiceWarning } from '../utils/optionalServiceLogging.js';
import { logger } from './logger.js';

export interface RedisHealthResult {
  status: 'healthy' | 'unhealthy' | 'not_configured' | 'degraded';
  latencyMs?: number;
  message?: string;
  configured: boolean;
}

export async function checkRedisHealth(): Promise<RedisHealthResult> {
  const start = Date.now();

  // Check if REDIS_URL is configured (handle empty string)
  if (!process.env.REDIS_URL || process.env.REDIS_URL.trim() === '') {
    emitServiceWarning(
      'RedisHealth',
      'REDIS_URL not configured - Redis is optional, system will work without caching',
      { required: false }
    );
    return {
      status: 'not_configured',
      message: 'REDIS_URL not configured. Redis is optional - system works without caching.',
      configured: false,
    };
  }

  try {
    const client = await getRedisClient();

    if (!client) {
      const latencyMs = Date.now() - start;
      logger.warn('[RedisHealth] Redis client initialization failed', { latencyMs });
      return {
        status: 'degraded',
        latencyMs,
        message: 'Redis client initialization failed. System will work without caching.',
        configured: true,
      };
    }

    // Simple PING command to verify connection
    const response = await client.ping();

    if (response === 'PONG') {
      const latencyMs = Date.now() - start;
      logger.info('[RedisHealth] Redis connection healthy', { latencyMs });
      return {
        status: 'healthy',
        latencyMs,
        message: 'Redis connection responsive',
        configured: true,
      };
    } else {
      const latencyMs = Date.now() - start;
      logger.warn('[RedisHealth] Redis returned unexpected response', { response, latencyMs });
      return {
        status: 'degraded',
        latencyMs,
        message: `Redis returned unexpected response: ${response}`,
        configured: true,
      };
    }
  } catch (err) {
    const latencyMs = Date.now() - start;
    const errorMessage = err instanceof Error ? err.message : String(err);

    // Redis failure is not critical - system should continue working without caching
    logger.warn('[RedisHealth] Redis connection failed - system will work without caching', {
      error: errorMessage,
      latencyMs,
    });

    return {
      status: 'degraded',
      latencyMs,
      message: `Redis connection failed: ${errorMessage}. System will work without caching.`,
      configured: true,
    };
  }
}

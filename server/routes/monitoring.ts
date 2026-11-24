/**
 * Monitoring Routes - Security Metrics & Health Checks
 *
 * Purpose:
 * - Expose security metrics for alerting and dashboards
 * - Health checks for Redis, R2, database
 * - Webhook nonce cache statistics
 * - Ed25519 verification statistics
 *
 * Requirements: P1 - Monitoring & Observability
 */

import { Router, Request, Response } from 'express';
import { getCacheStats, checkNonceCacheHealth } from '../utils/nonceCache.js';
import { checkRedisHealth } from '../utils/redis.js';
import { checkR2Health } from '../utils/r2Storage.js';
import { getDeviceVerificationStats } from '../middleware/ed25519Verification.js';

const router = Router();

// ============================================
// GET /api/monitoring/health
// Overall system health check
// ============================================

router.get('/health', async (req: Request, res: Response) => {
  try {
    const [redisHealth, r2Health, nonceCacheHealth] = await Promise.all([
      checkRedisHealth(),
      checkR2Health(),
      Promise.resolve(checkNonceCacheHealth()),
    ]);

    const overallStatus =
      redisHealth.status === 'healthy' &&
      r2Health.status === 'healthy' &&
      nonceCacheHealth.status !== 'critical'
        ? 'healthy'
        : redisHealth.status === 'unhealthy' || r2Health.status === 'unhealthy'
          ? 'unhealthy'
          : 'degraded';

    res.json({
      status: overallStatus,
      timestamp: new Date().toISOString(),
      components: {
        redis: redisHealth,
        r2: r2Health,
        nonceCache: nonceCacheHealth,
      },
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Health check error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
    });
  }
});

// ============================================
// GET /api/monitoring/security
// Security metrics
// ============================================

router.get('/security', async (req: Request, res: Response) => {
  try {
    const nonceCacheStats = getCacheStats();

    res.json({
      timestamp: new Date().toISOString(),
      webhooks: {
        nonceCache: {
          size: nonceCacheStats.size,
          maxSize: nonceCacheStats.maxSize,
          utilization: `${((nonceCacheStats.size / nonceCacheStats.maxSize) * 100).toFixed(2)}%`,
          hitRate: `${nonceCacheStats.hitRate.toFixed(2)}%`,
          duplicateRate: `${nonceCacheStats.duplicateRate.toFixed(2)}%`,
          metrics: nonceCacheStats.metrics,
        },
      },
      // Add more security metrics here as needed
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Security metrics error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ============================================
// GET /api/monitoring/webhooks
// Webhook-specific metrics
// ============================================

router.get('/webhooks', async (req: Request, res: Response) => {
  try {
    const cacheStats = getCacheStats();
    const cacheHealth = checkNonceCacheHealth();

    res.json({
      timestamp: new Date().toISOString(),
      cache: {
        status: cacheHealth.status,
        size: cacheStats.size,
        maxSize: cacheStats.maxSize,
        utilization: `${((cacheStats.size / cacheStats.maxSize) * 100).toFixed(2)}%`,
        ttlMs: cacheStats.ttlMs,
      },
      metrics: {
        totalRequests: cacheStats.metrics.hits + cacheStats.metrics.misses,
        cacheHits: cacheStats.metrics.hits,
        cacheMisses: cacheStats.metrics.misses,
        hitRate: `${cacheStats.hitRate.toFixed(2)}%`,
        duplicatesDetected: cacheStats.metrics.duplicates,
        duplicateRate: `${cacheStats.duplicateRate.toFixed(2)}%`,
        noncesSaved: cacheStats.metrics.sets,
      },
      health: {
        status: cacheHealth.status,
        oldestNonceAgeMs: cacheHealth.oldestAgeMs,
      },
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Webhook metrics error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ============================================
// GET /api/monitoring/devices/:deviceId
// Device verification statistics
// ============================================

router.get('/devices/:deviceId', (req: Request, res: Response) => {
  try {
    const deviceId = req.params.deviceId as string;

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: 'Device ID is required',
      });
    }

    const stats = getDeviceVerificationStats(deviceId);

    res.json({
      deviceId,
      timestamp: new Date().toISOString(),
      verification: {
        failureCount: stats.failureCount,
        lastFailure: stats.lastFailure ? new Date(stats.lastFailure).toISOString() : null,
        isBlocked: stats.isBlocked,
        blockedUntil: stats.blockedUntil,
      },
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Device metrics error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }

  return;
});

// ============================================
// GET /api/monitoring/redis
// Redis connection and performance metrics
// ============================================

router.get('/redis', async (req: Request, res: Response) => {
  try {
    const health = await checkRedisHealth();

    res.json({
      timestamp: new Date().toISOString(),
      status: health.status,
      latencyMs: health.latency_ms,
      error: health.error,
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Redis metrics error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
    });
  }
});

// ============================================
// GET /api/monitoring/r2
// R2 storage health check
// ============================================

router.get('/r2', async (req: Request, res: Response) => {
  try {
    const health = await checkR2Health();

    res.json({
      timestamp: new Date().toISOString(),
      status: health.status,
      bucket: health.bucket,
      reason: health.reason,
      error: health.error,
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ R2 metrics error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
    });
  }
});

export default router;

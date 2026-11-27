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
import axios from 'axios';
import { getCacheStats, checkNonceCacheHealth } from '../utils/nonceCache.js';
import { checkRedisHealth } from '../utils/redis.js';
import { checkR2Health } from '../utils/r2Storage.js';
import { getDeviceVerificationStats } from '../middleware/ed25519Verification.js';
import { requireAdmin } from '../middleware/auth.js';
import { checkDatabaseHealth } from '../services/dbCheck.js';
import { getAuthMetrics } from '../middleware/metrics.js';

const router = Router();

// Telemetría interna (Redis/R2/nonce cache/ed25519): solo admins.
// Antes estaba público — exponía estado de seguridad e infra.
router.use(requireAdmin);

// Health del Rust sidecar principal (:8080 por defecto, override con
// RUST_SIDECAR_URL). Timeout corto: el dashboard consulta cada ~30s.
const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const SIDECAR_HEALTH_TIMEOUT_MS = 2_000;

interface ComponentHealth {
  status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  latency?: number;
  error?: string;
  lastCheck?: string;
}

async function checkRustSidecarHealth(): Promise<ComponentHealth> {
  const started = Date.now();
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}/health`, {
      timeout: SIDECAR_HEALTH_TIMEOUT_MS,
      headers: {
        ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
      },
      validateStatus: () => true,
    });
    const latency = Date.now() - started;
    if (response.status === 200) {
      return { status: 'healthy', latency, lastCheck: new Date().toISOString() };
    }
    return {
      status: 'degraded',
      latency,
      error: `HTTP ${response.status}`,
      lastCheck: new Date().toISOString(),
    };
  } catch (error: any) {
    return {
      status: 'unhealthy',
      error: error?.code === 'ECONNABORTED' ? 'timeout' : error?.message || 'unreachable',
      lastCheck: new Date().toISOString(),
    };
  }
}

async function checkDatabaseComponent(): Promise<ComponentHealth> {
  const result = await checkDatabaseHealth();
  const latency = result.latencyMs;
  if (result.status === 'healthy') {
    return { status: 'healthy', latency, lastCheck: new Date().toISOString() };
  }
  if (result.status === 'not_configured') {
    return {
      status: 'unknown',
      error: result.message || 'DATABASE_URL not configured',
      lastCheck: new Date().toISOString(),
    };
  }
  return {
    status: 'unhealthy',
    latency,
    error: result.message,
    lastCheck: new Date().toISOString(),
  };
}

// Self-check del backend Express que sirve este endpoint: si el request
// llegó hasta acá, el proceso está vivo y respondiendo.
function checkSelfHealth(): ComponentHealth & { uptimeSeconds: number } {
  return {
    status: 'healthy',
    latency: 0,
    uptimeSeconds: Math.round(process.uptime()),
    lastCheck: new Date().toISOString(),
  };
}

// ============================================
// GET /api/monitoring/health
// Overall system health check
// ============================================

router.get('/health', async (req: Request, res: Response) => {
  try {
    const [redisHealth, r2Health, nonceCacheHealth, databaseHealth, rustSidecarHealth] =
      await Promise.all([
        checkRedisHealth(),
        checkR2Health(),
        Promise.resolve(checkNonceCacheHealth()),
        checkDatabaseComponent(),
        checkRustSidecarHealth(),
      ]);

    // Normalizar a ComponentHealth: el front espera {status, latency?, error?}.
    // 'not_configured'/'unknown' cuenta como no-healthy pero no tumba el
    // overall a unhealthy por sí solo.
    const redisComponent: ComponentHealth = {
      status:
        redisHealth.status === 'healthy'
          ? 'healthy'
          : redisHealth.status === 'unhealthy'
            ? 'unhealthy'
            : 'degraded',
      latency: redisHealth.latency_ms,
      error: redisHealth.error,
      lastCheck: new Date().toISOString(),
    };
    const r2Component: ComponentHealth = {
      status:
        r2Health.status === 'healthy'
          ? 'healthy'
          : r2Health.status === 'unhealthy'
            ? 'unhealthy'
            : 'degraded',
      error: r2Health.error || r2Health.reason,
      lastCheck: new Date().toISOString(),
    };
    const nonceComponent: ComponentHealth = {
      status:
        nonceCacheHealth.status === 'healthy'
          ? 'healthy'
          : nonceCacheHealth.status === 'critical'
            ? 'unhealthy'
            : 'degraded',
      lastCheck: new Date().toISOString(),
    };
    const nextjsComponent = checkSelfHealth();

    const components = [
      redisComponent,
      r2Component,
      databaseHealth,
      rustSidecarHealth,
      nextjsComponent,
      nonceComponent,
    ];
    const anyUnhealthy = components.some((c) => c.status === 'unhealthy');
    const anyNotHealthy = components.some((c) => c.status !== 'healthy');
    const overallStatus = anyUnhealthy ? 'unhealthy' : anyNotHealthy ? 'degraded' : 'healthy';

    res.json({
      status: overallStatus,
      timestamp: new Date().toISOString(),
      components: {
        redis: redisComponent,
        r2: r2Component,
        nonceCache: nonceComponent,
        database: databaseHealth,
        rustSidecar: rustSidecarHealth,
        nextjs: nextjsComponent,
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
    // Métricas de auth reales: las cuenta metricsCollector sobre TODOS los
    // requests con header Authorization (401/403 = fallos de validación).
    // null cuando todavía no hubo intentos autenticados (sin inventar).
    const auth = getAuthMetrics();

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
      auth: {
        jwtValidationRate: auth.jwtValidationRate,
        authFailureRate: auth.authFailureRate,
        attempts: auth.attempts,
        failures: auth.failures,
        // No hay un contador separado de errores JWT de dispositivos —
        // deviceJWTErrors queda null ("no disponible") en vez de inventar.
        deviceJWTErrors: null,
      },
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

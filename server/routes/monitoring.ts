/**
 * ByeBut Backend - Monitoring & Logging Routes
 *
 * Development dashboard monitoring endpoints.
 * All routes require authentication for security.
 *
 * Endpoints:
 *   GET    /api/monitoring/logs         - Get recent application logs
 *   GET    /api/monitoring/errors      - Get recent errors
 *   GET    /api/monitoring/performance - Get performance metrics
 *   GET    /api/monitoring/requests    - Get API request logs
 *   GET    /api/monitoring/database    - Get database performance stats
 *   GET    /api/monitoring/sidecar     - Get Rust sidecar status
 */

import express, { Request, Response } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { getPoolStats } from '../services/dbPool.js';
import { rustBridge } from '../index.js';
import { getMetrics } from '../middleware/metrics.js';

const router = express.Router();

// Public routes (no authentication required)
const publicRouter = express.Router();

// Admin routes (require authentication and admin role)
const adminRouter = express.Router();
adminRouter.use(requireAuth);
adminRouter.use(requireRole('admin'));

// In-memory log storage (in production, use proper log aggregation)
const errorLogs: Array<{
  timestamp: string;
  level: string;
  message: string;
  context?: Record<string, any>;
}> = [];
const MAX_ERROR_LOGS = 100;

const performanceMetrics: Array<{
  timestamp: string;
  endpoint: string;
  duration: number;
  status: number;
}> = [];
const MAX_PERFORMANCE_METRICS = 200;

/**
 * GET /api/monitoring/logs
 * Get recent application logs
 */
adminRouter.get('/logs', async (req: Request, res: Response) => {
  try {
    const { limit = 50, level } = req.query;
    const userId = req.user!.id;

    logger.info('Monitoring logs accessed', { userId });

    // In a real implementation, this would query a log aggregation system
    // For now, return a sample of recent logs
    const logs = [
      {
        timestamp: new Date(Date.now() - 300000).toISOString(),
        level: 'info',
        message: 'Server started successfully',
        context: { port: 3001 },
      },
      {
        timestamp: new Date(Date.now() - 240000).toISOString(),
        level: 'info',
        message: 'Database pool initialized',
        context: { poolSize: 10 },
      },
      {
        timestamp: new Date(Date.now() - 180000).toISOString(),
        level: 'info',
        message: 'Rust sidecar connected',
        context: { url: process.env.RUST_SIDECAR_URL || 'http://localhost:8080' },
      },
    ];

    res.status(200).json({
      logs: logs.slice(0, Number(limit)),
      total: logs.length,
    });
  } catch (error) {
    console.error('[Monitoring] Logs error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch logs' });
  }
});

/**
 * GET /api/monitoring/errors
 * Get recent error logs
 */
adminRouter.get('/errors', async (req: Request, res: Response) => {
  try {
    const { limit = 50 } = req.query;
    const userId = req.user!.id;

    logger.info('Monitoring errors accessed', { userId });

    res.status(200).json({
      errors: errorLogs.slice(-Number(limit)),
      total: errorLogs.length,
    });
  } catch (error) {
    console.error('[Monitoring] Errors error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch errors' });
  }
});

/**
 * GET /api/monitoring/performance
 * Get performance metrics
 */
adminRouter.get('/performance', async (req: Request, res: Response) => {
  try {
    const { limit = 100 } = req.query;
    const userId = req.user!.id;

    logger.info('Monitoring performance accessed', { userId });

    // Get metrics from middleware
    const middlewareMetrics = getMetrics();

    // Calculate average response time from middleware metrics
    const middlewareValues = Object.values(middlewareMetrics);
    const avgDuration = middlewareValues.length > 0
      ? middlewareValues.reduce((sum, m) => sum + m.avg, 0) / middlewareValues.length
      : 0;

    // Calculate error rate from middleware metrics (assuming 4xx/5xx are errors)
    const totalRequests = middlewareValues.reduce((sum, m) => sum + m.count, 0);
    const errorCount = 0; // Would need to track this separately
    const errorRate = totalRequests > 0 ? (errorCount / totalRequests) * 100 : 0;

    res.status(200).json({
      metrics: middlewareMetrics,
      summary: {
        total_requests: totalRequests,
        avg_duration_ms: avgDuration.toFixed(2),
        error_rate_percent: errorRate.toFixed(2),
        endpoints: Object.keys(middlewareMetrics).length,
      },
    });
  } catch (error) {
    console.error('[Monitoring] Performance error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch performance metrics' });
  }
});

/**
 * GET /api/monitoring/requests
 * Get API request logs
 */
adminRouter.get('/requests', async (req: Request, res: Response) => {
  try {
    const { limit = 50, endpoint } = req.query;
    const userId = req.user!.id;

    logger.info('Monitoring requests accessed', { userId });

    // In a real implementation, this would query request logs from storage
    // For now, return sample data
    const requests = [
      {
        timestamp: new Date(Date.now() - 60000).toISOString(),
        method: 'GET',
        path: '/api/organizations',
        status: 200,
        duration: 45,
        userId,
      },
      {
        timestamp: new Date(Date.now() - 120000).toISOString(),
        method: 'POST',
        path: '/api/devices/register',
        status: 201,
        duration: 120,
        userId,
      },
    ];

    let filtered = requests;
    if (endpoint) {
      filtered = requests.filter(r => r.path.includes(String(endpoint)));
    }

    res.status(200).json({
      requests: filtered.slice(0, Number(limit)),
      total: filtered.length,
    });
  } catch (error) {
    console.error('[Monitoring] Requests error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch request logs' });
  }
});

/**
 * GET /api/monitoring/database
 * Get database performance stats
 */
adminRouter.get('/database', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    logger.info('Monitoring database accessed', { userId });

    const poolStats = getPoolStats();

    res.status(200).json({
      pool: poolStats,
      health: {
        status: poolStats.totalCount > 0 ? 'healthy' : 'unhealthy',
        activeConnections: poolStats.totalCount - poolStats.idleCount,
        idleConnections: poolStats.idleCount,
        totalConnections: poolStats.totalCount,
      },
    });
  } catch (error) {
    console.error('[Monitoring] Database error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch database stats' });
  }
});

/**
 * GET /api/monitoring/sidecar
 * Get Rust sidecar status and metrics
 */
adminRouter.get('/sidecar', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    logger.info('Monitoring sidecar accessed', { userId });

    const health = await rustBridge.healthCheck();
    const metrics = rustBridge.getMetrics();

    res.status(200).json({
      health,
      metrics: {
        ...metrics,
        sidecar_unreachable: metrics.sidecarUnreachableCount,
      },
      status: health.status === 'ok' ? 'healthy' : 'unhealthy',
    });
  } catch (error) {
    console.error('[Monitoring] Sidecar error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch sidecar status' });
  }
});

/**
 * GET /api/monitoring/sidecar/public
 * Get Rust sidecar status for public consumption (no auth required)
 * This endpoint is used by the frontend to show degraded state to users
 */
publicRouter.get('/sidecar/public', async (req: Request, res: Response) => {
  try {
    const sidecarStatus = await rustBridge.getSidecarStatus();
    
    res.status(200).json({
      status: sidecarStatus.status,
      last_check: sidecarStatus.lastCheck,
      unreachable_count: sidecarStatus.unreachableCount,
      success_rate: sidecarStatus.successRate,
      average_latency_ms: sidecarStatus.averageLatencyMs,
    });
  } catch (error) {
    console.error('[Monitoring] Public sidecar status error:', error);
    res.status(200).json({
      status: 'down',
      last_check: new Date().toISOString(),
      unreachable_count: 0,
      success_rate: 0,
      average_latency_ms: 0,
    });
  }
});

/**
 * GET /api/monitoring/summary
 * Get overall system summary
 */
adminRouter.get('/summary', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    logger.info('Monitoring summary accessed', { userId });

    const poolStats = getPoolStats();
    const rustHealth = await rustBridge.healthCheck().catch(() => ({ status: 'error' }));
    const rustMetrics = rustBridge.getMetrics();

    const recentMetrics = performanceMetrics.slice(-100);
    const avgDuration = recentMetrics.length > 0
      ? recentMetrics.reduce((sum, m) => sum + m.duration, 0) / recentMetrics.length
      : 0;

    res.status(200).json({
      timestamp: new Date().toISOString(),
      system: {
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        node_version: process.version,
        platform: process.platform,
      },
      database: {
        status: poolStats.totalCount > 0 ? 'healthy' : 'unhealthy',
        connections: poolStats,
      },
      rust_sidecar: {
        status: rustHealth.status === 'ok' ? 'healthy' : 'unhealthy',
        metrics: rustMetrics,
      },
      performance: {
        avg_response_time_ms: avgDuration.toFixed(2),
        recent_requests: recentMetrics.length,
        error_rate: recentMetrics.length > 0
          ? ((recentMetrics.filter(m => m.status >= 400).length / recentMetrics.length) * 100).toFixed(2)
          : '0',
      },
      logs: {
        recent_errors: errorLogs.length,
        max_stored: MAX_ERROR_LOGS,
      },
    });
  } catch (error) {
    console.error('[Monitoring] Summary error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch summary' });
  }
});

// Helper function to calculate percentiles
function calculatePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((percentile / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

// Mount both routers
router.use('/', publicRouter);
router.use('/', adminRouter);

// Export functions to allow other parts of the app to log metrics
export function logPerformanceMetric(endpoint: string, duration: number, status: number) {
  performanceMetrics.push({
    timestamp: new Date().toISOString(),
    endpoint,
    duration,
    status,
  });

  if (performanceMetrics.length > MAX_PERFORMANCE_METRICS) {
    performanceMetrics.shift();
  }
}

export function logError(level: string, message: string, context?: Record<string, any>) {
  errorLogs.push({
    timestamp: new Date().toISOString(),
    level,
    message,
    context,
  });

  if (errorLogs.length > MAX_ERROR_LOGS) {
    errorLogs.shift();
  }
}

export default router;

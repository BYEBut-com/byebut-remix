import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { Pool } from 'pg';
import {
  apoptosisRateLimiter,
  recordApoptosisSuccess,
  recordApoptosisFailure,
} from '../middleware/apoptosisRateLimiter';
import { logBiologicalAction } from '../services/biologicalAuditLogger';
import { evaluateMetricsForAlerts, emitBiologicalAlert } from '../services/biologicalAlertService';
import { checkFeatureFlag } from '../middleware/featureFlags.js';
import {
  extractTenantId,
  optionalMultiTenant,
  requireMultiTenant,
} from '../middleware/extractTenantId.js';
import { logger } from '../services/logger.js';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { requireAuth } from '../middleware/auth.js';
import { RUST_SIDECAR_URL_CLEAN } from '../config/sidecar.js';

// Base del monolito Rust (:8080 por default, override por env) — antes
// estaba hardcodeado localhost:8080 en cada fetch.
const SIDECAR = RUST_SIDECAR_URL_CLEAN;

// Rate limiter Map for policy execution (TODO: replace with Redis on 2027-01-01)
const policyExecutionRateLimiter = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute
const RATE_LIMIT_MAX_EXECUTIONS = 5;

// === ZOD SCHEMAS ===

// Phase 1-3 schemas (existing)
const CheckpointSchema = z.object({
  process_event: z.object({
    input_energy: z.number(),
    stage_outputs: z.array(z.number()),
    stage_leakage: z.array(z.number()),
    stage_errors: z.array(z.boolean()),
  }),
});

const ManualApoptosisSchema = z.object({
  component: z.string(),
  reason: z.string(),
  should_restart: z.boolean(),
});

const OctopusDistributeSchema = z.object({
  task: z.object({
    task_id: z.string().uuid().optional(),
    category: z.string(),
    payload: z.any(),
    priority: z.number().min(1).max(10),
  }),
});

const SharkScanSchema = z.object({
  target_path: z.string(),
  file_extensions: z.array(z.string()),
});

// Phase 4: Historical Metrics
const HistoryBodySchema = z.object({
  device_id: z.string().uuid().optional(),
  window_days: z.number().min(1).max(90).default(30),
  metrics: z.array(z.string()).optional(),
});

const TrendingQuerySchema = z.object({
  device_id: z.string().uuid().optional(),
  window_days: z.number().min(1).max(90).default(30),
});

// Phase 5: Predictions
const PredictionBodySchema = z.object({
  device_id: z.string().uuid().optional(),
  horizon_hours: z.number().min(1).max(168).default(24),
  model: z.enum(['arima', 'linear']).default('arima'),
});

const PredictionCacheQuerySchema = z.object({
  device_id: z.string().uuid(),
  limit: z.number().min(1).max(100).default(10),
});

// Phase 6: Recovery Policies
const PolicyTriggerSchema = z.object({
  metric: z.string(),
  operator: z.enum(['>', '<', '>=', '<=', '==', '!=']),
  threshold: z.number(),
  duration_minutes: z.number().min(1).optional(),
});

const CreateRecoveryPolicySchema = z.object({
  name: z.string().min(1).max(255),
  trigger_conditions: z.object({
    rules: z.array(PolicyTriggerSchema).min(1),
    logic: z.enum(['AND', 'OR']).default('AND'),
  }),
  actions: z.array(z.string()).min(1),
});

const SimulatePolicySchema = z.object({
  device_id: z.string().uuid(),
});

const ExecutePolicyBodySchema = z.object({
  device_id: z.string().uuid(),
  confirmed: z.boolean(),
});

// Phase 8: Multi-Tenant
const CreateOrganizationSchema = z.object({
  name: z.string().min(1).max(255),
  plan: z.enum(['free', 'pro', 'enterprise']).default('free'),
});

const InviteOrgMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['admin', 'member', 'viewer']).default('member'),
});

// === ROUTER ===

const router = Router();

router.use(requireAuth);

// === HELPER FUNCTIONS ===

/**
 * Check policy execution rate limit (in-memory, temporary)
 * TODO: Replace with Redis on 2027-01-01, dueño: @devops, fecha: 2027-01-01
 */
function checkPolicyExecutionRateLimit(userId: string): boolean {
  const now = Date.now();
  const userLimit = policyExecutionRateLimiter.get(userId);

  if (!userLimit) {
    policyExecutionRateLimiter.set(userId, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (now > userLimit.resetTime) {
    policyExecutionRateLimiter.set(userId, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (userLimit.count >= RATE_LIMIT_MAX_EXECUTIONS) {
    return false;
  }

  userLimit.count++;
  return true;
}

/**
 * Proxy request to Rust sidecar with error handling
 */
async function proxyToRust<T>(
  rustBridge: RustSidecarBridge,
  method: 'GET' | 'POST',
  endpoint: string,
  payload?: unknown,
  timeoutMs?: number
): Promise<T> {
  try {
    return await rustBridge.proxyRequest<T>(method, endpoint, payload, timeoutMs);
  } catch (error) {
    logger.error('Rust sidecar proxy failed', error, { method, endpoint });
    throw new Error('Rust sidecar unavailable');
  }
}

// === EXISTING ROUTES (Phases 1-3) ===

// GET /api/v1/biological/mitochondrial/health
router.get('/mitochondrial/health', async (req: Request, res: Response) => {
  try {
    const response = await fetch(SIDECAR + '/api/biological/mitochondrial/health', {
      method: 'GET',
    });

    const data = await response.json();

    // Evaluate metrics for alerts
    if (data && typeof data === 'object') {
      const alerts = evaluateMetricsForAlerts(
        data as Record<string, number>,
        'mitochondrial',
        (req as any).user?.id
      );

      // Emit alerts (async, non-blocking)
      alerts.forEach((alert) => {
        emitBiologicalAlert(alert);
      });

      // Include alerts in response
      (data as any).alerts = alerts;
    }

    res.json(data);
  } catch (error) {
    logger.error('Mitochondrial health error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }
});

// DEPRECATED: Use /api/v1/biological/mitochondrial/health instead
// Alias for backward compatibility - added 2026-10-15
// TODO: Remove after 2027-01-01
router.get('/status', async (req: Request, res: Response) => {
  logger.warn('DEPRECATED_ROUTE_USED', {
    old_route: '/api/v1/biological/status',
    new_route: '/api/v1/biological/mitochondrial/health',
    user_id: (req as any).user?.id || 'anonymous',
    ip: req.ip || 'unknown',
    timestamp: new Date().toISOString(),
  });

  // Call the same handler as /mitochondrial/health
  try {
    const response = await fetch(SIDECAR + '/api/biological/mitochondrial/health', {
      method: 'GET',
    });

    const data = await response.json();

    // Evaluate metrics for alerts
    if (data && typeof data === 'object') {
      const alerts = evaluateMetricsForAlerts(
        data as Record<string, number>,
        'mitochondrial',
        (req as any).user?.id
      );

      // Emit alerts (async, non-blocking)
      alerts.forEach((alert) => {
        emitBiologicalAlert(alert);
      });

      // Include alerts in response
      (data as any).alerts = alerts;
    }

    res.json(data);
  } catch (error) {
    logger.error('Mitochondrial health error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }
});

// GET /api/v1/biological/health/:deviceId? — alias para mobile/page.tsx
// (wiring fix 2026-11-13). El deviceId se acepta pero el health es del
// sistema biológico completo (no hay health por-device en el sidecar).
router.get(['/health', '/health/:deviceId'], async (req: Request, res: Response) => {
  logger.warn('ALIAS_ROUTE_USED', {
    route: req.path,
    device_id: req.params.deviceId || null,
    user_id: (req as any).user?.id || 'anonymous',
  });
  try {
    const response = await fetch(SIDECAR + '/api/biological/mitochondrial/health', {
      method: 'GET',
    });
    const data = await response.json();
    if (data && typeof data === 'object') {
      const alerts = evaluateMetricsForAlerts(
        data as Record<string, number>,
        'mitochondrial',
        (req as any).user?.id
      );
      alerts.forEach((alert) => emitBiologicalAlert(alert));
      (data as any).alerts = alerts;
    }
    res.json(data);
  } catch (error) {
    logger.error('Biological health alias error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }
});

// POST /api/v1/biological/mitochondrial/checkpoint
router.post('/mitochondrial/checkpoint', async (req: Request, res: Response) => {
  try {
    const body = CheckpointSchema.parse(req.body);

    const response = await fetch(SIDECAR + '/api/biological/mitochondrial/checkpoint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await response.json();
    res.json(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    logger.error('Checkpoint error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

// POST /api/v1/biological/mitochondrial/apoptosis
router.post(
  '/mitochondrial/apoptosis',
  apoptosisRateLimiter,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id || 'anonymous';
    const ipAddress = req.ip || 'unknown';

    try {
      const body = ManualApoptosisSchema.parse(req.body);

      const response = await fetch(SIDECAR + '/api/biological/mitochondrial/apoptosis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (response.ok) {
        logBiologicalAction({
          userId,
          action: 'apoptosis_manual',
          component: 'mitochondrial',
          details: {
            component_name: body.component,
            reason: body.reason,
            should_restart: body.should_restart,
          },
          status: 'success',
          ipAddress,
        });
        recordApoptosisSuccess(userId);
      } else {
        logBiologicalAction({
          userId,
          action: 'apoptosis_manual',
          component: 'mitochondrial',
          details: {
            component_name: body.component,
            reason: body.reason,
            error: (data as any).error || 'Unknown error',
          },
          status: 'failure',
          ipAddress,
        });
        recordApoptosisFailure(userId);
        return res.status(response.status).json(data);
      }

      res.json(data);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'validation_error', issues: error.issues });
      }
      logBiologicalAction({
        userId,
        action: 'apoptosis_manual',
        component: 'mitochondrial',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
        status: 'failure',
        ipAddress,
      });
      recordApoptosisFailure(userId);
      logger.error('Manual apoptosis error', error);
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

// DEPRECATED: Use /api/v1/biological/mitochondrial/apoptosis instead
// Alias for backward compatibility - added 2026-10-15
// TODO: Remove after 2027-01-01
router.post('/apoptosis', apoptosisRateLimiter, async (req: Request, res: Response) => {
  logger.warn('DEPRECATED_ROUTE_USED', {
    old_route: '/api/v1/biological/apoptosis',
    new_route: '/api/v1/biological/mitochondrial/apoptosis',
    user_id: (req as any).user?.id || 'anonymous',
    ip: req.ip || 'unknown',
    timestamp: new Date().toISOString(),
  });

  const userId = (req as any).user?.id || 'anonymous';
  const ipAddress = req.ip || 'unknown';

  try {
    const body = ManualApoptosisSchema.parse(req.body);

    const response = await fetch(SIDECAR + '/api/biological/mitochondrial/apoptosis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (response.ok) {
      logBiologicalAction({
        userId,
        action: 'apoptosis_manual',
        component: 'mitochondrial',
        details: {
          component_name: body.component,
          reason: body.reason,
          should_restart: body.should_restart,
        },
        status: 'success',
        ipAddress,
      });
      recordApoptosisSuccess(userId);
    } else {
      logBiologicalAction({
        userId,
        action: 'apoptosis_manual',
        component: 'mitochondrial',
        details: {
          component_name: body.component,
          reason: body.reason,
          error: (data as any).error || 'Unknown error',
        },
        status: 'failure',
        ipAddress,
      });
      recordApoptosisFailure(userId);
      return res.status(response.status).json(data);
    }

    res.json(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    logBiologicalAction({
      userId,
      action: 'apoptosis_manual',
      component: 'mitochondrial',
      details: { error: error instanceof Error ? error.message : 'Unknown error' },
      status: 'failure',
      ipAddress,
    });
    recordApoptosisFailure(userId);
    logger.error('Manual apoptosis error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

// GET /api/v1/biological/octopus/status
router.get('/octopus/status', async (req: Request, res: Response) => {
  try {
    const response = await fetch(SIDECAR + '/api/biological/octopus/status', {
      method: 'GET',
    });
    const data = await response.json();
    res.json(data);
  } catch (error) {
    logger.error('Octopus status error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }
});

// POST /api/v1/biological/octopus/distribute
router.post('/octopus/distribute', async (req: Request, res: Response) => {
  try {
    const body = OctopusDistributeSchema.parse(req.body);
    const response = await fetch(SIDECAR + '/api/biological/octopus/distribute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    res.json(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    logger.error('Octopus distribute error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

// GET /api/v1/biological/shark/status
router.get('/shark/status', async (req: Request, res: Response) => {
  try {
    const response = await fetch(SIDECAR + '/api/biological/shark/status', {
      method: 'GET',
    });
    const data = await response.json();
    res.json(data);
  } catch (error) {
    logger.error('Shark status error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }
});

// POST /api/v1/biological/shark/scan
router.post('/shark/scan', async (req: Request, res: Response) => {
  const userId = (req as any).user?.id || 'anonymous';
  const ipAddress = req.ip || 'unknown';

  try {
    const body = SharkScanSchema.parse(req.body);
    const response = await fetch(SIDECAR + '/api/biological/shark/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();

    logBiologicalAction({
      userId,
      action: 'shark_scan_triggered',
      component: 'shark',
      details: {
        target_path: body.target_path,
        file_extensions: body.file_extensions,
        scan_successful: response.ok,
      },
      status: response.ok ? 'success' : 'failure',
      ipAddress,
    });

    res.json(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    logBiologicalAction({
      userId,
      action: 'shark_scan_triggered',
      component: 'shark',
      details: { error: error instanceof Error ? error.message : 'Unknown error' },
      status: 'failure',
      ipAddress,
    });
    logger.error('Shark scan error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

// GET /api/v1/biological/immune/status
router.get('/immune/status', async (req: Request, res: Response) => {
  try {
    const response = await fetch(SIDECAR + '/api/biological/immune/status', {
      method: 'GET',
    });
    const data = await response.json();

    if (data && typeof data === 'object') {
      const alerts = evaluateMetricsForAlerts(
        data as Record<string, number>,
        'immune',
        (req as any).user?.id
      );
      alerts.forEach((alert) => {
        emitBiologicalAlert(alert);
      });
      (data as any).alerts = alerts;
    }

    res.json(data);
  } catch (error) {
    logger.error('Immune status error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }
});

// GET /api/v1/biological/audit-logs (admin only)
router.get('/audit-logs', async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (user.role !== 'admin' && user.role !== 'system') {
      return res.status(403).json({ error: 'Forbidden - admin access required' });
    }

    const { limit = 100, offset = 0 } = req.query;
    const safeLimit = Math.min(parseInt(limit as string) || 100, 1000);
    const safeOffset = Math.max(parseInt(offset as string) || 0, 0);

    if (process.env.ENABLE_AUDIT !== 'true') {
      return res.status(501).json({
        error: 'Audit logging disabled',
        hint: 'Set ENABLE_AUDIT=true to enable',
      });
    }

    res.json({
      data: [],
      limit: safeLimit,
      offset: safeOffset,
      total: 0,
      message: 'Query biological_audit_log table via Supabase for real data',
    });
  } catch (error) {
    logger.error('Audit logs error', error);
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

// DEPRECATED: Use specific metric endpoints (/mitochondrial/health, /metrics/history, /metrics/trending)
// Alias for backward compatibility - added 2026-10-15
// TODO: Remove after 2027-01-01
router.get('/metrics', async (req: Request, res: Response) => {
  logger.warn('DEPRECATED_ROUTE_USED', {
    old_route: '/api/v1/biological/metrics',
    new_route: '/api/v1/biological/mitochondrial/health for health metrics',
    user_id: (req as any).user?.id || 'anonymous',
    ip: req.ip || 'unknown',
    timestamp: new Date().toISOString(),
  });

  try {
    // Get mitochondrial health as basic metrics
    const response = await fetch(SIDECAR + '/api/biological/mitochondrial/health', {
      method: 'GET',
    });

    const data = await response.json();

    // Format as simple metrics response
    const metricsResponse = {
      status: response.ok ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      metrics: data,
      note: 'This endpoint is deprecated. Use /mitochondrial/health for health metrics or /metrics/history for historical data.',
    };

    res.json(metricsResponse);
  } catch (error) {
    logger.error('Basic metrics error', error);
    res.status(503).json({
      error: 'Service unavailable',
      timestamp: new Date().toISOString(),
    });
  }
});

// === PHASE 4: HISTORICAL METRICS (CORE - ALWAYS ENABLED) ===

/**
 * POST /api/v1/biological/metrics/history
 * Get historical metrics for a device
 */
router.post('/metrics/history', extractTenantId, async (req: Request, res: Response) => {
  const userId = (req as any).user?.id;
  const tenantId = (req as any).tenantId;

  try {
    const body = HistoryBodySchema.parse(req.body);
    const deviceId = body.device_id || tenantId;

    const rustBridge = (req.app as any).rustBridge as RustSidecarBridge;
    if (!rustBridge) {
      return res.status(503).json({ error: 'Service unavailable' });
    }

    const data = await proxyToRust<Record<string, unknown>>(
      rustBridge,
      'POST',
      `/biological/metrics/history`,
      { device_id: deviceId, window_days: body.window_days, metrics: body.metrics },
      30000
    );

    logger.info('Historical metrics retrieved', {
      user_id: userId,
      device_id: deviceId,
    });

    res.json(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    logger.error('Historical metrics error', error, { user_id: userId });
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

/**
 * GET /api/v1/biological/metrics/trending
 */
router.get('/metrics/trending', extractTenantId, async (req: Request, res: Response) => {
  const userId = (req as any).user?.id;
  const tenantId = (req as any).tenantId;

  try {
    const query = TrendingQuerySchema.parse(req.query);
    const deviceId = query.device_id || tenantId;

    const rustBridge = (req.app as any).rustBridge as RustSidecarBridge;
    if (!rustBridge) {
      return res.status(503).json({ error: 'Service unavailable' });
    }

    const data = await proxyToRust<Record<string, unknown>>(
      rustBridge,
      'GET',
      `/biological/metrics/trending/${deviceId}?window_days=${query.window_days}`,
      undefined,
      30000
    );

    logger.info('Trending metrics retrieved', { user_id: userId, device_id: deviceId });
    res.json(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    logger.error('Trending metrics error', error, { user_id: userId });
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

// === PHASE 5: PREDICTIVE DEGRADATION ===

/**
 * POST /api/v1/biological/metrics/predict
 * Generate predictions for device degradation
 */
router.post(
  '/metrics/predict',
  checkFeatureFlag('ENABLE_PREDICTIONS'),
  extractTenantId,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const tenantId = (req as any).tenantId;

    try {
      const body = PredictionBodySchema.parse(req.body);
      const deviceId = body.device_id || tenantId;

      const rustBridge = (req.app as any).rustBridge as RustSidecarBridge;
      if (!rustBridge) {
        return res.status(503).json({ error: 'Service unavailable' });
      }

      const data = await proxyToRust<Record<string, unknown>>(
        rustBridge,
        'POST',
        '/biological/metrics/predict',
        { device_id: deviceId, horizon_hours: body.horizon_hours, model: body.model },
        120000
      );

      logger.info('Prediction model executed', {
        user_id: userId,
        device_id: deviceId,
        model: body.model,
      });

      res.json(data);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'validation_error', issues: error.issues });
      }
      logger.error('Prediction error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

/**
 * GET /api/v1/biological/predictions/cache
 * Get cached predictions from database
 */
router.get(
  '/predictions/cache',
  checkFeatureFlag('ENABLE_PREDICTIONS'),
  extractTenantId,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const tenantId = (req as any).tenantId;

    try {
      const query = PredictionCacheQuerySchema.parse(req.query);
      const deviceId = query.device_id || tenantId;

      const db = (req.app as any).db as Pool;
      if (!db) {
        logger.error('Database pool not available');
        return res.status(503).json({ error: 'Database unavailable' });
      }

      const result = await db.query(
        `SELECT id, device_id, predictions, confidence, created_at, updated_at
         FROM prediction_cache
         WHERE device_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [deviceId, query.limit]
      );

      logger.info('Predictions cache retrieved', {
        user_id: userId,
        device_id: deviceId,
        count: result.rows.length,
      });

      res.json({
        device_id: deviceId,
        predictions: result.rows,
        count: result.rows.length,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'validation_error', issues: error.issues });
      }
      logger.error('Predictions cache error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

// === PHASE 6: AUTO-RECOVERY POLICIES ===

/**
 * GET /api/v1/biological/policies
 * List recovery policies
 */
router.get(
  '/policies',
  checkFeatureFlag('ENABLE_AUTO_RECOVERY'),
  extractTenantId,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const tenantId = (req as any).tenantId;

    try {
      const db = (req.app as any).db as Pool;
      if (!db) {
        return res.status(503).json({ error: 'Database unavailable' });
      }

      const result = await db.query(
        `SELECT id, name, trigger_conditions, actions, enabled, priority, created_at, updated_at
         FROM recovery_policies
         WHERE organization_id = $1
         ORDER BY priority DESC, created_at DESC`,
        [tenantId]
      );

      logger.info('Policies listed', { user_id: userId, count: result.rows.length });
      res.json({ policies: result.rows, count: result.rows.length });
    } catch (error) {
      logger.error('List policies error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

/**
 * POST /api/v1/biological/policies/create
 * Create a new recovery policy
 */
router.post(
  '/policies/create',
  checkFeatureFlag('ENABLE_AUTO_RECOVERY'),
  extractTenantId,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const tenantId = (req as any).tenantId;
    const ipAddress = req.ip || 'unknown';

    try {
      const body = CreateRecoveryPolicySchema.parse(req.body);
      const db = (req.app as any).db as Pool;
      if (!db) {
        return res.status(503).json({ error: 'Database unavailable' });
      }

      const result = await db.query(
        `INSERT INTO recovery_policies
         (organization_id, name, trigger_conditions, actions, enabled, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, created_at`,
        [
          tenantId,
          body.name,
          JSON.stringify(body.trigger_conditions),
          JSON.stringify(body.actions),
          true,
          userId,
        ]
      );

      const policy = result.rows[0];

      logBiologicalAction({
        userId,
        action: 'policy_created',
        component: 'system',
        details: { policy_id: policy.id, name: body.name },
        status: 'success',
        ipAddress,
      });

      logger.info('Policy created', { user_id: userId, policy_id: policy.id });
      res.status(201).json({
        policy_id: policy.id,
        name: policy.name,
        created_at: policy.created_at,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'validation_error', issues: error.issues });
      }
      logger.error('Create policy error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

/**
 * DELETE /api/v1/biological/policies/:policy_id
 * Delete a recovery policy (scoped to the caller's tenant/org).
 * Consumido por PoliciesPanel.tsx (IDE Biological Healing).
 */
router.delete(
  '/policies/:policy_id',
  checkFeatureFlag('ENABLE_AUTO_RECOVERY'),
  extractTenantId,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const tenantId = (req as any).tenantId;
    const ipAddress = req.ip || 'unknown';
    const { policy_id } = req.params;

    try {
      const db = (req.app as any).db as Pool;
      if (!db) {
        return res.status(503).json({ error: 'Database unavailable' });
      }

      const result = await db.query(
        `DELETE FROM recovery_policies
         WHERE id = $1 AND organization_id = $2
         RETURNING id`,
        [policy_id, tenantId]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'policy_not_found' });
      }

      logBiologicalAction({
        userId,
        action: 'policy_deleted',
        component: 'system',
        details: { policy_id },
        status: 'success',
        ipAddress,
      });

      logger.info('Policy deleted', { user_id: userId, policy_id });
      res.json({ success: true, deleted: true, policy_id });
    } catch (error) {
      logger.error('Delete policy error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

/**
 * POST /api/v1/biological/policies/:policy_id/simulate
 * Simulate policy without executing
 */
router.post(
  '/policies/:policy_id/simulate',
  checkFeatureFlag('ENABLE_AUTO_RECOVERY'),
  extractTenantId,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const { policy_id } = req.params;

    try {
      const body = SimulatePolicySchema.parse(req.body);
      const rustBridge = (req.app as any).rustBridge as RustSidecarBridge;
      if (!rustBridge) {
        return res.status(503).json({ error: 'Service unavailable' });
      }

      const data = await proxyToRust<Record<string, unknown>>(
        rustBridge,
        'POST',
        `/biological/policies/${policy_id}/simulate`,
        { device_id: body.device_id },
        60000
      );

      logger.info('Policy simulation completed', { user_id: userId, policy_id });
      res.json(data);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'validation_error', issues: error.issues });
      }
      logger.error('Policy simulation error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

/**
 * POST /api/v1/biological/policies/:policy_id/execute
 * Execute a policy with rate limiting
 */
router.post(
  '/policies/:policy_id/execute',
  checkFeatureFlag('ENABLE_AUTO_RECOVERY'),
  extractTenantId,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const ipAddress = req.ip || 'unknown';
    const { policy_id } = req.params;

    try {
      const body = ExecutePolicyBodySchema.parse(req.body);

      if (!body.confirmed) {
        return res.status(400).json({
          error: 'confirmation_required',
          message: 'Set confirmed=true to execute policy',
        });
      }

      if (!checkPolicyExecutionRateLimit(userId)) {
        logger.warn('Rate limit exceeded', { user_id: userId, policy_id });
        return res.status(429).json({
          error: 'rate_limit_exceeded',
          message: `Max ${RATE_LIMIT_MAX_EXECUTIONS} executions per minute`,
          retry_after_seconds: 60,
        });
      }

      const rustBridge = (req.app as any).rustBridge as RustSidecarBridge;
      if (!rustBridge) {
        return res.status(503).json({ error: 'Service unavailable' });
      }

      const data = await proxyToRust<Record<string, unknown>>(
        rustBridge,
        'POST',
        `/biological/policies/${policy_id}/execute`,
        { device_id: body.device_id },
        120000
      );

      logBiologicalAction({
        userId,
        action: 'policy_executed',
        component: 'system',
        details: { policy_id, device_id: body.device_id },
        status: 'success',
        ipAddress,
      });

      logger.info('Policy executed', { user_id: userId, policy_id });
      res.status(202).json(data);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'validation_error', issues: error.issues });
      }
      logBiologicalAction({
        userId,
        action: 'policy_executed',
        component: 'system',
        details: { policy_id, error: error instanceof Error ? error.message : 'Error' },
        status: 'failure',
        ipAddress,
      });
      logger.error('Policy execution error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

// === PHASE 8: MULTI-TENANT ORGANIZATIONS ===

/**
 * POST /api/v1/organizations/create
 */
router.post('/organizations/create', requireMultiTenant, async (req: Request, res: Response) => {
  const userId = (req as any).user?.id;

  try {
    const body = CreateOrganizationSchema.parse(req.body);
    const db = (req.app as any).db as Pool;
    if (!db) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const orgResult = await db.query(
      `INSERT INTO organizations (name, plan, created_by)
         VALUES ($1, $2, $3)
         RETURNING id, name, plan, created_at`,
      [body.name, body.plan, userId]
    );

    const org = orgResult.rows[0];

    await db.query(
      `INSERT INTO organization_members (organization_id, user_id, role, status)
         VALUES ($1, $2, $3, $4)`,
      [org.id, userId, 'owner', 'active']
    );

    logger.info('Organization created', { user_id: userId, org_id: org.id });
    res.status(201).json({
      org_id: org.id,
      name: org.name,
      plan: org.plan,
      created_at: org.created_at,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    logger.error('Create organization error', error, { user_id: userId });
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

/**
 * GET /api/v1/organizations/my
 */
router.get('/organizations/my', requireMultiTenant, async (req: Request, res: Response) => {
  const userId = (req as any).user?.id;

  try {
    const db = (req.app as any).db as Pool;
    if (!db) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const result = await db.query(
      `SELECT o.id, o.name, o.plan, om.role, o.created_at
       FROM organizations o
       JOIN organization_members om ON o.id = om.organization_id
       WHERE om.user_id = $1 AND om.status = 'active'
       ORDER BY o.created_at DESC`,
      [userId]
    );

    logger.info('Organizations listed', { user_id: userId, count: result.rows.length });
    res.json({ organizations: result.rows, count: result.rows.length });
  } catch (error) {
    logger.error('List organizations error', error, { user_id: userId });
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

/**
 * GET /api/v1/organizations/:org_id/members
 */
router.get(
  '/organizations/:org_id/members',
  requireMultiTenant,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const { org_id } = req.params;

    try {
      const db = (req.app as any).db as Pool;
      if (!db) {
        return res.status(503).json({ error: 'Database unavailable' });
      }

      const memberCheck = await db.query(
        `SELECT 1 FROM organization_members
         WHERE organization_id = $1 AND user_id = $2 AND status = 'active'`,
        [org_id, userId]
      );

      if (memberCheck.rows.length === 0) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const result = await db.query(
        `SELECT user_id, role, status, joined_at
         FROM organization_members
         WHERE organization_id = $1
         ORDER BY joined_at DESC`,
        [org_id]
      );

      logger.info('Members listed', { user_id: userId, org_id, count: result.rows.length });
      res.json({ org_id, members: result.rows, count: result.rows.length });
    } catch (error) {
      logger.error('List members error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

/**
 * POST /api/v1/organizations/:org_id/invite
 */
router.post(
  '/organizations/:org_id/invite',
  requireMultiTenant,
  async (req: Request, res: Response) => {
    const userId = (req as any).user?.id;
    const { org_id } = req.params;

    try {
      const body = InviteOrgMemberSchema.parse(req.body);
      const db = (req.app as any).db as Pool;
      if (!db) {
        return res.status(503).json({ error: 'Database unavailable' });
      }

      const adminCheck = await db.query(
        `SELECT 1 FROM organization_members
         WHERE organization_id = $1 AND user_id = $2 AND role IN ('owner', 'admin')`,
        [org_id, userId]
      );

      if (adminCheck.rows.length === 0) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const result = await db.query(
        `INSERT INTO organization_members
         (organization_id, user_id, role, status, invited_by)
         SELECT $1, id, $2, 'pending', $3
         FROM auth.users WHERE email = $4
         RETURNING user_id, role, status`,
        [org_id, body.role, userId, body.email]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'not_found' });
      }

      logger.info('Invitation sent', { user_id: userId, org_id, email: body.email });
      res.status(201).json({
        org_id,
        invited_email: body.email,
        role: body.role,
        status: 'pending',
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'validation_error', issues: error.issues });
      }
      logger.error('Invite member error', error, { user_id: userId });
      res.status(503).json({ error: 'Service unavailable' });
    }

    return;
  }
);

export default router;

// === PHASE 1-3 BACKWARD COMPATIBILITY ALIASES ===
// These aliases ensure legacy clients continue to work while new clients use /api/v1/biological/* paths

/**
 * GET /api/v1/biological/status
 * @deprecated Use specific endpoint (e.g., /mitochondrial/health)
 */
router.get('/status', optionalMultiTenant, async (req: Request, res: Response) => {
  const userId = (req as any).user?.id;
  logger.warn('Deprecated endpoint used', {
    user_id: userId,
    endpoint: 'GET /api/v1/biological/status',
  });

  // Return aggregated status from existing endpoints
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    note: 'This endpoint is deprecated. Use specific endpoints instead.',
  });
});

/**
 * GET /api/v1/biological/metrics
 * @deprecated Use /metrics/history or /metrics/trending
 */
router.get('/metrics', optionalMultiTenant, async (req: Request, res: Response) => {
  const userId = (req as any).user?.id;
  logger.warn('Deprecated endpoint used', {
    user_id: userId,
    endpoint: 'GET /api/v1/biological/metrics',
  });

  // Redirect/proxy to /metrics/history
  return res.redirect(307, '/api/v1/biological/metrics/history?window_days=7');
});

/**
 * POST /api/v1/biological/apoptosis
 * @deprecated Use POST /mitochondrial/apoptosis instead
 */
router.post('/apoptosis', apoptosisRateLimiter, async (req: Request, res: Response) => {
  const userId = (req as any).user?.id;
  logger.warn('Deprecated endpoint used', {
    user_id: userId,
    endpoint: 'POST /api/v1/biological/apoptosis',
  });

  // Forward to mitochondrial apoptosis handler
  try {
    const body = ManualApoptosisSchema.parse(req.body);
    const ipAddress = req.ip || 'unknown';

    const rustBridge = (req.app as any).rustBridge as RustSidecarBridge;
    if (!rustBridge) {
      return res.status(503).json({ error: 'Service unavailable' });
    }

    const data = await proxyToRust<Record<string, unknown>>(
      rustBridge,
      'POST',
      `/biological/mitochondrial/apoptosis`,
      { component: body.component, reason: body.reason, should_restart: body.should_restart },
      30000
    );

    recordApoptosisSuccess(userId);
    logBiologicalAction({
      userId,
      action: 'apoptosis',
      component: 'mitochondrial',
      details: { reason: body.reason, should_restart: body.should_restart },
      status: 'success',
      ipAddress,
    });

    logger.info('Apoptosis triggered (deprecated endpoint)', {
      user_id: userId,
      component: body.component,
    });
    res.status(202).json(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    recordApoptosisFailure(userId);
    logger.error('Apoptosis error (deprecated endpoint)', error, { user_id: userId });
    res.status(503).json({ error: 'Service unavailable' });
  }

  return;
});

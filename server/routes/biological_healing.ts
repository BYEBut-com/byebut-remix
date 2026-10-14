import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { apoptosisRateLimiter, recordApoptosisSuccess, recordApoptosisFailure } from '../middleware/apoptosisRateLimiter';
import { logBiologicalAction } from '../services/biologicalAuditLogger';
import { evaluateMetricsForAlerts, emitBiologicalAlert } from '../services/biologicalAlertService';

// === Zod Schemas ===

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

// === Router ===

const router = Router();

// GET /api/v1/biological/mitochondrial/health
router.get('/mitochondrial/health', async (req: Request, res: Response) => {
  try {
    const response = await fetch(
      'http://localhost:8080/api/biological/mitochondrial/health',
      {
        method: 'GET',
      }
    );

    const data = await response.json();
    
    // Evaluate metrics for alerts
    if (data && typeof data === 'object') {
      const alerts = evaluateMetricsForAlerts(
        data as Record<string, number>,
        'mitochondrial',
        (req as any).user?.id
      );
      
      // Emit alerts (async, non-blocking)
      alerts.forEach(alert => {
        emitBiologicalAlert(alert);
      });
      
      // Include alerts in response
      (data as any).alerts = alerts;
    }
    
    res.json(data);
  } catch (error) {
    console.error('Mitochondrial health error:', error);
    res.status(500).json({ error: 'Mitochondrial health check failed' });
  }
});

// POST /api/v1/biological/mitochondrial/checkpoint
router.post('/mitochondrial/checkpoint', async (req: Request, res: Response) => {
  try {
    const body = CheckpointSchema.parse(req.body);

    const response = await fetch(
      'http://localhost:8080/api/biological/mitochondrial/checkpoint',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Checkpoint error:', error);
    res.status(500).json({ error: 'Checkpoint failed' });
  }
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

      const response = await fetch(
        'http://localhost:8080/api/biological/mitochondrial/apoptosis',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      );

      const data = await response.json();
      
      if (response.ok) {
        // Log successful apoptosis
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
        
        // Record success for rate limiter
        recordApoptosisSuccess(userId);
      } else {
        // Log failed apoptosis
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
        
        // Record failure for rate limiter (circuit breaker)
        recordApoptosisFailure(userId);
        
        return res.status(response.status).json(data);
      }
      
      res.json(data);
    } catch (error) {
      // Log parse or network error
      logBiologicalAction({
        userId,
        action: 'apoptosis_manual',
        component: 'mitochondrial',
        details: {
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        status: 'failure',
        ipAddress,
      });
      
      // Record failure
      recordApoptosisFailure(userId);
      
      console.error('Manual apoptosis error:', error);
      res.status(500).json({ error: 'Manual apoptosis failed' });
    }
  }
);

// GET /api/v1/biological/octopus/status
router.get('/octopus/status', async (req: Request, res: Response) => {
  try {
    const response = await fetch(
      'http://localhost:8080/api/biological/octopus/status',
      {
        method: 'GET',
      }
    );

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Octopus status error:', error);
    res.status(500).json({ error: 'Octopus status fetch failed' });
  }
});

// POST /api/v1/biological/octopus/distribute
router.post('/octopus/distribute', async (req: Request, res: Response) => {
  try {
    const body = OctopusDistributeSchema.parse(req.body);

    const response = await fetch(
      'http://localhost:8080/api/biological/octopus/distribute',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Octopus distribute error:', error);
    res.status(500).json({ error: 'Octopus task distribution failed' });
  }
});

// GET /api/v1/biological/shark/status
router.get('/shark/status', async (req: Request, res: Response) => {
  try {
    const response = await fetch(
      'http://localhost:8080/api/biological/shark/status',
      {
        method: 'GET',
      }
    );

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Shark status error:', error);
    res.status(500).json({ error: 'Shark status fetch failed' });
  }
});

// POST /api/v1/biological/shark/scan
router.post('/shark/scan', async (req: Request, res: Response) => {
  const userId = (req as any).user?.id || 'anonymous';
  const ipAddress = req.ip || 'unknown';
  
  try {
    const body = SharkScanSchema.parse(req.body);

    const response = await fetch(
      'http://localhost:8080/api/biological/shark/scan',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    const data = await response.json();
    
    // Log shark scan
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
    logBiologicalAction({
      userId,
      action: 'shark_scan_triggered',
      component: 'shark',
      details: {
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      status: 'failure',
      ipAddress,
    });
    
    console.error('Shark scan error:', error);
    res.status(500).json({ error: 'Shark scan failed' });
  }
});

// GET /api/v1/biological/immune/status
router.get('/immune/status', async (req: Request, res: Response) => {
  try {
    const response = await fetch(
      'http://localhost:8080/api/biological/immune/status',
      {
        method: 'GET',
      }
    );

    const data = await response.json();
    
    // Evaluate metrics for alerts
    if (data && typeof data === 'object') {
      const alerts = evaluateMetricsForAlerts(
        data as Record<string, number>,
        'immune',
        (req as any).user?.id
      );
      
      // Emit alerts (async, non-blocking)
      alerts.forEach(alert => {
        emitBiologicalAlert(alert);
      });
      
      // Include alerts in response
      (data as any).alerts = alerts;
    }
    
    res.json(data);
  } catch (error) {
    console.error('Immune status error:', error);
    res.status(500).json({ error: 'Immune status fetch failed' });
  }
});

// GET /api/v1/biological/audit-logs (admin only)
router.get('/audit-logs', async (req: Request, res: Response) => {
  try {
    // Check admin status (basic check - en producción usar JWT claims)
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { limit = 100, offset = 0, action, component } = req.query;

    // Validate and sanitize limits
    const safeLimit = Math.min(parseInt(limit as string) || 100, 1000);
    const safeOffset = Math.max(parseInt(offset as string) || 0, 0);

    // For now, return a placeholder message
    // In production, this would query the database directly or via Rust sidecar
    res.json({
      message: 'Audit logs endpoint',
      limit: safeLimit,
      offset: safeOffset,
      filters: {
        action: action || null,
        component: component || null,
      },
      note: 'Audit logs feature requires ENABLE_AUDIT=true and biological_audit_log table',
    });
  } catch (error) {
    console.error('Audit logs error:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

export default router;

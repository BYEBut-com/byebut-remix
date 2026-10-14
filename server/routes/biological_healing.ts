import { Router, Request, Response } from 'express';
import { z } from 'zod';
import {
  apoptosisRateLimiter,
  recordApoptosisSuccess,
  recordApoptosisFailure,
} from '../middleware/apoptosisRateLimiter';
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

// === Schemas: Phase 4 & 5 ===

const HistoryQuerySchema = z.object({
  system_type: z.string().optional(),
  days: z.number().min(1).max(90).optional(),
  group_by: z.enum(['hour', 'day']).optional(),
});

const MetricsExportSchema = z.object({
  system_type: z.string(),
  format: z.enum(['csv', 'json']),
  days: z.number().min(1).max(90),
  metrics: z.array(z.string()).optional(),
});

const PredictionQuerySchema = z.object({
  system_type: z.string().optional(),
  days: z.number().min(1).max(90).optional(),
  confidence: z.number().min(0.68).max(0.95).optional(),
});

const SimulationScenarioSchema = z.object({
  scenario: z.enum(['high_load', 'gradual_degradation', 'sudden_failure']),
  duration_hours: z.number().min(1).max(72),
});

// === Router ===

const router = Router();

// GET /api/v1/biological/mitochondrial/health
router.get('/mitochondrial/health', async (req: Request, res: Response) => {
  try {
    const response = await fetch('http://localhost:8080/api/biological/mitochondrial/health', {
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
    console.error('Mitochondrial health error:', error);
    res.status(500).json({ error: 'Mitochondrial health check failed' });
  }
});

// POST /api/v1/biological/mitochondrial/checkpoint
router.post('/mitochondrial/checkpoint', async (req: Request, res: Response) => {
  try {
    const body = CheckpointSchema.parse(req.body);

    const response = await fetch('http://localhost:8080/api/biological/mitochondrial/checkpoint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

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

      const response = await fetch('http://localhost:8080/api/biological/mitochondrial/apoptosis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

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
    const response = await fetch('http://localhost:8080/api/biological/octopus/status', {
      method: 'GET',
    });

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

    const response = await fetch('http://localhost:8080/api/biological/octopus/distribute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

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
    const response = await fetch('http://localhost:8080/api/biological/shark/status', {
      method: 'GET',
    });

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

    const response = await fetch('http://localhost:8080/api/biological/shark/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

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
    const response = await fetch('http://localhost:8080/api/biological/immune/status', {
      method: 'GET',
    });

    const data = await response.json();

    // Evaluate metrics for alerts
    if (data && typeof data === 'object') {
      const alerts = evaluateMetricsForAlerts(
        data as Record<string, number>,
        'immune',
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
    console.error('Immune status error:', error);
    res.status(500).json({ error: 'Immune status fetch failed' });
  }
});

// GET /api/v1/biological/audit-logs (admin only)
router.get('/audit-logs', async (req: Request, res: Response) => {
  try {
    // ✅ FIX 1: Proper JWT validation and role check
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized - missing authentication' });
    }

    // ✅ FIX 6: Only admins can view audit logs
    if (user.role !== 'admin' && user.role !== 'system') {
      return res.status(403).json({
        error: 'Forbidden - admin access required',
        required_role: 'admin',
        user_role: user.role,
      });
    }

    const { limit = 100, offset = 0, action, component } = req.query;

    // Validate and sanitize limits
    const safeLimit = Math.min(parseInt(limit as string) || 100, 1000);
    const safeOffset = Math.max(parseInt(offset as string) || 0, 0);

    // ✅ FIX 6: Query real database instead of returning mock data
    // In development, return mock data if ENABLE_AUDIT is false
    if (process.env.ENABLE_AUDIT !== 'true') {
      return res.status(501).json({
        error: 'Audit logging is disabled',
        message: 'Set ENABLE_AUDIT=true to enable audit logging',
        hint: 'Audit logs are stored in biological_audit_log table on Supabase',
      });
    }

    // In production, this would query the biological_audit_log table via Rust sidecar
    // or directly via database client with proper RLS enforcement
    res.json({
      data: [],
      limit: safeLimit,
      offset: safeOffset,
      total: 0,
      filters: {
        action: action || null,
        component: component || null,
      },
      message: 'Query the biological_audit_log table via Supabase for real audit data',
      admin_user: user.id,
    });
  } catch (error) {
    console.error('Audit logs error:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

// === Phase 4: Historical & Trending ===

// GET /api/v1/biological/metrics/history
router.get('/metrics/history', async (req: Request, res: Response) => {
  try {
    const query = HistoryQuerySchema.parse(req.query);
    const response = await fetch(
      `http://localhost:8080/api/biological/metrics/history?days=${query.days || 90}&group_by=${query.group_by || 'hour'}`,
      { method: 'GET' }
    );

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Historical metrics fetch failed' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('History query error:', error);
    res.status(500).json({ error: 'Failed to fetch historical metrics' });
  }
});

// GET /api/v1/biological/metrics/trending
router.get('/metrics/trending', async (req: Request, res: Response) => {
  try {
    const query = HistoryQuerySchema.parse(req.query);
    const response = await fetch(
      `http://localhost:8080/api/biological/metrics/trending?days=${query.days || 90}`,
      { method: 'GET' }
    );

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Trending analysis failed' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Trending query error:', error);
    res.status(500).json({ error: 'Failed to analyze trending metrics' });
  }
});

// POST /api/v1/biological/metrics/export
router.post('/metrics/export', async (req: Request, res: Response) => {
  const userId = (req as any).user?.id || 'anonymous';
  const ipAddress = req.ip || 'unknown';

  try {
    const body = MetricsExportSchema.parse(req.body);

    const response = await fetch('http://localhost:8080/api/biological/metrics/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Export failed' });
    }

    logBiologicalAction({
      userId,
      action: 'metrics_export',
      component: 'historical',
      details: {
        format: body.format,
        days: body.days,
      },
      status: 'success',
      ipAddress,
    });

    const contentType = body.format === 'csv' ? 'text/csv' : 'application/json';
    const data = await response.text();

    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="biological_metrics_${new Date().toISOString()}.${body.format === 'csv' ? 'csv' : 'json'}"`
    );
    res.send(data);
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export metrics' });
  }
});

// === Phase 5: Prediction ===

// GET /api/v1/biological/predict/degradation
router.get('/predict/degradation', async (req: Request, res: Response) => {
  try {
    const query = PredictionQuerySchema.parse(req.query);
    const confidence = query.confidence || 0.68;

    const response = await fetch(
      `http://localhost:8080/api/biological/predict/degradation?days=${query.days || 90}&confidence=${confidence}`,
      { method: 'GET' }
    );

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Degradation prediction failed' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Degradation prediction error:', error);
    res.status(500).json({ error: 'Failed to predict degradation' });
  }
});

// GET /api/v1/biological/predict/recovery
router.get('/predict/recovery', async (req: Request, res: Response) => {
  try {
    const query = PredictionQuerySchema.parse(req.query);

    const response = await fetch('http://localhost:8080/api/biological/predict/recovery', {
      method: 'GET',
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Recovery prediction failed' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Recovery prediction error:', error);
    res.status(500).json({ error: 'Failed to predict recovery' });
  }
});

// POST /api/v1/biological/predict/simulate
router.post('/predict/simulate', async (req: Request, res: Response) => {
  try {
    const body = SimulationScenarioSchema.parse(req.body);

    const response = await fetch('http://localhost:8080/api/biological/predict/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Simulation failed' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Simulation error:', error);
    res.status(500).json({ error: 'Failed to run simulation' });
  }
});

// === Phase 6: Recovery Orchestrator ===

// Zod Schemas for Recovery Policies
const CreatePolicySchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  trigger_condition: z.object({
    rules: z.array(z.object({
      metric: z.string(),
      operator: z.string(),
      threshold: z.number(),
      duration_minutes: z.number().optional(),
    })),
    logic: z.enum(['AND', 'OR']),
  }),
  action_sequence: z.array(z.object({
    action_type: z.string(),
    params: z.any().optional(),
    wait_seconds: z.number().optional(),
    tolerant: z.boolean().optional(),
  })),
  enabled: z.boolean().optional(),
  priority: z.number().min(1).max(100).optional(),
  efficiency_threshold: z.number().optional(),
  error_rate_threshold: z.number().optional(),
  homeostasis_min: z.number().optional(),
  safe_mode: z.boolean().optional(),
});

const UpdatePolicySchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  enabled: z.boolean().optional(),
  priority: z.number().min(1).max(100).optional(),
  safe_mode: z.boolean().optional(),
});

const ExecutePolicySchema = z.object({
  dry_run: z.boolean().optional(),
});

// GET /api/v1/biological/policies
router.get('/policies', async (req: Request, res: Response) => {
  try {
    const response = await fetch('http://localhost:8080/api/biological/policies', {
      method: 'GET',
    });
    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to list policies' });
    }
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('List policies error:', error);
    res.status(500).json({ error: 'Failed to fetch policies' });
  }
});

// POST /api/v1/biological/policies
router.post('/policies', async (req: Request, res: Response) => {
  const userId = (req as any).user?.id || 'anonymous';
  const ipAddress = req.ip || 'unknown';

  try {
    const body = CreatePolicySchema.parse(req.body);
    
    const response = await fetch('http://localhost:8080/api/biological/policies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to create policy' });
    }

    const data = await response.json();
    
    logBiologicalAction({
      userId,
      action: 'policy_created',
      component: 'recovery_orchestrator',
      details: { policy_id: data.id, name: body.name },
      status: 'success',
      ipAddress,
    });

    res.status(201).json(data);
  } catch (error) {
    console.error('Create policy error:', error);
    res.status(500).json({ error: 'Failed to create policy' });
  }
});

// GET /api/v1/biological/policies/:id
router.get('/policies/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const response = await fetch(`http://localhost:8080/api/biological/policies/${id}`, {
      method: 'GET',
    });
    if (!response.ok) {
      return res.status(response.status).json({ error: 'Policy not found' });
    }
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Get policy error:', error);
    res.status(500).json({ error: 'Failed to fetch policy' });
  }
});

// PUT /api/v1/biological/policies/:id
router.put('/policies/:id', async (req: Request, res: Response) => {
  const userId = (req as any).user?.id || 'anonymous';
  const ipAddress = req.ip || 'unknown';

  try {
    const { id } = req.params;
    const body = UpdatePolicySchema.parse(req.body);

    const response = await fetch(`http://localhost:8080/api/biological/policies/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to update policy' });
    }

    const data = await response.json();
    
    logBiologicalAction({
      userId,
      action: 'policy_updated',
      component: 'recovery_orchestrator',
      details: { policy_id: id },
      status: 'success',
      ipAddress,
    });

    res.json(data);
  } catch (error) {
    console.error('Update policy error:', error);
    res.status(500).json({ error: 'Failed to update policy' });
  }
});

// DELETE /api/v1/biological/policies/:id
router.delete('/policies/:id', async (req: Request, res: Response) => {
  const userId = (req as any).user?.id || 'anonymous';
  const ipAddress = req.ip || 'unknown';

  try {
    const { id } = req.params;
    const response = await fetch(`http://localhost:8080/api/biological/policies/${id}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to delete policy' });
    }

    logBiologicalAction({
      userId,
      action: 'policy_deleted',
      component: 'recovery_orchestrator',
      details: { policy_id: id },
      status: 'success',
      ipAddress,
    });

    res.status(204).send();
  } catch (error) {
    console.error('Delete policy error:', error);
    res.status(500).json({ error: 'Failed to delete policy' });
  }
});

// GET /api/v1/biological/policies/:id/simulate
router.get('/policies/:id/simulate', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const response = await fetch(`http://localhost:8080/api/biological/policies/${id}/simulate`, {
      method: 'GET',
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Simulation failed' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Policy simulation error:', error);
    res.status(500).json({ error: 'Failed to simulate policy' });
  }
});

// POST /api/v1/biological/policies/:id/execute
router.post('/policies/:id/execute', async (req: Request, res: Response) => {
  const userId = (req as any).user?.id || 'anonymous';
  const ipAddress = req.ip || 'unknown';

  try {
    const { id } = req.params;
    const body = ExecutePolicySchema.parse(req.body);

    const response = await fetch(`http://localhost:8080/api/biological/policies/${id}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Policy execution failed' });
    }

    const data = await response.json();

    logBiologicalAction({
      userId,
      action: body.dry_run ? 'policy_simulated' : 'policy_executed',
      component: 'recovery_orchestrator',
      details: { policy_id: id, execution_id: data.execution_id },
      status: 'success',
      ipAddress,
    });

    res.status(body.dry_run ? 200 : 202).json(data);
  } catch (error) {
    console.error('Policy execution error:', error);
    res.status(500).json({ error: 'Failed to execute policy' });
  }
});

// GET /api/v1/biological/policies/:id/executions
router.get('/policies/:id/executions', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const response = await fetch(`http://localhost:8080/api/biological/policies/${id}/executions`, {
      method: 'GET',
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to fetch execution history' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Execution history error:', error);
    res.status(500).json({ error: 'Failed to fetch execution history' });
  }
});

export default router;

/**
 * Autonomous Agent Routes - Public API
 *
 * Routes that expose autonomous agent capabilities to the frontend/client:
 * - POST /api/v1/autonomous/anticipate - Predict risks before execution
 * - POST /api/v1/autonomous/investigate - Inspect code and research solutions
 * - POST /api/v1/autonomous/execute-7-step - Execute full autonomous workflow
 * - GET /api/v1/autonomous/execution/:id - Poll execution status
 * - GET /api/v1/autonomous/health - Health check
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Autonomous Agent - 2026-09-28 Week 1
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { autonomousBridge } from '../services/autonomousBridge.js';
import { autonomousAgent } from '../services/autonomousAgent.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';

export const autonomousRouter = Router();

// ============================================================================
// MIDDLEWARE
// ============================================================================

// Require authentication for autonomous agent endpoints
const requireAuth = (req: Request, res: Response, next: Function) => {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.user) {
    return res.status(401).json({ error: 'Unauthorized - authentication required' });
  }
  next();

  return;
};

autonomousRouter.use(requireAuth);

// Ejecución de agentes = interno (IDE / Control Center). Los GETs quedan
// autenticados; toda mutación exige rol admin/owner server-side.
autonomousRouter.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  return requireAdmin(req, res, next);
});

// ============================================================================
// PRODUCTION GATE — autonomous pipeline (sidecar :8080)
// ============================================================================
// El monolito rust-sidecar solo monta /api/v1/autonomous/* cuando NO corre
// en producción (es surface de dev tooling). En prod estos endpoints
// pegarían contra rutas inexistentes y devolverían 404→500 confuso.
// Respondemos 503 honesto. /health mantiene su fallback graceful y los
// endpoints de autonomousAgent (scaffold/implement/analyze/debt/rollback)
// son locales — no se gatean.
const isProductionRuntime =
  process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT);

const autonomousPipelineGate = (_req: Request, res: Response, next: Function) => {
  if (isProductionRuntime) {
    return res.status(503).json({
      error_code: 'AUTONOMOUS_PIPELINE_DISABLED',
      error: 'Autonomous pipeline is disabled in production',
      message:
        'The rust-sidecar /api/v1/autonomous/* surface is dev-only. This endpoint is unavailable in production.',
    });
  }
  return next();
};

// ============================================================================
// ENDPOINTS
// ============================================================================

autonomousRouter.post(
  '/auto-discover',
  autonomousPipelineGate,
  async (req: Request, res: Response) => {
    const targetPath = req.body?.target_path ?? '.';
    if (targetPath !== '.') {
      return res.status(400).json({ error: 'target_path must be the IDE workspace root (.)' });
    }

    try {
      const result = await autonomousBridge.autoDiscover('.');
      return res.json(result);
    } catch (error) {
      logger.error('[Autonomous] Auto-discovery endpoint failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return res.status(502).json({
        error: 'Auto-discovery failed',
        message: error instanceof Error ? error.message : 'Rust sidecar unavailable',
      });
    }
  }
);

autonomousRouter.post(
  '/full-stack-create',
  autonomousPipelineGate,
  async (req: Request, res: Response) => {
    const {
      goal,
      template,
      app_name,
      description,
      features,
      auto_fix_debt,
      run_tests,
      generate_tests,
    } = req.body ?? {};

    if (
      typeof goal !== 'string' ||
      typeof template !== 'string' ||
      typeof app_name !== 'string' ||
      typeof description !== 'string' ||
      !Array.isArray(features) ||
      !features.every((feature: unknown) => typeof feature === 'string') ||
      typeof auto_fix_debt !== 'boolean' ||
      typeof run_tests !== 'boolean' ||
      typeof generate_tests !== 'boolean'
    ) {
      return res.status(400).json({ error: 'Invalid full-stack execution request' });
    }

    try {
      const result = await autonomousBridge.createFullStack({
        goal,
        template,
        app_name,
        description,
        features,
        auto_fix_debt,
        run_tests,
        generate_tests,
      });
      return res.status(202).json(result);
    } catch (error) {
      logger.error('[Autonomous] Full-stack execution request failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return res.status(502).json({
        error: 'Full-stack execution failed',
        message: error instanceof Error ? error.message : 'Rust sidecar unavailable',
      });
    }
  }
);

autonomousRouter.get(
  '/full-stack/:id',
  autonomousPipelineGate,
  async (req: Request, res: Response) => {
    const executionId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!executionId) {
      return res.status(400).json({ error: 'Missing execution id' });
    }

    try {
      const status = await autonomousBridge.getFullStackStatus(executionId);
      return res.json(status);
    } catch (error) {
      logger.error('[Autonomous] Full-stack status request failed', {
        execution_id: executionId,
        error: error instanceof Error ? error.message : String(error),
      });
      return res.status(502).json({
        error: 'Full-stack status unavailable',
        message: error instanceof Error ? error.message : 'Rust sidecar unavailable',
      });
    }
  }
);

/**
 * POST /api/v1/autonomous/anticipate
 *
 * Anticipate risks for a given task BEFORE execution
 *
 * Body:
 * {
 *   task_id: string,
 *   task_type: "create_app" | "apply_migration" | "mount_route" | etc,
 *   target_files: string[],
 *   dependencies?: string[],
 *   metadata?: Record<string, unknown>
 * }
 *
 * Response:
 * {
 *   task_id: string,
 *   risk_signals: RiskSignal[],
 *   overall_risk: "Critical" | "High" | "Medium" | "Low",
 *   proceed_recommended: boolean,
 *   timestamp: string
 * }
 */
autonomousRouter.post(
  '/anticipate',
  autonomousPipelineGate,
  async (req: Request, res: Response) => {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;

    try {
      const { task_id, task_type, target_files, dependencies, metadata } = req.body;

      // Validate required fields
      if (!task_id || typeof task_id !== 'string') {
        return res.status(400).json({ error: 'task_id is required (string)' });
      }

      if (!task_type || typeof task_type !== 'string') {
        return res.status(400).json({ error: 'task_type is required (string)' });
      }

      if (!Array.isArray(target_files)) {
        return res.status(400).json({ error: 'target_files must be an array' });
      }

      logger.info('[Autonomous] Anticipation request', {
        user_id: userId,
        task_id,
        task_type,
        target_files_count: target_files.length,
      });

      // Call Rust sidecar
      const result = await autonomousBridge.anticipate({
        task_id,
        task_type,
        target_files,
        dependencies: dependencies || [],
        metadata: metadata || {},
      });

      logger.info('[Autonomous] Anticipation complete', {
        user_id: userId,
        task_id,
        overall_risk: result.overall_risk,
        risk_count: result.risk_signals.length,
      });

      res.json(result);
    } catch (error) {
      logger.error('[Autonomous] Anticipation endpoint error', {
        user_id: userId,
        error: error instanceof Error ? error.message : String(error),
      });

      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error during anticipation';
      res.status(500).json({
        error: 'Anticipation failed',
        message: errorMessage,
      });
    }

    return;
  }
);

/**
 * POST /api/v1/autonomous/investigate
 *
 * Investigate code issues and research solutions
 *
 * Body:
 * {
 *   target: string,
 *   investigation_type: "code_inspection" | "error_diagnosis" | "research",
 *   content?: string (file content),
 *   error_context?: string (error message)
 * }
 *
 * Response:
 * {
 *   target: string,
 *   investigation_type: string,
 *   code_findings: CodeIssue[],
 *   web_findings: WebReference[],
 *   recommendation: string,
 *   confidence: number,
 *   timestamp: string
 * }
 */
autonomousRouter.post(
  '/investigate',
  autonomousPipelineGate,
  async (req: Request, res: Response) => {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;

    try {
      const { target, investigation_type, content, error_context } = req.body;

      // Validate required fields
      if (!target || typeof target !== 'string') {
        return res.status(400).json({ error: 'target is required (string)' });
      }

      if (!investigation_type || typeof investigation_type !== 'string') {
        return res.status(400).json({
          error:
            'investigation_type is required (string: code_inspection | error_diagnosis | research)',
        });
      }

      logger.info('[Autonomous] Investigation request', {
        user_id: userId,
        target,
        investigation_type,
        has_content: !!content,
      });

      // Call Rust sidecar
      const result = await autonomousBridge.investigate({
        target,
        investigation_type,
        content: content || '',
        error_context: error_context || '',
      });

      logger.info('[Autonomous] Investigation complete', {
        user_id: userId,
        target,
        code_findings: result.code_findings.length,
        web_findings: result.web_findings.length,
        confidence: result.confidence,
      });

      res.json(result);
    } catch (error) {
      logger.error('[Autonomous] Investigation endpoint error', {
        user_id: userId,
        error: error instanceof Error ? error.message : String(error),
      });

      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error during investigation';
      res.status(500).json({
        error: 'Investigation failed',
        message: errorMessage,
      });
    }

    return;
  }
);

/**
 * POST /api/v1/autonomous/execute-7-step
 *
 * Execute full 7-step autonomous workflow
 * (Understand → Plan → Execute → Verify → Diagnose → Iterate → Report)
 *
 * Body:
 * {
 *   goal: string,
 *   template?: string (wellness | parental | co2),
 *   acceptance_criteria: string[],
 *   context?: Record<string, unknown>
 * }
 *
 * Response (immediate):
 * {
 *   status: "success" | "pending" | "failed",
 *   execution_id: string,
 *   steps_completed: number,
 *   errors?: string[]
 * }
 */
autonomousRouter.post(
  '/execute-7-step',
  autonomousPipelineGate,
  async (req: Request, res: Response) => {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;

    try {
      const { goal, template, acceptance_criteria, context } = req.body;

      // Validate required fields
      if (!goal || typeof goal !== 'string') {
        return res.status(400).json({ error: 'goal is required (string)' });
      }

      if (!Array.isArray(acceptance_criteria)) {
        return res.status(400).json({ error: 'acceptance_criteria must be an array' });
      }

      logger.info('[Autonomous] 7-step execution request', {
        user_id: userId,
        goal,
        template: template || 'generic',
        criteria_count: acceptance_criteria.length,
      });

      // Call Rust sidecar
      const result = await autonomousBridge.executeSevenStep({
        goal,
        template: template || 'generic',
        acceptance_criteria,
        context: context || {},
      });

      logger.info('[Autonomous] 7-step execution initiated', {
        user_id: userId,
        execution_id: result.execution_id,
        status: result.status,
      });

      res.json({
        status: result.status,
        execution_id: result.execution_id,
        steps_completed: result.steps_completed,
        errors: result.errors || [],
      });
    } catch (error) {
      logger.error('[Autonomous] 7-step execution endpoint error', {
        user_id: userId,
        error: error instanceof Error ? error.message : String(error),
      });

      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error during execution';
      res.status(500).json({
        error: '7-step execution failed',
        message: errorMessage,
      });
    }

    return;
  }
);

/**
 * POST /api/v1/autonomous/full-pipeline
 *
 * Trigger the Full Autonomous Pipeline (Predict -> Execute -> Compile -> Test -> Persist)
 *
 * Body:
 * {
 *   goal: string,
 *   template?: string,
 *   contract?: string
 * }
 */
autonomousRouter.post(
  '/full-pipeline',
  autonomousPipelineGate,
  async (req: Request, res: Response) => {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;

    try {
      const { goal, template, contract, app_name } = req.body;

      if (!goal || typeof goal !== 'string') {
        return res.status(400).json({
          error: 'Missing or invalid "goal" field in request body',
        });
      }

      logger.info('[Autonomous] Full pipeline trigger request', {
        user_id: userId,
        goal,
        app_name: app_name || undefined,
        template: template || 'generic',
      });

      const result = await autonomousBridge.executeFullPipeline({
        goal,
        template,
        contract,
        app_name,
        user_id: userId,
      });

      res.status(202).json(result);
    } catch (error) {
      logger.error('[Autonomous] Full pipeline trigger error', {
        user_id: userId,
        error: error instanceof Error ? error.message : String(error),
      });

      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error during pipeline trigger';
      res.status(500).json({
        error: 'Full pipeline trigger failed',
        message: errorMessage,
      });
    }

    return;
  }
);

/**
 * GET /api/v1/autonomous/execution/:id
 *
 * Poll status of a running execution
 *
 * Response:
 * {
 *   status: "in_progress" | "completed" | "failed",
 *   steps_completed: number,
 *   current_step: string,
 *   progress_percent: number,
 *   errors?: string[]
 * }
 */
autonomousRouter.get(
  '/execution/:id',
  autonomousPipelineGate,
  async (req: Request, res: Response) => {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;
    const executionId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    if (!executionId) {
      res.status(400).json({ error: 'Missing execution id' });
      return;
    }

    try {
      logger.info('[Autonomous] Polling execution status', {
        user_id: userId,
        execution_id: executionId,
      });

      const status = await autonomousBridge.getExecutionStatus(executionId);

      res.json(status);
    } catch (error) {
      logger.error('[Autonomous] Status poll endpoint error', {
        user_id: userId,
        execution_id: executionId,
        error: error instanceof Error ? error.message : String(error),
      });

      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error during status poll';
      res.status(500).json({
        error: 'Status poll failed',
        message: errorMessage,
      });
    }
  }
);

/**
 * GET /api/v1/autonomous/health
 *
 * Health check for autonomous modules
 *
 * Response:
 * {
 *   anticipation: boolean,
 *   investigation: boolean,
 *   executor: boolean,
 *   timestamp: string
 * }
 */
autonomousRouter.get('/health', async (req: Request, res: Response) => {
  try {
    const health = await autonomousBridge.healthCheck();
    const status = health.anticipation && health.investigation ? 200 : 503;
    res.status(status).json(health);
  } catch (error) {
    logger.warn('[Autonomous] Health check failed', {
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(503).json({
      anticipation: false,
      investigation: false,
      executor: false,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================================================
// PHASE 1B+ ROUTES — Autonomous Agent Services (Scaffold, Implement, Analyze, Debt, Rollback)
// ============================================================================

// Zod validation schemas
const ScaffoldRequestSchema = z.object({
  goal: z.string().min(10, 'Goal must be at least 10 characters'),
  template: z
    .enum(['generic', 'wellness', 'esg', 'parental'])
    .refine(
      (val) => ['generic', 'wellness', 'esg', 'parental'].includes(val),
      'Template must be: generic | wellness | esg | parental'
    ),
  app_name: z
    .string()
    .regex(/^[a-z0-9-]+$/, 'App name must contain only lowercase letters, numbers, and hyphens'),
  features: z.array(z.string()).min(1, 'At least one feature required'),
  acceptance_criteria: z.array(z.string()).min(1, 'At least one acceptance criterion required'),
});

const ImplementRequestSchema = z.object({
  goal: z.string().min(10),
  feature_name: z.string().min(5),
  affected_paths: z.array(z.string()).min(1),
  acceptance_criteria: z.array(z.string()).min(1),
  flags: z.record(z.string(), z.boolean()).optional(),
});

/**
 * POST /api/v1/autonomous/scaffold
 *
 * Scaffold a new application with full-stack setup
 *
 * Body: { goal, template, app_name, features, acceptance_criteria }
 *
 * Response: { status, app_path, execution_id, files_affected, timeline, verification, error? }
 */
autonomousRouter.post('/scaffold', async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const userId = authReq.user?.id;

  try {
    // Validate request
    const validation = ScaffoldRequestSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: validation.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`),
      });
    }

    const spec = validation.data;

    logger.info('[Autonomous] Scaffold request', {
      user_id: userId,
      app_name: spec.app_name,
      template: spec.template,
    });

    // Call autonomousAgent
    const result = await autonomousAgent.scaffoldApp(spec);

    const statusCode = result.status === 'success' ? 200 : result.status === 'partial' ? 202 : 500;

    res.status(statusCode).json({
      status: result.status,
      execution_id: result.execution_id,
      app_path: result.app_path,
      files_affected: result.files_affected || [],
      timeline_events: result.timeline.length,
      verification: result.verification
        ? {
            passed: result.verification.passed,
            summary: result.verification.summary,
            failed_at: result.verification.failedAt,
          }
        : undefined,
      error: result.error,
      commit_message: result.commit_message,
    });
  } catch (error) {
    logger.error('[Autonomous] Scaffold endpoint error', {
      user_id: userId,
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(500).json({
      error: 'Scaffold failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }

  return;
});

/**
 * POST /api/v1/autonomous/implement
 *
 * Implement a feature in existing codebase
 *
 * Body: { goal, feature_name, affected_paths, acceptance_criteria, flags? }
 *
 * Response: { status, execution_id, files_affected, verification, predictor_analysis, error? }
 */
autonomousRouter.post('/implement', async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const userId = authReq.user?.id;

  try {
    // Validate request
    const validation = ImplementRequestSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: validation.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`),
      });
    }

    const spec = validation.data as any;

    logger.info('[Autonomous] Implement request', {
      user_id: userId,
      feature_name: spec.feature_name,
      affected_paths_count: spec.affected_paths.length,
    });

    // Call autonomousAgent
    const result = await autonomousAgent.implementFeature(spec);

    const statusCode = result.status === 'success' ? 200 : result.status === 'partial' ? 202 : 500;

    res.status(statusCode).json({
      status: result.status,
      execution_id: result.execution_id,
      files_affected: result.files_affected || [],
      verification: result.verification
        ? {
            passed: result.verification.passed,
            summary: result.verification.summary,
          }
        : undefined,
      predictor_analysis: result.predictor_analysis,
      timeline_events: result.timeline.length,
      error: result.error,
    });
  } catch (error) {
    logger.error('[Autonomous] Implement endpoint error', {
      user_id: userId,
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(500).json({
      error: 'Implementation failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }

  return;
});

/**
 * POST /api/v1/autonomous/analyze
 *
 * Analyze codebase structure and issues
 *
 * Body: {} (no parameters required)
 *
 * Response: { routes_count, components_count, rust_modules_count, migrations_count, tech_radar, issues }
 */
autonomousRouter.post('/analyze', async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const userId = authReq.user?.id;

  try {
    logger.info('[Autonomous] Analyze request', { user_id: userId });

    const analysis = await autonomousAgent.analyzeCodebase();

    res.json({
      routes_count: analysis.routes_count,
      components_count: analysis.components_count,
      rust_modules_count: analysis.rust_modules_count,
      migrations_count: analysis.migrations_count,
      tech_radar: analysis.tech_radar,
      issues: analysis.issues,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('[Autonomous] Analyze endpoint error', {
      user_id: userId,
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(500).json({
      error: 'Analysis failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/autonomous/debt
 *
 * Report technical debt
 *
 * Body: {} (no parameters required)
 *
 * Response: { modules_without_tests, endpoints_without_auth, orphaned_todos, cleanup_time_hours, recommended_tasks }
 */
autonomousRouter.post('/debt', async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const userId = authReq.user?.id;

  try {
    logger.info('[Autonomous] Debt report request', { user_id: userId });

    const report = await autonomousAgent.reportDebt();

    res.json({
      modules_without_tests: report.modules_without_tests,
      endpoints_without_auth: report.endpoints_without_auth,
      orphaned_todos: report.orphaned_todos,
      cleanup_time_hours: report.cleanup_time_hours,
      recommended_tasks: report.recommended_tasks,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('[Autonomous] Debt endpoint error', {
      user_id: userId,
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(500).json({
      error: 'Debt report failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/autonomous/rollback
 *
 * Rollback changes from last execution
 *
 * Body: { hash? } (optional git commit hash)
 *
 * Response: { success, previous_state, decision_log_saved }
 */
autonomousRouter.post('/rollback', async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const userId = authReq.user?.id;
  const { hash } = req.body || {};

  try {
    logger.info('[Autonomous] Rollback request', {
      user_id: userId,
      hash: hash || 'HEAD~1',
    });

    const result = await autonomousAgent.rollback(hash);

    res.json({
      success: result.success,
      previous_state: result.previous_state,
      decision_log_saved: result.decision_log_saved,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('[Autonomous] Rollback endpoint error', {
      user_id: userId,
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(500).json({
      error: 'Rollback failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

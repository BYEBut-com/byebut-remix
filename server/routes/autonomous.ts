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
import { autonomousBridge } from '../services/autonomousBridge.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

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
};

autonomousRouter.use(requireAuth);

// ============================================================================
// ENDPOINTS
// ============================================================================

autonomousRouter.post('/auto-discover', async (req: Request, res: Response) => {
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
});

autonomousRouter.post('/full-stack-create', async (req: Request, res: Response) => {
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
});

autonomousRouter.get('/full-stack/:id', async (req: Request, res: Response) => {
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
});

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
autonomousRouter.post('/anticipate', async (req: Request, res: Response) => {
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
});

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
autonomousRouter.post('/investigate', async (req: Request, res: Response) => {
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
});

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
autonomousRouter.post('/execute-7-step', async (req: Request, res: Response) => {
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

    const errorMessage = error instanceof Error ? error.message : 'Unknown error during execution';
    res.status(500).json({
      error: '7-step execution failed',
      message: errorMessage,
    });
  }
});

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
autonomousRouter.post('/full-pipeline', async (req: Request, res: Response) => {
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
});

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
autonomousRouter.get('/execution/:id', async (req: Request, res: Response) => {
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
});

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

/**
 * AutoRouter API Routes
 *
 * Endpoints for AI Sovereign Orchestrator with NEXUS-based routing and feedback loop
 *
 * Endpoints:
 *   POST   /api/v1/autorouter/route          - Route task to optimal agent
 *   GET    /api/v1/autorouter/status        - Get AutoRouter status
 *   GET    /api/v1/autorouter/metrics       - Get routing metrics
 *   POST   /api/v1/autorouter/feedback      - Record execution feedback
 *   GET    /api/v1/autorouter/decisions     - Get decision history
 *   POST   /api/v1/autorouter/approve/:id   - Approve pending decision
 *   POST   /api/v1/autorouter/reject/:id    - Reject pending decision
 *   GET    /api/v1/autorouter/pending       - Get pending approvals
 *   POST   /api/v1/autorouter/learning      - Apply learning loop
 */

import express, { Request, Response } from 'express';
import { z } from 'zod';
import { AutoRouterService } from '../services/autorouterService.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();
const autoRouterService = new AutoRouterService();

// All routes require authentication
router.use(requireAuth);

// Schemas
const RouteTaskSchema = z.object({
  task_id: z.string().min(1),
  capability: z.string().min(1),
});

const FeedbackSchema = z.object({
  task_id: z.string().min(1),
  agent_id: z.string().min(1),
  capability: z.string().min(1),
  success: z.boolean(),
  execution_time_ms: z.number().min(0),
  error_message: z.string().optional(),
  timestamp_ms: z.number().min(0),
});

const EnqueueTaskSchema = z.object({
  task_id: z.string().min(1),
  capability: z.string().min(1),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
  urgency_score: z.number().min(0).max(1),
  requires_approval: z.boolean(),
  metadata: z.record(z.string(), z.any()).optional(),
});

/**
 * POST /api/v1/autorouter/route
 * Route a task to the optimal agent using NEXUS
 */
router.post(
  '/route',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const validated = RouteTaskSchema.parse(req.body);
      const decision = await autoRouterService.routeTask(validated.task_id, validated.capability);

      if (!decision) {
        return res.status(503).json({
          success: false,
          error: 'AutoRouter unavailable',
        });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'autorouter_route',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: {
          task_id: validated.task_id,
          capability: validated.capability,
          assigned_agent: decision.assigned_agent_id,
        },
      });

      return res.json({
        success: true,
        decision,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: 'Validation error',
          details: error.issues,
        });
      }

      console.error('AutoRouter route error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

/**
 * GET /api/v1/autorouter/status
 * Get AutoRouter status
 */
router.get(
  '/status',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const status = await autoRouterService.getStatus();

      return res.json({
        success: true,
        status,
      });
    } catch (error) {
      console.error('AutoRouter status error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

/**
 * GET /api/v1/autorouter/metrics
 * Get AutoRouter metrics
 */
router.get(
  '/metrics',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const metrics = await autoRouterService.getMetrics();

      return res.json({
        success: true,
        metrics,
      });
    } catch (error) {
      console.error('AutoRouter metrics error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

/**
 * POST /api/v1/autorouter/feedback
 * Record execution feedback from an agent
 */
router.post(
  '/feedback',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const validated = FeedbackSchema.parse(req.body);
      const success = await autoRouterService.recordFeedback(validated);

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'autorouter_feedback',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success,
        additionalMetadata: {
          task_id: validated.task_id,
          agent_id: validated.agent_id,
          success: validated.success,
        },
      });

      return res.json({
        success,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: 'Validation error',
          details: error.issues,
        });
      }

      console.error('AutoRouter feedback error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

/**
 * GET /api/v1/autorouter/decisions
 * Get decision history (proxy to mesh status for now)
 */
router.get(
  '/decisions',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const meshStatus = await autoRouterService.getMeshStatus();

      if (!meshStatus) {
        return res.status(503).json({
          success: false,
          error: 'Mesh status unavailable',
        });
      }

      return res.json({
        success: true,
        // `decisions` se mantiene por compatibilidad — en realidad es el estado
        // del mesh, no un historial de decisiones (no existe ese registro).
        mesh_status: meshStatus,
        decisions: meshStatus,
      });
    } catch (error) {
      console.error('AutoRouter decisions error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

/**
 * POST /api/v1/autorouter/approve/:id
 * Approve a pending decision
 */
router.post(
  '/approve/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as { id: string };

    try {
      const task = await autoRouterService.approveTask(id);

      if (!task) {
        return res.status(404).json({
          success: false,
          error: 'Approval not found',
        });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'autorouter_approve',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: {
          approval_id: id,
          task_id: task.task_id,
        },
      });

      return res.json({
        success: true,
        task,
      });
    } catch (error) {
      console.error('AutoRouter approve error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

/**
 * POST /api/v1/autorouter/reject/:id
 * Reject a pending decision
 */
router.post(
  '/reject/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as { id: string };

    try {
      const success = await autoRouterService.rejectTask(id);

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'autorouter_reject',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success,
        additionalMetadata: {
          approval_id: id,
        },
      });

      return res.json({
        success,
      });
    } catch (error) {
      console.error('AutoRouter reject error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

/**
 * GET /api/v1/autorouter/pending
 * Get pending approvals
 */
router.get(
  '/pending',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const pending = await autoRouterService.getPendingApprovals();

      return res.json({
        success: true,
        pending,
      });
    } catch (error) {
      console.error('AutoRouter pending error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

/**
 * POST /api/v1/autorouter/learning
 * Apply learning loop and get routing adjustments
 */
router.post(
  '/learning',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const adjustments = await autoRouterService.applyLearning();

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'autorouter_learning',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: {
          adjustments_count: Object.keys(adjustments).length,
        },
      });

      return res.json({
        success: true,
        adjustments,
      });
    } catch (error) {
      console.error('AutoRouter learning error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

export default router;

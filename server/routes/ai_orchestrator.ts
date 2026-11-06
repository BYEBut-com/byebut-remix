/**
 * AI Orchestrator API Routes
 *
 * Express proxy to Rust Sidecar AI Orchestrator endpoints:
 * - POST /api/v1/ai/chat              - Conversational Chat & Intent Routing
 * - POST /api/v1/ai/execute           - Direct Multimodal Pipeline Execution
 * - GET  /api/v1/ai/pending-approvals - List semi-autonomous pending approvals
 * - POST /api/v1/ai/approve/:id       - Approve or reject pending action
 *
 * Integrated with Swarm Coordinator for multi-orchestrator coordination
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { SwarmCoordinator } from '../services/swarmCoordinator.js';
import { ApprovalQueue } from '../services/approvalQueue.js';

const router = Router();
const rustBridge = new RustSidecarBridge();
const swarmCoordinator = new SwarmCoordinator();
const approvalQueue = new ApprovalQueue();

const ChatRequestSchema = z.object({
  prompt: z.string().min(1).max(2000),
  session_id: z.string().optional(),
  domain: z.string().optional(),
  require_approval: z.boolean().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

const ApproveRequestSchema = z.object({
  approve: z.boolean(),
  reviewer: z.string().optional(),
});

/**
 * POST /api/v1/ai/chat
 * Procesa conversación o comando a través del AI Orchestrator en Rust
 */
router.post('/chat', async (req: Request, res: Response) => {
  try {
    const validated = ChatRequestSchema.parse(req.body);
    const result = await rustBridge.proxyRequest('POST', '/api/v1/ai/chat', validated);
    res.json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: 'Validation error', details: error.issues });
    } else {
      res.status(500).json({ success: false, error: error.message || 'Error processing AI chat' });
    }
  }
});

/**
 * POST /api/v1/ai/execute
 * Ejecuta comando unificado a través del workflow manager
 */
router.post('/execute', async (req: Request, res: Response) => {
  try {
    const validated = ChatRequestSchema.parse(req.body);
    const result = await rustBridge.proxyRequest('POST', '/api/v1/ai/execute', validated);
    res.json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: 'Validation error', details: error.issues });
    } else {
      res
        .status(500)
        .json({ success: false, error: error.message || 'Error executing AI workflow' });
    }
  }
});

/**
 * GET /api/v1/ai/pending-approvals
 * Obtiene acciones en cola de revisión semi-autónoma
 */
router.get('/pending-approvals', async (_req: Request, res: Response) => {
  try {
    const result = await rustBridge.proxyRequest('GET', '/api/v1/ai/pending-approvals');
    res.json(result);
  } catch (error: any) {
    res
      .status(500)
      .json({ success: false, error: error.message || 'Error retrieving pending approvals' });
  }
});

/**
 * POST /api/v1/ai/approve/:id
 * Aprueba o rechaza una acción pendiente
 */
router.post('/approve/:id', async (req: Request, res: Response) => {
  try {
    const validated = ApproveRequestSchema.parse(req.body);
    const result = await rustBridge.proxyRequest(
      'POST',
      `/api/v1/ai/approve/${req.params.id}`,
      validated
    );
    res.json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: 'Validation error', details: error.issues });
    } else {
      res.status(500).json({ success: false, error: error.message || 'Error resolving approval' });
    }
  }
});

/**
 * GET /api/v1/ai/coordinator/status
 * Get swarm coordinator status
 */
router.get('/coordinator/status', async (_req: Request, res: Response) => {
  try {
    const statuses = swarmCoordinator.getOrchestratorStatuses();
    const stats = swarmCoordinator.getCoordinatorStats();

    res.json({
      success: true,
      orchestrators: statuses,
      stats,
      uptime_ms: swarmCoordinator.getUptimeMs(),
    });
  } catch (error: any) {
    res
      .status(500)
      .json({ success: false, error: error.message || 'Error getting coordinator status' });
  }
});

/**
 * GET /api/v1/ai/coordinator/history
 * Get coordination history
 */
router.get('/coordinator/history', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const history = swarmCoordinator.getCoordinationHistory(limit);

    res.json({
      success: true,
      history,
    });
  } catch (error: any) {
    res
      .status(500)
      .json({ success: false, error: error.message || 'Error getting coordination history' });
  }
});

/**
 * GET /api/v1/ai/approval-queue/stats
 * Get approval queue statistics
 */
router.get('/approval-queue/stats', async (_req: Request, res: Response) => {
  try {
    const stats = approvalQueue.getStats();
    res.json({
      success: true,
      stats,
    });
  } catch (error: any) {
    res
      .status(500)
      .json({ success: false, error: error.message || 'Error getting approval queue stats' });
  }
});

export default router;

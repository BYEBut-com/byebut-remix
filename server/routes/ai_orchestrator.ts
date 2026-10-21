/**
 * AI Orchestrator API Routes
 *
 * Express proxy to Rust Sidecar AI Orchestrator endpoints:
 * - POST /api/v1/ai/chat              - Conversational Chat & Intent Routing
 * - POST /api/v1/ai/execute           - Direct Multimodal Pipeline Execution
 * - GET  /api/v1/ai/pending-approvals - List semi-autonomous pending approvals
 * - POST /api/v1/ai/approve/:id       - Approve or reject pending action
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { RustSidecarBridge } from '../services/rustBridge.js';

const router = Router();
const rustBridge = new RustSidecarBridge();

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

export default router;

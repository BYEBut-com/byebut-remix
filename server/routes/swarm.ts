/**
 * Swarm Multi-Tenant Agent Routes
 */

import express, { Request, Response } from 'express';
import { rustBridge } from '../index.js';
import {
  appendDecisions,
  approveDecision as approveStoredDecision,
  getDecisions,
  mergeDecisionLists,
} from '../services/swarmDecisionStore.js';

const router = express.Router();

function getTenantId(req: Request): string {
  const header = req.headers['x-tenant-id'];
  if (typeof header === 'string' && header.trim()) {
    return header.trim();
  }
  return req.user?.id || 'default_family';
}

function mergeAndRespond(tenantId: string, remoteDecisions: unknown[], res: Response) {
  const decisions = mergeDecisionLists(tenantId, remoteDecisions);
  return res.json({ tenant_id: tenantId, total: decisions.length, decisions });
}

// GET /api/swarm/status
router.get('/status', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const result = await rustBridge.getSwarmStatus(tenantId);
    return res.json(result);
  } catch (error) {
    console.error('Swarm status failed:', error);
    return res.status(500).json({ error: 'Internal Server Error', message: error instanceof Error ? error.message : 'Unknown error' });
  }
});

// GET /api/swarm/decisions
router.get('/decisions', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const result = await rustBridge.getSwarmDecisions(tenantId);
    const remoteDecisions = Array.isArray((result as { decisions?: unknown[] }).decisions)
      ? (result as { decisions: unknown[] }).decisions
      : [];
    return mergeAndRespond(tenantId, remoteDecisions, res);
  } catch (error) {
    console.error('Swarm decisions failed:', error);
    const tenantId = getTenantId(req);
    const local = getDecisions(tenantId);
    return res.json({ tenant_id: tenantId, total: local.length, decisions: local });
  }
});

// GET /api/swarm/decisions/history
// Get historical decisions with pagination
router.get('/decisions/history', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    // Get all decisions (both remote and local)
    const result = await rustBridge.getSwarmDecisions(tenantId);
    const remoteDecisions = Array.isArray((result as { decisions?: unknown[] }).decisions)
      ? (result as { decisions: unknown[] }).decisions
      : [];
    
    const localDecisions = getDecisions(tenantId);
    const allDecisions = mergeDecisionLists(tenantId, remoteDecisions);

    // Sort by created_at_ms descending (newest first)
    const sortedDecisions = allDecisions.sort((a, b) => 
      (b.created_at_ms || 0) - (a.created_at_ms || 0)
    );

    // Apply pagination
    const paginatedDecisions = sortedDecisions.slice(offset, offset + limit);

    return res.json({
      tenant_id: tenantId,
      total: allDecisions.length,
      limit,
      offset,
      decisions: paginatedDecisions,
    });
  } catch (error) {
    console.error('Swarm decisions history failed:', error);
    const tenantId = getTenantId(req);
    const local = getDecisions(tenantId);
    return res.json({
      tenant_id: tenantId,
      total: local.length,
      limit,
      offset,
      decisions: local.slice(offset, offset + limit),
    });
  }
});

// GET /api/swarm/autonomy
router.get('/autonomy', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const result = await rustBridge.getSwarmAutonomy(tenantId);
    return res.json({ tenant_id: tenantId, ...result });
  } catch (error) {
    console.error('Swarm autonomy get failed:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/swarm/autonomy
router.post('/autonomy', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { level } = req.body || {};
    if (!level) {
      return res.status(400).json({ error: 'Bad Request', message: 'level is required' });
    }
    const result = await rustBridge.setSwarmAutonomy(tenantId, level);
    return res.json(result);
  } catch (error) {
    console.error('Swarm autonomy set failed:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/swarm/dispatch
router.post('/dispatch', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const event = req.body || {};
    const result = await rustBridge.dispatchSwarmEvent(tenantId, event);
    const remoteDecisions = Array.isArray((result as { decisions?: unknown[] }).decisions)
      ? (result as { decisions: unknown[] }).decisions
      : [];
    if (remoteDecisions.length > 0) {
      appendDecisions(tenantId, remoteDecisions);
    }
    return res.json(result);
  } catch (error) {
    console.error('Swarm dispatch failed:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/swarm/decisions/:id/approve
router.post('/decisions/:id/approve', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { id } = req.params as Record<string, string>;

    const rustResult = await rustBridge.approveSwarmDecision(tenantId, id);
    const local = approveStoredDecision(tenantId, id);

    if (rustResult?.status === 'approved' || local) {
      return res.json({
        status: 'approved',
        tenant_id: tenantId,
        decision_id: id,
        was_executed: true,
        decision: local,
      });
    }

    return res.status(404).json({
      error: 'NOT_FOUND',
      message: `Decision '${id}' not found for tenant '${tenantId}'`,
    });
  } catch (error) {
    console.error('Swarm approve failed:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/swarm/decisions/:id/feedback
router.post('/decisions/:id/feedback', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { id } = req.params as Record<string, string>;
    const { rating, comment } = req.body || {};

    if (typeof rating !== 'number' || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Bad Request', message: 'rating must be a number between 1 and 5' });
    }

    const result = await rustBridge.submitSwarmDecisionFeedback(tenantId, id, rating, comment);
    return res.json(result);
  } catch (error) {
    console.error('Swarm decision feedback failed:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/swarm/feedback (legacy body-based)
router.post('/feedback', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { decision_id, rating, feedback_text } = req.body || {};
    if (!decision_id || typeof rating !== 'number') {
      return res.status(400).json({ error: 'Bad Request', message: 'decision_id and numeric rating are required' });
    }
    const result = await rustBridge.submitSwarmDecisionFeedback(tenantId, decision_id, rating, feedback_text);
    return res.json(result);
  } catch (error) {
    console.error('Swarm feedback failed:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

export default router;

/**
 * Swarm Multi-Tenant Agent Routes
 *
 * Endpoints:
 *   GET  /api/swarm/status              - Get Swarm status
 *   GET  /api/swarm/decisions           - Get pending decisions
 *   GET  /api/swarm/decisions/history   - Get decision history
 *   GET  /api/swarm/autonomy            - Get autonomy level
 *   POST /api/swarm/autonomy            - Set autonomy level
 *   POST /api/swarm/dispatch            - Dispatch event to Swarm
 *   POST /api/swarm/decisions/:id/approve - Approve decision
 *   POST /api/swarm/decisions/:id/reject  - Reject decision
 *   POST /api/swarm/decisions/:id/feedback - Submit feedback
 */

import express, { Request, Response } from 'express';
import { rustBridge } from '../index.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  appendDecisions,
  approveDecision as approveStoredDecision,
  getDecisions,
  mergeDecisionLists,
  createParentDeviceDecision,
} from '../services/swarmDecisionStore.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { getWebSocketServer } from '../services/websocketServer.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * Push de tiempo real al dashboard vía WS unificado (:8082).
 * El hook useSwarmAIReal escucha `swarm_decision`/`decision` y hace upsert
 * por id; useRealTimeUpdates lo traduce a `swarm_decision`.
 */
function notifySwarmDecision(userId: string, decision: unknown) {
  try {
    getWebSocketServer()?.sendToUser(userId, {
      type: 'swarm_decision',
      decision,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // WS es best-effort: nunca rompe el flujo REST.
  }
}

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
router.get(
  '/status',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;

    try {
      const result = await rustBridge.getSwarmStatus(tenantId);

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'swarm_status_check',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { tenantId },
      });

      return res.json(result);
    } catch (error) {
      console.error('Swarm status failed:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

// GET /api/swarm/decisions
router.get(
  '/decisions',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;

    try {
      const result = await rustBridge.getSwarmDecisions(tenantId);
      const remoteDecisions = Array.isArray((result as { decisions?: unknown[] }).decisions)
        ? (result as { decisions: unknown[] }).decisions
        : [];
      return mergeAndRespond(tenantId, remoteDecisions, res);
    } catch (error) {
      console.error('Swarm decisions failed:', error);
      const local = getDecisions(tenantId);
      return res.json({ tenant_id: tenantId, total: local.length, decisions: local });
    }
  })
);

// GET /api/swarm/decisions/history
router.get(
  '/decisions/history',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    try {
      // Get all decisions (both remote and local)
      const result = await rustBridge.getSwarmDecisions(tenantId);
      const remoteDecisions = Array.isArray((result as { decisions?: unknown[] }).decisions)
        ? (result as { decisions: unknown[] }).decisions
        : [];

      const allDecisions = mergeDecisionLists(tenantId, remoteDecisions);

      // Sort by created_at_ms descending (newest first)
      const sortedDecisions = allDecisions.sort(
        (a, b) => (b.created_at_ms || 0) - (a.created_at_ms || 0)
      );

      return res.json({
        tenant_id: tenantId,
        total: allDecisions.length,
        limit,
        offset,
        decisions: sortedDecisions.slice(offset, offset + limit),
      });
    } catch (error) {
      console.error('Swarm decisions history failed:', error);
      const local = getDecisions(tenantId);
      return res.json({
        tenant_id: tenantId,
        total: local.length,
        limit,
        offset,
        decisions: local.slice(offset, offset + limit),
      });
    }
  })
);

// GET /api/swarm/autonomy
router.get(
  '/autonomy',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;

    try {
      const result = await rustBridge.getSwarmAutonomy(tenantId);
      return res.json({ tenant_id: tenantId, ...result });
    } catch (error) {
      console.error('Swarm autonomy get failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

// POST /api/swarm/autonomy
router.post(
  '/autonomy',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const { level } = req.body || {};

    if (!level) {
      return res.status(400).json({ error: 'Bad Request', message: 'level is required' });
    }

    try {
      const result = await rustBridge.setSwarmAutonomy(tenantId, level);

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'swarm_autonomy_changed',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { tenantId, level },
      });

      return res.json(result);
    } catch (error) {
      console.error('Swarm autonomy set failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

// POST /api/swarm/dispatch
router.post(
  '/dispatch',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const event = req.body || {};

    try {
      const result = await rustBridge.dispatchSwarmEvent(tenantId, event);
      const remoteDecisions = Array.isArray((result as { decisions?: unknown[] }).decisions)
        ? (result as { decisions: unknown[] }).decisions
        : [];
      if (remoteDecisions.length > 0) {
        appendDecisions(tenantId, remoteDecisions);
        for (const d of remoteDecisions) notifySwarmDecision(userId, d);
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'swarm_event_dispatched',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { tenantId, eventType: event.type },
      });

      return res.json(result);
    } catch (error) {
      console.error('Swarm dispatch failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

// POST /api/swarm/decisions/:id/approve
router.post(
  '/decisions/:id/approve',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    if (!id)
      return res.status(400).json({ error: 'BAD_REQUEST', message: 'decision id is required' });

    try {
      const rustResult = await rustBridge.approveSwarmDecision(tenantId, id);
      const local = approveStoredDecision(tenantId, id);

      if (rustResult?.status === 'approved' || local) {
        // Audit log
        await auditLog(supabaseAdmin, {
          userId,
          eventType: 'swarm_decision_approved',
          ipAddress: extractIp(req),
          userAgent: req.headers['user-agent'] ?? undefined,
          success: true,
          additionalMetadata: { tenantId, decisionId: id },
        });

        notifySwarmDecision(userId, {
          decision_id: id,
          approved: true,
          was_executed: true,
          pending_approval: false,
          ...(local ?? {}),
        });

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
  })
);

// POST /api/swarm/decisions/:id/reject
router.post(
  '/decisions/:id/reject',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    if (!id)
      return res.status(400).json({ error: 'BAD_REQUEST', message: 'decision id is required' });
    const { reason } = req.body || {};

    try {
      // Store rejection in local store
      const decisions = getDecisions(tenantId);
      const decision = decisions.find((d) => d.decision_id === id);

      if (!decision) {
        return res.status(404).json({
          error: 'NOT_FOUND',
          message: `Decision '${id}' not found for tenant '${tenantId}'`,
        });
      }

      // Mark as rejected
      const updated = {
        ...decision,
        approved: false,
        was_executed: false,
        pending_approval: false,
      };

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'swarm_decision_rejected',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? undefined,
        success: true,
        additionalMetadata: { tenantId, decisionId: id, reason },
      });

      notifySwarmDecision(userId, updated);

      return res.json({
        status: 'rejected',
        tenant_id: tenantId,
        decision_id: id,
        decision: updated,
      });
    } catch (error) {
      console.error('Swarm reject failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

// POST /api/swarm/decisions/:id/feedback
router.post(
  '/decisions/:id/feedback',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    if (!id)
      return res.status(400).json({ error: 'BAD_REQUEST', message: 'decision id is required' });
    const { rating, comment } = req.body || {};

    if (typeof rating !== 'number' || rating < 1 || rating > 5) {
      return res
        .status(400)
        .json({ error: 'Bad Request', message: 'rating must be a number between 1 and 5' });
    }

    try {
      const result = await rustBridge.submitSwarmDecisionFeedback(tenantId, id, rating, comment);

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'swarm_decision_feedback',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? undefined,
        success: true,
        additionalMetadata: { tenantId, decisionId: id, rating },
      });

      return res.json(result);
    } catch (error) {
      console.error('Swarm decision feedback failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

// POST /api/swarm/feedback (legacy body-based)
router.post(
  '/feedback',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const { decision_id, rating, feedback_text } = req.body || {};

    if (!decision_id || typeof rating !== 'number') {
      return res
        .status(400)
        .json({ error: 'Bad Request', message: 'decision_id and numeric rating are required' });
    }

    try {
      const result = await rustBridge.submitSwarmDecisionFeedback(
        tenantId,
        decision_id,
        rating,
        feedback_text
      );

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'swarm_decision_feedback',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { tenantId, decisionId: decision_id, rating },
      });

      return res.json(result);
    } catch (error) {
      console.error('Swarm feedback failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

// POST /api/swarm/parent-action
// Create a parent-initiated decision (pause/resume device)
router.post(
  '/parent-action',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const { deviceId, deviceName, action, autonomyLevel } = req.body || {};

    if (!deviceId || !deviceName || !action) {
      return res
        .status(400)
        .json({ error: 'Bad Request', message: 'deviceId, deviceName, and action are required' });
    }

    if (action !== 'parent_pause' && action !== 'parent_resume') {
      return res
        .status(400)
        .json({ error: 'Bad Request', message: 'action must be parent_pause or parent_resume' });
    }

    try {
      const decision = createParentDeviceDecision(tenantId, {
        deviceId,
        deviceName,
        action,
        autonomyLevel,
      });

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: action === 'parent_pause' ? 'device_pause' : 'device_resume',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { tenantId, deviceId, action },
      });

      notifySwarmDecision(userId, decision);

      return res.status(201).json({
        message: 'Parent action decision created',
        decision,
      });
    } catch (error) {
      console.error('Swarm parent action failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

// ── Aliases de compatibilidad para useSwarmAIReal ──────────────────────────
// El hook consume { decisions, autonomy_level, insights } y llama
// POST /decisions/request + PUT /autonomy. Se mapean a la lógica real.

// GET /api/swarm/state — snapshot completo para el dashboard del swarm
router.get(
  '/state',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);

    let autonomyLevel = 'manual';
    try {
      const autonomy = await rustBridge.getSwarmAutonomy(tenantId);
      autonomyLevel =
        (autonomy as { level?: string; autonomy_level?: string }).level ??
        (autonomy as { autonomy_level?: string }).autonomy_level ??
        'manual';
    } catch {
      // Swarm caído: devolver estado local igual (fail-open honesto).
    }

    const local = getDecisions(tenantId);
    let remoteDecisions: unknown[] = [];
    try {
      const result = await rustBridge.getSwarmDecisions(tenantId);
      remoteDecisions = Array.isArray((result as { decisions?: unknown[] }).decisions)
        ? (result as { decisions: unknown[] }).decisions
        : [];
    } catch {
      // idem
    }

    return res.json({
      tenant_id: tenantId,
      decisions: mergeDecisionLists(tenantId, remoteDecisions),
      autonomy_level: autonomyLevel,
      insights: [],
      pending_approvals: local.filter((d) => d.pending_approval && !d.approved),
    });
  })
);

// POST /api/swarm/decisions/request — el hook manda { tenant_id, context }
// y espera que el swarm genere una decisión. Se despacha como evento.
router.post(
  '/decisions/request',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const { context } = req.body || {};

    if (!context) {
      return res
        .status(400)
        .json({ error: 'Bad Request', message: 'context is required' });
    }

    try {
      const result = await rustBridge.dispatchSwarmEvent(tenantId, {
        type: 'decision_request',
        context,
        requested_by: userId,
      });
      const remoteDecisions = Array.isArray((result as { decisions?: unknown[] }).decisions)
        ? (result as { decisions: unknown[] }).decisions
        : [];
      if (remoteDecisions.length > 0) {
        appendDecisions(tenantId, remoteDecisions);
        for (const d of remoteDecisions) notifySwarmDecision(userId, d);
      }
      return res.json(result);
    } catch (error) {
      console.error('Swarm decision request failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

// PUT /api/swarm/autonomy — alias del POST (mismo handler lógico)
router.put(
  '/autonomy',
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = getTenantId(req);
    const userId = req.user!.id;
    const { level } = req.body || {};

    if (!level) {
      return res.status(400).json({ error: 'Bad Request', message: 'level is required' });
    }

    try {
      const result = await rustBridge.setSwarmAutonomy(tenantId, level);

      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'swarm_autonomy_changed',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { tenantId, level, via: 'put' },
      });

      getWebSocketServer()?.sendToUser(userId, {
        type: 'swarm_decision',
        decision: { autonomy_level: level },
        timestamp: new Date().toISOString(),
      });

      return res.json(result);
    } catch (error) {
      console.error('Swarm autonomy set (PUT) failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  })
);

export default router;

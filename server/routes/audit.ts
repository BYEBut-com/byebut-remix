/**
 * Blockchain Audit Routes
 * Endpoints for audit trail access and verification
 */

import { Router, Request, Response } from 'express';
import { blockchainAuditService } from '../services/blockchainAuditService.js';
import { requireAuth } from '../middleware/auth.js';
import logger from '../services/logger.js';

const router = Router();

router.use(requireAuth);

/**
 * POST /audit/events
 * Log an audit event
 */
router.post('/events', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { event_type, resource_id, data } = req.body;

    if (!event_type || !data) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const event = await blockchainAuditService.logEvent(event_type, userId, resource_id, data);
    res.status(201).json(event);
  } catch (error) {
    logger.error('Failed to log audit event', { error });
    res.status(500).json({ error: 'Failed to log event' });
  }

  return;
});

/**
 * GET /audit/events/resource/:resourceId
 * Get audit trail for a resource
 */
router.get('/events/resource/:resourceId', async (req: Request, res: Response) => {
  try {
    const trail = await blockchainAuditService.getResourceAuditTrail(
      req.params.resourceId as string
    );
    res.json(trail);
  } catch (error) {
    logger.error('Failed to get resource audit trail', { error });
    res.status(500).json({ error: 'Failed to get audit trail' });
  }
});

// GET /audit/logs/:orgId — alias usado por SecurityCompliancePanel
// (wiring fix 2026-11-13). orgId se trata como resourceId del audit trail.
router.get('/logs/:orgId', async (req: Request, res: Response) => {
  try {
    const trail = await blockchainAuditService.getResourceAuditTrail(req.params.orgId as string);
    const limitQuery = req.query.limit;
    const limit = Math.min(parseInt(String(limitQuery)) || 100, 500);
    const events = Array.isArray(trail) ? trail.slice(0, limit) : trail;
    res.json(events);
  } catch (error) {
    logger.error('Failed to get org audit logs', { error });
    res.status(500).json({ error: 'Failed to get audit logs' });
  }
});

/**
 * GET /audit/events/actor/:actorId
 * Get all audit events for an actor
 */
router.get('/events/actor/:actorId', async (req: Request, res: Response) => {
  try {
    const limitQuery = req.query.limit as any;
    const limitStr: string = Array.isArray(limitQuery)
      ? limitQuery[0]
      : typeof limitQuery === 'string'
        ? limitQuery
        : '100';
    const limit = Math.min(parseInt(limitStr) || 100, 500);
    const trail = await blockchainAuditService.getActorAuditTrail(
      req.params.actorId as string,
      limit
    );
    res.json(trail);
  } catch (error) {
    logger.error('Failed to get actor audit trail', { error });
    res.status(500).json({ error: 'Failed to get audit trail' });
  }
});

/**
 * POST /audit/verify
 * Verify integrity of audit trail
 */
router.post('/verify', async (req: Request, res: Response) => {
  try {
    const { start_event_id, end_event_id } = req.body;

    if (!start_event_id || !end_event_id) {
      return res.status(400).json({ error: 'Missing event IDs' });
    }

    const isValid = await blockchainAuditService.verifyAuditTrail(start_event_id, end_event_id);
    res.json({
      verified: isValid,
      status: isValid ? 'integrity_verified' : 'integrity_compromised',
    });
  } catch (error) {
    logger.error('Failed to verify audit trail', { error });
    res.status(500).json({ error: 'Failed to verify' });
  }

  return;
});

/**
 * GET /audit/integrity-report
 * Get chain integrity report
 */
router.get('/integrity-report', async (req: Request, res: Response) => {
  try {
    const report = await blockchainAuditService.getChainIntegrityReport();
    res.json(report);
  } catch (error) {
    logger.error('Failed to get integrity report', { error });
    res.status(500).json({ error: 'Failed to get report' });
  }
});

/**
 * POST /audit/commit-batch
 * Manually commit pending events to Merkle tree
 */
router.post('/commit-batch', async (req: Request, res: Response) => {
  try {
    const merkleRoot = await blockchainAuditService.commitBatchToMerkleTree();
    res.json({ merkle_root: merkleRoot });
  } catch (error) {
    logger.error('Failed to commit batch', { error });
    res.status(500).json({ error: 'Failed to commit batch' });
  }
});

export default router;

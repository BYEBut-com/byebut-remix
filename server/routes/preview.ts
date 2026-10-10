/**
 * Preview Routes - Live preview API for generated apps
 * POST /api/v1/generator/preview/:id - Create preview session
 * GET /api/v1/generator/preview/:id/status - Get preview status
 * DELETE /api/v1/generator/preview/:id - Stop preview
 * PUT /api/v1/generator/preview/:id/update - Update preview with new files
 */

import { Router, Request, Response } from 'express';
import { previewManager } from '../services/previewService.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { getSingleRouteParam } from '../utils/routeParams.js';

export const previewRouter = Router();

/**
 * POST /api/v1/generator/preview/:id
 * Create a new preview session (ADMIN ONLY)
 */
previewRouter.post('/preview/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid app id' });
    const { port } = req.body;

    const session = await previewManager.createPreview({
      app_id: id,
      port,
    });

    return res.json({
      app_id: session.app_id,
      port: session.port,
      status: session.status,
      preview_url: `http://localhost:${session.port}`,
      started_at: session.started_at,
    });
  } catch (error: any) {
    logger.error('[Preview] create preview error:', error);
    return res.status(500).json({
      error: 'Failed to create preview',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/preview/:id/status
 * Get preview session status (ADMIN ONLY)
 */
previewRouter.get('/preview/:id/status', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid app id' });
    const session = previewManager.getPreview(id);

    if (!session) {
      return res.status(404).json({ error: 'Preview session not found' });
    }

    return res.json({
      app_id: session.app_id,
      port: session.port,
      status: session.status,
      preview_url: `http://localhost:${session.port}`,
      started_at: session.started_at,
      last_activity: session.last_activity,
    });
  } catch (error: any) {
    logger.error('[Preview] get status error:', error);
    return res.status(500).json({
      error: 'Failed to get preview status',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/v1/generator/preview/:id
 * Stop preview session (ADMIN ONLY)
 */
previewRouter.delete('/preview/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid app id' });
    await previewManager.stopPreview(id);

    return res.json({ success: true, message: 'Preview stopped' });
  } catch (error: any) {
    logger.error('[Preview] stop preview error:', error);
    return res.status(500).json({
      error: 'Failed to stop preview',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * PUT /api/v1/generator/preview/:id/update
 * Update preview with new files (hot-reload) (ADMIN ONLY)
 */
previewRouter.put('/preview/:id/update', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid app id' });
    const { files } = req.body;

    if (!files || typeof files !== 'object') {
      return res.status(400).json({ error: 'files object is required' });
    }

    await previewManager.updatePreview(id, files);

    return res.json({ success: true, message: 'Preview updated' });
  } catch (error: any) {
    logger.error('[Preview] update preview error:', error);
    return res.status(500).json({
      error: 'Failed to update preview',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

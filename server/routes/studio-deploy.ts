/**
 * Studio Deploy Routes — Phase 3
 * POST /api/v1/studio/apps/:id/deploy — Generate and start deployment
 * GET /api/v1/studio/apps/:id/deployment-status — Check deployment status
 * GET /api/v1/studio/deployments — List all deployments for user
 */

import { Router, Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { pool } from '../services/dbPool.js';
import { deploymentService, type GeneratedApp } from '../services/deploymentService.js';

export const studioDeployRouter = Router();

/**
 * Check ownership of an app
 */
async function checkAppOwnership(appId: string, userId: string): Promise<GeneratedApp | null> {
  try {
    const result = await pool.query(
      `SELECT id, app_name, domain, capabilities, tech_stack, created_at
       FROM generated_apps
       WHERE id = $1 AND owner_id = $2`,
      [appId, userId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      app_name: row.app_name,
      domain: row.domain,
      capabilities: row.capabilities || [],
      tech_stack: row.tech_stack || {},
      created_at: row.created_at,
    };
  } catch (error) {
    logger.error('[Studio Deploy] checkAppOwnership failed:', error);
    return null;
  }
}

/**
 * Validate and extract app ID from route params
 */
function getValidAppId(paramId: unknown): string | null {
  if (typeof paramId === 'string' && paramId.trim()) {
    return paramId;
  }
  return null;
}

/**
 * POST /api/v1/studio/apps/:id/deploy
 * Generate deployment configuration and start deployment
 */
studioDeployRouter.post(
  '/:id/deploy',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appId = getValidAppId(req.params.id);
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      if (!appId) {
        return res.status(400).json({ error: 'App ID is required' });
      }

      const app = await checkAppOwnership(appId, userId);
      if (!app) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'You do not own this app or it does not exist',
        });
      }

      const config = await deploymentService.generateDeployConfig(app);
      const deployment = await deploymentService.startDeployment({
        app_id: appId,
        config,
        userId,
      });

      // Trigger actual deployment to Vercel (async, non-blocking)
      deploymentService.deployToVercel(deployment.id, app).then((result) => {
        if (result.success) {
          logger.info('[Studio Deploy] Vercel deployment successful', {
            deployment_id: deployment.id,
            deployment_url: result.deploymentUrl,
          });
        } else {
          logger.warn('[Studio Deploy] Vercel deployment failed', {
            deployment_id: deployment.id,
            error: result.error,
          });
        }
      });

      return res.json({
        success: true,
        deployment_id: deployment.id,
        status: 'pending',
        deployment_url: null,
        monitoring_url: `/dashboard/deployments/${deployment.id}`,
        message: 'Deployment started. Vercel deploy will trigger in background.',
      });
    } catch (error: any) {
      logger.error('[Studio Deploy] POST deploy failed:', error);
      return res.status(500).json({
        error: 'Deployment failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * GET /api/v1/studio/apps/:id/deployment-status
 */
studioDeployRouter.get(
  '/:id/deployment-status',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appId = getValidAppId(req.params.id);
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      if (!appId) {
        return res.status(400).json({ error: 'App ID is required' });
      }

      const deployment = await deploymentService.getDeploymentStatus(appId, userId);

      if (!deployment) {
        return res.json({
          success: true,
          status: 'not_found',
          message: 'No deployment found for this app',
        });
      }

      return res.json({
        success: true,
        deployment_id: deployment.id,
        status: deployment.status,
        deployment_url: deployment.deployment_url || null,
        error_log: deployment.error_log || null,
      });
    } catch (error: any) {
      logger.error('[Studio Deploy] GET status failed:', error);
      return res.status(500).json({
        error: 'Failed to fetch deployment status',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * GET /api/v1/studio/deployments
 */
studioDeployRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const deployments = await deploymentService.listDeployments(userId);

    return res.json({
      success: true,
      count: deployments.length,
      deployments: deployments.map((d) => ({
        deployment_id: d.id,
        app_id: d.app_id,
        status: d.status,
      })),
    });
  } catch (error: any) {
    logger.error('[Studio Deploy] GET list failed:', error);
    return res.status(500).json({
      error: 'Failed to list deployments',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/studio/apps/:id/deployment-config
 */
studioDeployRouter.get(
  '/:id/deployment-config',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appId = getValidAppId(req.params.id);
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      if (!appId) {
        return res.status(400).json({ error: 'App ID is required' });
      }

      const app = await checkAppOwnership(appId, userId);
      if (!app) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const config = await deploymentService.generateDeployConfig(app);

      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="deployment-config-${appId.slice(0, 8)}.json"`
      );

      return res.json({
        app_id: appId,
        app_name: app.app_name,
        generated_at: new Date().toISOString(),
        config,
      });
    } catch (error: any) {
      logger.error('[Studio Deploy] GET config failed:', error);
      return res.status(500).json({
        error: 'Failed to generate deployment config',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

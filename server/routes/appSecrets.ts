/**
 * App Secrets Routes - Per-app secret management API
 * POST /api/v1/generator/secrets/:id - Create secret for app
 * GET /api/v1/generator/secrets/:id - List all secrets for app
 * GET /api/v1/generator/secrets/:id/:key - Get specific secret (decrypted)
 * PUT /api/v1/generator/secrets/:id/:key - Update secret
 * DELETE /api/v1/generator/secrets/:id/:key - Delete secret
 */

import { Router, Request, Response } from 'express';
import {
  createSecret,
  getAppSecrets,
  getSecret,
  updateSecret,
  deleteSecret,
  checkSecretsNeedingRotation,
} from '../services/appSecretsService.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { getSingleRouteParam } from '../utils/routeParams.js';

export const appSecretsRouter = Router();

/**
 * POST /api/v1/generator/secrets/:id
 * Create a new secret for an app (ADMIN ONLY)
 */
appSecretsRouter.post('/secrets/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid app id' });
    const {
      secret_key,
      secret_value,
      secret_type,
      provider,
      description,
      rotation_interval_days,
      metadata,
    } = req.body;

    // Validate input
    if (!secret_key || typeof secret_key !== 'string') {
      return res.status(400).json({ error: 'secret_key is required' });
    }

    if (!secret_value || typeof secret_value !== 'string') {
      return res.status(400).json({ error: 'secret_value is required' });
    }

    if (
      !secret_type ||
      !['api_key', 'token', 'password', 'certificate', 'other'].includes(secret_type)
    ) {
      return res.status(400).json({ error: 'Invalid secret_type' });
    }

    const secret = await createSecret(
      {
        app_id: id,
        secret_key,
        secret_value,
        secret_type,
        provider,
        description,
        rotation_interval_days,
        metadata,
      },
      user.id
    );

    return res.status(201).json(secret);
  } catch (error: any) {
    logger.error('[AppSecrets] create secret error:', error);
    return res.status(500).json({
      error: 'Failed to create secret',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/secrets/:id
 * List all secrets for an app (without decrypted values) (ADMIN ONLY)
 */
appSecretsRouter.get('/secrets/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid app id' });
    const secrets = await getAppSecrets(id, user.id);

    return res.json({ secrets });
  } catch (error: any) {
    logger.error('[AppSecrets] list secrets error:', error);
    return res.status(500).json({
      error: 'Failed to list secrets',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/secrets/:id/:key
 * Get a specific secret (with decrypted value) (ADMIN ONLY)
 */
appSecretsRouter.get('/secrets/:id/:key', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    const key = getSingleRouteParam(req.params.key);
    if (!id || !key) return res.status(400).json({ error: 'Invalid app id or secret key' });
    const secret = await getSecret(id, key, user.id);

    return res.json(secret);
  } catch (error: any) {
    logger.error('[AppSecrets] get secret error:', error);
    return res.status(500).json({
      error: 'Failed to get secret',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * PUT /api/v1/generator/secrets/:id/:key
 * Update a secret (ADMIN ONLY)
 */
appSecretsRouter.put('/secrets/:id/:key', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    const key = getSingleRouteParam(req.params.key);
    if (!id || !key) return res.status(400).json({ error: 'Invalid app id or secret key' });
    const { secret_value } = req.body;

    if (!secret_value || typeof secret_value !== 'string') {
      return res.status(400).json({ error: 'secret_value is required' });
    }

    const secret = await updateSecret(id, key, secret_value, user.id);

    return res.json(secret);
  } catch (error: any) {
    logger.error('[AppSecrets] update secret error:', error);
    return res.status(500).json({
      error: 'Failed to update secret',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/v1/generator/secrets/:id/:key
 * Delete a secret (ADMIN ONLY)
 */
appSecretsRouter.delete('/secrets/:id/:key', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = getSingleRouteParam(req.params.id);
    const key = getSingleRouteParam(req.params.key);
    if (!id || !key) return res.status(400).json({ error: 'Invalid app id or secret key' });
    await deleteSecret(id, key, user.id);

    return res.json({ success: true, message: 'Secret deleted' });
  } catch (error: any) {
    logger.error('[AppSecrets] delete secret error:', error);
    return res.status(500).json({
      error: 'Failed to delete secret',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/secrets/check-rotation
 * Check for secrets that need rotation (ADMIN ONLY - cron job endpoint)
 */
appSecretsRouter.get(
  '/secrets/check-rotation',
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      if (!user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const secretsNeedingRotation = await checkSecretsNeedingRotation();

      return res.json({
        count: secretsNeedingRotation.length,
        secrets: secretsNeedingRotation,
      });
    } catch (error: any) {
      logger.error('[AppSecrets] check rotation error:', error);
      return res.status(500).json({
        error: 'Failed to check rotation',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

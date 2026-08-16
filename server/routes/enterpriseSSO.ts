/**
 * ByeBut Backend - Enterprise SSO Routes
 *
 * Endpoints para configuración y gestión de SSO enterprise.
 *
 * Endpoints:
 *   GET    /api/enterprise-sso/providers               - List available SSO providers
 *   GET    /api/enterprise-sso/providers/:provider     - Get provider metadata
 *   POST   /api/organizations/:id/sso/config          - Configure SSO for organization
 *   GET    /api/organizations/:id/sso/config          - Get SSO configuration
 *   DELETE /api/organizations/:id/sso/config          - Disable SSO
 *   GET    /api/organizations/:id/sso/login-url       - Generate SSO login URL
 *   POST   /api/organizations/:id/sso/saml/assertion  - Handle SAML assertion
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, schemas } from '../middleware/validation.js';
import { requireOrganizationMembership } from '../services/accessControl.js';
import { 
  configureSSO, 
  getSSOConfig, 
  disableSSO, 
  generateSSOLoginURL, 
  handleSAMLAssertion,
  getAllProviderMetadata,
  getProviderMetadata,
} from '../services/enterpriseSSO.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import type { AuditLogEntry } from '../services/auditLogger.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/enterprise-sso/providers
 * List all available SSO providers
 */
router.get('/providers', async (req: Request, res: Response) => {
  try {
    const providers = getAllProviderMetadata();
    res.status(200).json({ providers });
  } catch (error) {
    console.error('[EnterpriseSSO] List providers error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list providers' });
  }
});

/**
 * GET /api/enterprise-sso/providers/:provider
 * Get metadata for a specific provider
 */
router.get('/providers/:provider', async (req: Request, res: Response) => {
  try {
    const { provider } = req.params;
    const metadata = getProviderMetadata(provider as any);

    if (!metadata) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Provider not found' });
      return;
    }

    res.status(200).json({ provider: metadata });
  } catch (error) {
    console.error('[EnterpriseSSO] Get provider error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get provider metadata' });
  }
});

/**
 * POST /api/organizations/:id/sso/config
 * Configure SSO for an organization (solo owner/admin)
 */
router.post('/:id/sso/config', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;
    const { provider, enabled, config } = req.body || {};

    const member = await requireOrganizationMembership(userId, id, ['owner', 'admin']);
    if (!member) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners and admins can configure SSO' });
      return;
    }

    if (!provider || !config) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Provider and config are required' });
      return;
    }

    const result = await configureSSO(id, {
      provider,
      organizationId: id,
      enabled: enabled !== false,
      config,
    }, {
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      userId,
    });

    if (!result.success) {
      res.status(400).json({ error: 'CONFIG_FAILED', message: result.error });
      return;
    }

    res.status(200).json({ message: 'SSO configured successfully' });
  } catch (error) {
    console.error('[EnterpriseSSO] Configure error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to configure SSO' });
  }
});

/**
 * GET /api/organizations/:id/sso/config
 * Get SSO configuration for an organization (solo owner/admin)
 */
router.get('/:id/sso/config', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;

    const member = await requireOrganizationMembership(userId, id, ['owner', 'admin']);
    if (!member) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners and admins can view SSO config' });
      return;
    }

    const config = await getSSOConfig(id);

    if (!config) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'SSO not configured for this organization' });
      return;
    }

    // Mask sensitive fields
    const maskedConfig = {
      ...config,
      config: {
        ...config.config,
        clientSecret: '***MASKED***',
        cert: '***MASKED***',
      },
    };

    res.status(200).json({ config: maskedConfig });
  } catch (error) {
    console.error('[EnterpriseSSO] Get config error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get SSO config' });
  }
});

/**
 * DELETE /api/organizations/:id/sso/config
 * Disable SSO for an organization (solo owner/admin)
 */
router.delete('/:id/sso/config', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;

    const member = await requireOrganizationMembership(userId, id, ['owner', 'admin']);
    if (!member) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners and admins can disable SSO' });
      return;
    }

    const result = await disableSSO(id, {
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      userId,
    });

    if (!result.success) {
      res.status(400).json({ error: 'DISABLE_FAILED', message: result.error });
      return;
    }

    res.status(200).json({ message: 'SSO disabled successfully' });
  } catch (error) {
    console.error('[EnterpriseSSO] Disable error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to disable SSO' });
  }
});

/**
 * GET /api/organizations/:id/sso/login-url
 * Generate SSO login URL for an organization
 */
router.get('/:id/sso/login-url', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { redirect_to } = req.query;

    if (!redirect_to || typeof redirect_to !== 'string') {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'redirect_to parameter is required' });
      return;
    }

    const result = await generateSSOLoginURL(id, redirect_to);

    if (!result.success) {
      res.status(400).json({ error: 'GENERATE_FAILED', message: result.error });
      return;
    }

    res.status(200).json({ url: result.url });
  } catch (error) {
    console.error('[EnterpriseSSO] Generate login URL error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to generate SSO login URL' });
  }
});

/**
 * POST /api/organizations/:id/sso/saml/assertion
 * Handle SAML assertion from IdP
 */
router.post('/:id/sso/saml/assertion', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { samlResponse } = req.body || {};

    if (!samlResponse) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'SAML response is required' });
      return;
    }

    const result = await handleSAMLAssertion(id, samlResponse, {
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
    });

    if (!result.success) {
      res.status(400).json({ error: 'ASSERTION_FAILED', message: result.error });
      return;
    }

    res.status(200).json({ 
      message: 'SAML assertion processed successfully',
      userId: result.userId,
    });
  } catch (error) {
    console.error('[EnterpriseSSO] Handle SAML assertion error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to handle SAML assertion' });
  }
});

export default router;

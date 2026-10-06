/**
 * ByeBut Backend - White-Label Routes
 *
 * ISP/Telco/Reseller brand configuration management.
 *
 *  GET    /api/white-label/config         — get config for current tenant
 *  POST   /api/white-label/config         — create config (admin)
 *  PUT    /api/white-label/config         — update config (admin)
 *  DELETE /api/white-label/config         — deactivate config (admin)
 *  GET    /api/white-label/config/domain  — lookup config by domain (public)
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createWhiteLabelConfig,
  getWhiteLabelConfig,
  getWhiteLabelConfigByDomain,
  updateWhiteLabelConfig,
  deactivateWhiteLabelConfig,
  type CreateWhiteLabelConfigInput,
} from '../services/whiteLabel.js';

const router = express.Router();

// ─── Public: Domain Lookup ────────────────────────────────────────────────────

/**
 * GET /api/white-label/config/domain?host=control.isp.com
 * Used by the frontend to detect white-label context from the current hostname.
 */
router.get('/config/domain', async (req: Request, res: Response) => {
  try {
    const host = (req.query.host as string) || req.headers.host || '';
    if (!host) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'host query param required' });
      return;
    }

    // Strip port for lookup
    const domain = host.replace(/:\d+$/, '');
    const config = await getWhiteLabelConfigByDomain(domain);

    if (!config) {
      res.status(404).json({ found: false });
      return;
    }

    // Return only the brand-safe fields (no internal IDs for public route)
    res.json({
      found: true,
      brand: {
        brandName: config.brandName,
        logoUrl: config.logoUrl,
        faviconUrl: config.faviconUrl,
        primaryColor: config.primaryColor,
        accentColor: config.accentColor,
        supportEmail: config.supportEmail,
        privacyPolicyUrl: config.privacyPolicyUrl,
        termsUrl: config.termsUrl,
        features: config.features,
        customCss: config.customCss,
      },
    });
  } catch (error) {
    console.error('[WhiteLabel] Domain lookup error:', error);
    res.status(500).json({ error: 'LOOKUP_FAILED', message: 'Domain lookup failed' });
  }
});

// ─── Protected: Config CRUD ───────────────────────────────────────────────────

router.use(requireAuth);

/**
 * GET /api/white-label/config
 * Returns brand config for the requesting tenant's organization.
 * Tenant is resolved from X-Tenant-ID header or req.user's org.
 */
router.get('/config', async (req: Request, res: Response) => {
  try {
    const organizationId = (req.headers['x-tenant-id'] as string) || '';
    if (!organizationId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'X-Tenant-ID header required' });
      return;
    }

    const config = await getWhiteLabelConfig(organizationId);
    if (!config) {
      res
        .status(404)
        .json({ exists: false, message: 'No white-label config found for this tenant' });
      return;
    }

    res.json({ exists: true, config });
  } catch (error) {
    console.error('[WhiteLabel] Get config error:', error);
    res.status(500).json({ error: 'FETCH_FAILED', message: 'Failed to retrieve config' });
  }
});

/**
 * POST /api/white-label/config
 * Create a new white-label config.
 * Body: CreateWhiteLabelConfigInput
 */
router.post('/config', async (req: Request, res: Response) => {
  try {
    const {
      brandName,
      supportEmail,
      logoUrl,
      faviconUrl,
      primaryColor,
      accentColor,
      supportPhone,
      domain,
      privacyPolicyUrl,
      termsUrl,
      features,
      customCss,
      planTier,
      maxSeats,
    } = req.body;

    const organizationId = (req.headers['x-tenant-id'] as string) || req.body.organizationId;
    if (!organizationId) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'X-Tenant-ID header or organizationId body field required',
      });
      return;
    }
    if (!brandName || typeof brandName !== 'string') {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'brandName is required' });
      return;
    }
    if (!supportEmail || typeof supportEmail !== 'string') {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'supportEmail is required' });
      return;
    }

    const input: CreateWhiteLabelConfigInput = {
      organizationId,
      brandName,
      supportEmail,
      logoUrl,
      faviconUrl,
      primaryColor,
      accentColor,
      supportPhone,
      domain,
      privacyPolicyUrl,
      termsUrl,
      features,
      customCss,
      planTier,
      maxSeats,
    };

    const config = await createWhiteLabelConfig(input);
    res.status(201).json({ success: true, config });
  } catch (error) {
    console.error('[WhiteLabel] Create error:', error);
    const msg = error instanceof Error ? error.message : 'Failed to create config';
    res
      .status(msg.includes('duplicate') ? 409 : 500)
      .json({ error: 'CREATE_FAILED', message: msg });
  }
});

/**
 * PUT /api/white-label/config
 * Update an existing white-label config.
 */
router.put('/config', async (req: Request, res: Response) => {
  try {
    const organizationId = (req.headers['x-tenant-id'] as string) || req.body.organizationId;
    if (!organizationId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'X-Tenant-ID header required' });
      return;
    }

    const config = await updateWhiteLabelConfig(organizationId, req.body);
    res.json({ success: true, config });
  } catch (error) {
    console.error('[WhiteLabel] Update error:', error);
    res.status(500).json({
      error: 'UPDATE_FAILED',
      message: error instanceof Error ? error.message : 'Update failed',
    });
  }
});

/**
 * DELETE /api/white-label/config
 * Deactivate the white-label config for a tenant.
 */
router.delete('/config', async (req: Request, res: Response) => {
  try {
    const organizationId = (req.headers['x-tenant-id'] as string) || '';
    if (!organizationId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'X-Tenant-ID header required' });
      return;
    }

    await deactivateWhiteLabelConfig(organizationId);
    res.json({ success: true, message: 'White-label config deactivated' });
  } catch (error) {
    console.error('[WhiteLabel] Deactivate error:', error);
    res.status(500).json({
      error: 'DEACTIVATE_FAILED',
      message: error instanceof Error ? error.message : 'Deactivation failed',
    });
  }
});

export default router;

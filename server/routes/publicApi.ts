/**
 * ByeBut Backend - Public API Routes for B2B Partners
 *
 * This API is specifically designed for white-label partners (ISPs, telcos, schools)
 * to integrate ByeBut functionality into their own applications using the SDK.
 *
 * Authentication: API Key (X-API-Key header)
 * Rate Limiting: Per organization
 *
 * Endpoints:
 *   GET  /api/public/v1/branding              - Get organization branding
 *   GET  /api/public/v1/devices              - List devices
 *   POST /api/public/v1/devices              - Create device
 *   GET  /api/public/v1/devices/:id         - Get device details
 *   POST /api/public/v1/devices/:id/pause    - Pause device
 *   POST /api/public/v1/devices/:id/resume   - Resume device
 *   GET  /api/public/v1/devices/:id/usage   - Get device usage
 *   GET  /api/public/v1/schedules            - List schedules
 *   POST /api/public/v1/schedules            - Create schedule
 *   GET  /api/public/v1/metrics              - Get organization metrics
 */

import express, { Router, Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { validateApiKey, createApiKey, rotateApiKey } from '../services/apiKeys.js';
import { organizationRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Extend Express Request to include custom properties
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      apiKey?: string;
      organizationId?: string;
      organization?: any;
    }
  }
}

// Apply organization-level rate limiting
router.use(organizationRateLimiter);

// ─── API Key Validation Middleware ─────────────────────────────────────────────

async function requireApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  const apiKey = req.headers['x-api-key'] || req.headers['authorization']?.replace('Bearer ', '');

  if (!apiKey) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'API key is required. Use X-API-Key or Authorization header.',
    });
    return;
  }

  const validation = await validateApiKey(apiKey as string);

  if (!validation.valid) {
    res.status(401).json({
      error: 'INVALID_API_KEY',
      message: 'Invalid or expired API key',
    });
    return;
  }

  // Attach organization context to request
  req.apiKey = apiKey as string;
  req.organizationId = validation.organizationId;
  req.organization = validation.organization;

  next();
}

// Apply API key validation to all routes
router.use(requireApiKey);

// ─── Branding ─────────────────────────────────────────────────────────────────

/**
 * GET /api/public/v1/branding
 * Get organization branding configuration
 */
router.get('/branding', async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId;

    const { data, error } = await supabaseAdmin
      .from('white_label_configs')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .single();

    if (error || !data) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Branding configuration not found for this organization',
      });
      return;
    }

    res.json({
      success: true,
      branding: {
        brandName: data.brand_name,
        logoUrl: data.logo_url,
        faviconUrl: data.favicon_url,
        primaryColor: data.primary_color,
        accentColor: data.accent_color,
        supportEmail: data.support_email,
        supportPhone: data.support_phone,
        privacyPolicyUrl: data.privacy_policy_url,
        termsUrl: data.terms_url,
        features: data.features,
        customCss: data.custom_css,
      },
    });
  } catch (error) {
    console.error('[Public API] Branding error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to retrieve branding configuration',
    });
  }
});

// ─── Devices ─────────────────────────────────────────────────────────────────

/**
 * GET /api/public/v1/devices
 * List all devices for the organization
 */
router.get('/devices', async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId;

    const { data, error } = await supabaseAdmin
      .from('devices')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    res.json({
      success: true,
      devices: data || [],
    });
  } catch (error) {
    console.error('[Public API] List devices error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to list devices',
    });
  }
});

/**
 * POST /api/public/v1/devices
 * Create a new device
 */
router.post('/devices', async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId;
    const { name, platform, metadata } = req.body;

    if (!name || !platform) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'name and platform are required',
      });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('devices')
      .insert({
        organization_id: organizationId,
        name,
        platform,
        metadata: metadata || {},
        status: 'active',
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    res.status(201).json({
      success: true,
      device: data,
    });
  } catch (error) {
    console.error('[Public API] Create device error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to create device',
    });
  }
});

/**
 * GET /api/public/v1/devices/:id
 * Get device details
 */
router.get('/devices/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const deviceId = req.params.id;
    const organizationId = req.organizationId;

    const { data, error } = await supabaseAdmin
      .from('devices')
      .select('*')
      .eq('id', deviceId)
      .eq('organization_id', organizationId)
      .single();

    if (error || !data) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Device not found',
      });
      return;
    }

    res.json({
      success: true,
      device: data,
    });
  } catch (error) {
    console.error('[Public API] Get device error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to get device',
    });
  }
});

/**
 * POST /api/public/v1/devices/:id/pause
 * Pause a device
 */
router.post('/devices/:id/pause', async (req: Request, res: Response): Promise<void> => {
  try {
    const deviceId = req.params.id;
    const organizationId = req.organizationId;

    const { data, error } = await supabaseAdmin
      .from('devices')
      .update({ status: 'paused' })
      .eq('id', deviceId)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error || !data) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Device not found',
      });
      return;
    }

    res.json({
      success: true,
      device: data,
    });
  } catch (error) {
    console.error('[Public API] Pause device error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to pause device',
    });
  }
});

/**
 * POST /api/public/v1/devices/:id/resume
 * Resume a device
 */
router.post('/devices/:id/resume', async (req: Request, res: Response): Promise<void> => {
  try {
    const deviceId = req.params.id;
    const organizationId = req.organizationId;

    const { data, error } = await supabaseAdmin
      .from('devices')
      .update({ status: 'active' })
      .eq('id', deviceId)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error || !data) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Device not found',
      });
      return;
    }

    res.json({
      success: true,
      device: data,
    });
  } catch (error) {
    console.error('[Public API] Resume device error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to resume device',
    });
  }
});

/**
 * GET /api/public/v1/devices/:id/usage
 * Get device usage report
 */
router.get('/devices/:id/usage', async (req: Request, res: Response): Promise<void> => {
  try {
    const deviceId = req.params.id;
    const organizationId = req.organizationId;
    const { date } = req.query;

    const { data, error } = await supabaseAdmin
      .from('device_usage')
      .select('*')
      .eq('device_id', deviceId)
      .eq('organization_id', organizationId)
      .eq('date', date || new Date().toISOString().split('T')[0])
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No usage data for this date
        res.json({
          success: true,
          usage: {
            totalScreenTime: 0,
            appUsage: [],
            co2Saved: 0,
            focusScore: 0,
          },
        });
        return;
      }
      throw error;
    }

    res.json({
      success: true,
      usage: data,
    });
  } catch (error) {
    console.error('[Public API] Get usage error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to get usage report',
    });
  }
});

// ─── Schedules ───────────────────────────────────────────────────────────────

/**
 * GET /api/public/v1/schedules
 * List schedules for a device
 */
router.get('/schedules', async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId;
    const { deviceId } = req.query;

    let query = supabaseAdmin.from('schedules').select('*').eq('organization_id', organizationId);

    if (deviceId) {
      query = query.eq('device_id', deviceId as string);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    res.json({
      success: true,
      schedules: data || [],
    });
  } catch (error) {
    console.error('[Public API] List schedules error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to list schedules',
    });
  }
});

/**
 * POST /api/public/v1/schedules
 * Create a new schedule
 */
router.post('/schedules', async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId;
    const { deviceId, name, type, startTime, endTime, days } = req.body;

    if (!deviceId || !name || !type || !startTime || !endTime || !days) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'deviceId, name, type, startTime, endTime, and days are required',
      });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('schedules')
      .insert({
        organization_id: organizationId,
        device_id: deviceId,
        name,
        type,
        start_time: startTime,
        end_time: endTime,
        days,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    res.status(201).json({
      success: true,
      schedule: data,
    });
  } catch (error) {
    console.error('[Public API] Create schedule error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to create schedule',
    });
  }
});

// ─── Metrics ─────────────────────────────────────────────────────────────────

/**
 * GET /api/public/v1/metrics
 * Get organization metrics
 */
router.get('/metrics', async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId;
    const { from, to } = req.query;

    let query = supabaseAdmin
      .from('organization_metrics')
      .select('*')
      .eq('org_id', organizationId)
      .order('date', { ascending: false });

    if (from) {
      query = query.gte('date', from as string);
    }
    if (to) {
      query = query.lte('date', to as string);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    res.json({
      success: true,
      metrics: data || [],
    });
  } catch (error) {
    console.error('[Public API] Get metrics error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to get organization metrics',
    });
  }
});

// ─── API Key Management (Admin Only) ───────────────────────────────────────────

/**
 * POST /api/public/v1/api-keys
 * Create a new API key for an organization (requires admin auth)
 */
router.post('/api-keys', async (req: Request, res: Response): Promise<void> => {
  try {
    const { organizationId, name, permissions } = req.body;

    if (!organizationId || !name) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'organizationId and name are required',
      });
      return;
    }

    const apiKey = await createApiKey(organizationId, name, permissions);

    res.status(201).json({
      success: true,
      apiKey,
    });
  } catch (error) {
    console.error('[Public API] Create API key error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to create API key',
    });
  }
});

/**
 * POST /api/public/v1/api-keys/rotate
 * Rotate an existing API key
 */
router.post('/api-keys/rotate', async (req: Request, res: Response): Promise<void> => {
  try {
    const { oldApiKey } = req.body;

    if (!oldApiKey) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'oldApiKey is required',
      });
      return;
    }

    const newApiKey = await rotateApiKey(oldApiKey);

    res.json({
      success: true,
      apiKey: newApiKey,
    });
  } catch (error) {
    console.error('[Public API] Rotate API key error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to rotate API key',
    });
  }
});

export default router;

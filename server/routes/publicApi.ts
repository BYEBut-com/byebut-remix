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
import { buildOrgCarbonReport } from '../services/carbonOrgReport.js';
import { trackAPIUsage } from '../services/dataAnalyticsService.js';
import logger from '../services/logger.js';

const router = Router();

// Billing bridge: cada request autenticado a la API pública cuenta como
// api_calls_used en la suscripción data_analytics activa de la org
// (service_type 'api' — el SKU Carbon API / Data API). Lookup cacheado 60s
// para no pegarle a la DB en cada request; el tracking es fire-and-forget.
const apiSubCache = new Map<string, { subscriptionId: string | null; expiresAt: number }>();
const API_SUB_CACHE_TTL_MS = 60_000;

async function trackPublicApiUsage(orgId: string, endpoint: string): Promise<void> {
  try {
    const cached = apiSubCache.get(orgId);
    let subscriptionId: string | null = null;
    if (cached && cached.expiresAt > Date.now()) {
      subscriptionId = cached.subscriptionId;
    } else {
      const { data } = await supabaseAdmin
        .from('data_analytics_subscriptions')
        .select('id')
        .eq('organization_id', orgId)
        .eq('service_type', 'api')
        .eq('status', 'active')
        .maybeSingle();
      subscriptionId = data?.id ?? null;
      apiSubCache.set(orgId, { subscriptionId, expiresAt: Date.now() + API_SUB_CACHE_TTL_MS });
    }
    if (!subscriptionId) return;
    await trackAPIUsage({ subscription_id: subscriptionId, endpoint, calls_count: 1 });
  } catch (err) {
    logger.warn('[PublicApi] Failed to track API usage for billing', {
      orgId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// Extend Express Request to include custom properties
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      apiKey?: string;
      apiKeyId?: string;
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

  // Quota mensual excedido → 429 (capa de billing; el rate limit por hora
  // sigue aplicando antes vía organizationRateLimiter).
  if (validation.quotaExceeded) {
    const resetsAt = validation.usageResetsAt ? new Date(validation.usageResetsAt) : null;
    const retryAfterSec = resetsAt
      ? Math.max(1, Math.ceil((resetsAt.getTime() - Date.now()) / 1000))
      : undefined;
    if (retryAfterSec) res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: 'QUOTA_EXCEEDED',
      message: 'Monthly request limit reached for this API key',
      requests_this_month: validation.requestsThisMonth,
      monthly_request_limit: validation.monthlyRequestLimit,
      usage_resets_at: validation.usageResetsAt ?? null,
      retry_after_seconds: retryAfterSec ?? null,
    });
    return;
  }

  if (!validation.valid) {
    res.status(401).json({
      error: 'INVALID_API_KEY',
      message: 'Invalid or expired API key',
    });
    return;
  }

  // Attach organization context to request
  req.apiKey = apiKey as string;
  req.apiKeyId = validation.apiKeyId;
  req.organizationId = validation.organizationId;
  req.organization = validation.organization;

  // Metering para billing: no bloquea el request.
  if (validation.organizationId) {
    void trackPublicApiUsage(validation.organizationId, req.path);
  }

  next();
}

// ─── API Catalog (público, sin auth) ──────────────────────────────────────────

/**
 * GET /api/public/v1/
 * Catálogo honesto de la API B2B — qué endpoints existen y qué auth piden.
 * Registrado ANTES de requireApiKey para que un partner pueda descubrirla.
 */
router.get('/', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    name: 'ByeBut Public API',
    version: 'v1',
    authentication: 'X-API-Key header (org-scoped, issued via /api/v1/carbon/org/:id/api-keys)',
    rate_limiting: 'per-organization',
    endpoints: [
      { method: 'GET', path: '/branding', auth: 'api_key', description: 'Organización branding' },
      { method: 'GET', path: '/devices', auth: 'api_key', description: 'Listar dispositivos' },
      { method: 'POST', path: '/devices', auth: 'api_key', description: 'Crear dispositivo' },
      {
        method: 'GET',
        path: '/devices/:id',
        auth: 'api_key',
        description: 'Detalle de dispositivo',
      },
      {
        method: 'POST',
        path: '/devices/:id/pause',
        auth: 'api_key',
        description: 'Pausar dispositivo',
      },
      {
        method: 'POST',
        path: '/devices/:id/resume',
        auth: 'api_key',
        description: 'Reanudar dispositivo',
      },
      {
        method: 'GET',
        path: '/devices/:id/usage',
        auth: 'api_key',
        description: 'Uso del dispositivo',
      },
      { method: 'GET', path: '/schedules', auth: 'api_key', description: 'Listar schedules' },
      { method: 'POST', path: '/schedules', auth: 'api_key', description: 'Crear schedule' },
      {
        method: 'GET',
        path: '/metrics',
        auth: 'api_key',
        description: 'Métricas de la organización',
      },
      {
        method: 'GET',
        path: '/carbon/report',
        auth: 'api_key',
        description: 'Reporte Scope 1/2/3 (Carbon API)',
      },
      {
        method: 'POST',
        path: '/api-keys',
        auth: 'api_key',
        description: 'Emitir clave read-only para la misma org',
      },
      {
        method: 'POST',
        path: '/api-keys/rotate',
        auth: 'api_key',
        description: 'Rotar una clave de la misma org',
      },
    ],
  });
});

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

/**
 * GET /api/public/v1/carbon/report?period_start=&period_end=
 * Reporte de carbono Scope 1/2/3 agregado de la organización dueña de la API
 * key — el "Carbon API" B2B. Mismo builder que /api/v1/carbon/org/:id/report,
 * scoped por la org de la credencial (no por path param).
 */
router.get('/carbon/report', async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'API key has no organization' });
      return;
    }

    const now = new Date();
    const defaultEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
    );
    const defaultStart = new Date(defaultEnd.getTime() - 365 * 864e5);
    defaultStart.setUTCHours(0, 0, 0, 0);
    const start = req.query.period_start
      ? new Date(req.query.period_start as string)
      : defaultStart;
    const end = req.query.period_end ? new Date(req.query.period_end as string) : defaultEnd;
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) {
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'Invalid period_start/period_end' });
      return;
    }

    const report = await buildOrgCarbonReport(
      organizationId,
      start.toISOString(),
      end.toISOString()
    );
    res.json({ success: true, report });
  } catch (error) {
    console.error('[Public API] Carbon report error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to build carbon report' });
  }
});

// ─── API Key Management (Admin Only) ───────────────────────────────────────────

/**
 * POST /api/public/v1/api-keys
 * Create a new API key for an organization (requires admin auth)
 */
router.post('/api-keys', async (req: Request, res: Response): Promise<void> => {
  try {
    const { organizationId, name, monthly_request_limit } = req.body;

    if (!organizationId || !name) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'organizationId and name are required',
      });
      return;
    }

    // Anti-escalación: una API key solo puede emitir keys para su propia org.
    if (req.organizationId && organizationId !== req.organizationId) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'API keys can only be created for the organization that owns the credential',
      });
      return;
    }

    // Quota mensual opcional: entero positivo o null/undefined (ilimitado).
    let monthlyRequestLimit: number | null = null;
    if (monthly_request_limit !== undefined && monthly_request_limit !== null) {
      const n = Number(monthly_request_limit);
      if (!Number.isInteger(n) || n <= 0) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'monthly_request_limit must be a positive integer or null',
        });
        return;
      }
      monthlyRequestLimit = n;
    }

    // Anti-escalación de permisos: la API pública solo emite claves read-only.
    // Permisos superiores se gestionan desde el panel autenticado (owner/admin).
    const apiKey = await createApiKey(organizationId, name, ['read'], monthlyRequestLimit);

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

    // La clave a rotar debe pertenecer a la org de la credencial autenticada —
    // evita que una key de la org A rote (y capture) una key de la org B.
    const oldValidation = await validateApiKey(oldApiKey);
    if (!oldValidation.valid || oldValidation.organizationId !== req.organizationId) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Cannot rotate a key that does not belong to your organization',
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

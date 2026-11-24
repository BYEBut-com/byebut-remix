/**
 * ByeBut Backend - Smart TV REST API Routes
 *
 * Endpoints for TV pairing, telemetry streaming, LAN discovery, and remote lockdown.
 */

import express, { Request, Response } from 'express';
import { smartTvService } from '../services/smartTvService.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { assertOrgAccess } from '../services/carbonOrgReport.js';

const router = express.Router();

/**
 * POST /api/v1/smart-tv/init
 * TV boots up and requests a pairing code & QR payload
 */
router.post(
  '/init',
  asyncHandler(async (req: Request, res: Response) => {
    const { deviceName, brand, osType, ipAddress, model, commercialConfig } = req.body;
    const result = await smartTvService.generatePairingCode({
      deviceName,
      brand,
      osType,
      ipAddress,
      model,
      commercialConfig,
    });

    res.status(201).json({
      success: true,
      data: result,
    });
  })
);

/**
 * POST /api/v1/smart-tv/pair
 * Authenticated parent pairs the TV with their family account
 */
router.post(
  '/pair',
  requireAuth,
  validateBody([rules.string('pairingCode', true, 4, 20)]),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    const { pairingCode } = req.body;

    const pairedTv = await smartTvService.pairTvWithUser(user.id, pairingCode);

    res.status(200).json({
      success: true,
      message: `Smart TV "${pairedTv.deviceName}" vinculada exitosamente`,
      data: pairedTv,
    });
  })
);

/**
 * POST /api/v1/smart-tv/session
 * TV streams heartbeat / active viewing / ambient session
 */
router.post(
  '/session',
  validateBody([
    rules.string('smartTvId', true),
    rules.number('durationMinutes', true, 1),
    rules.string('mode', true),
    rules.string('appName', false, 1, 200),
    rules.string('dedupKey', false, 8, 128),
    rules.number('wattsBaseline', false, 0),
    rules.number('wattsActual', false, 0),
    rules.string('region', false, 2, 50),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const {
      smartTvId,
      durationMinutes,
      appName,
      mode,
      dedupKey,
      wattsBaseline,
      wattsActual,
      region,
    } = req.body;

    const result = await smartTvService.recordTvSession({
      smartTvId,
      durationMinutes,
      appName,
      mode,
      dedupKey,
      wattsBaseline,
      wattsActual,
      region,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  })
);

/**
 * POST /api/v1/smart-tv/:id/command
 * Parent sends instant action (lock, unlock, ambient, power_off)
 */
router.post(
  '/:id/command',
  requireAuth,
  validateBody([rules.string('command', true), rules.object('payload', false)]),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const { command, payload } = req.body;
    const user = req.user as any;

    const result = await smartTvService.dispatchTvCommand(
      id,
      command as any,
      payload || {},
      user?.id
    );

    res.status(200).json({
      success: true,
      message: `Comando "${command}" despachado al Smart TV`,
      data: result,
    });
  })
);

/**
 * GET /api/v1/smart-tv/my-tvs
 * Get all connected Smart TVs for current family
 */
router.get(
  '/my-tvs',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    const tvs = await smartTvService.getUserSmartTvs(user.id);

    res.status(200).json({
      success: true,
      data: tvs,
    });
  })
);

/**
 * POST /api/v1/smart-tv/scan-lan
 * Discover Smart TVs on the local Wi-Fi subnet
 */
router.post(
  '/scan-lan',
  requireAuth,
  asyncHandler(async (_req: Request, res: Response) => {
    const discovered = await smartTvService.scanLocalNetworkForSmartTVs(2500);

    res.status(200).json({
      success: true,
      count: discovered.length,
      data: discovered,
    });
  })
);

/**
 * GET /api/v1/smart-tv/:id/poll-commands
 * TV device checks for pending commands (fallback for non-websocket clients)
 */
router.get(
  '/:id/poll-commands',
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);

    const { data: commands } = await supabaseAdmin
      .from('smart_tv_commands')
      .select('*')
      .eq('smart_tv_id', id)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    // Mark retrieved commands as delivered (delivered_at + executed_at por compat)
    if (commands && commands.length > 0) {
      const commandIds = commands.map((c) => c.id);
      const now = new Date().toISOString();
      await supabaseAdmin
        .from('smart_tv_commands')
        .update({ status: 'delivered', executed_at: now, delivered_at: now })
        .in('id', commandIds);
    }

    res.status(200).json({
      success: true,
      commands: commands || [],
    });
  })
);

/**
 * POST /api/v1/smart-tv/commercial-roi
 * Enterprise ROI & ByeBut Revenue calculation for Casino / Hotels / DOOH
 */
router.post(
  '/commercial-roi',
  validateBody([
    rules.number('screenCount', true, 1),
    rules.number('idleHoursPerDay', true, 0.5, 24),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const {
      screenCount,
      idleHoursPerDay,
      electricityTariffKWhUSD,
      billingModel,
      pricePerScreenMonthlyUSD,
    } = req.body;

    const roi = smartTvService.calculateCommercialROI({
      screenCount,
      idleHoursPerDay,
      electricityTariffKWhUSD,
      billingModel,
      pricePerScreenMonthlyUSD,
    });

    res.status(200).json({
      success: true,
      data: roi,
    });
  })
);

/**
 * GET /api/v1/smart-tv/billing/quote?orgId=...&industry=...&billingModel=...
 * POST /api/v1/smart-tv/billing/quote  body: { orgId, industry?, billingModel?, idleHoursPerDay?, electricityTariffKWhUSD? }
 *
 * Quote de billing para el SKU tvScreenSaaS (Smart TV / DOOH comercial).
 * Requiere auth — el backend valida membresía de la org (assertOrgAccess),
 * igual que /org/:orgId/fleet. Devuelve isQuote:true + methodology:'estimated'
 * (es una cotización, no un cobro).
 */
const billingQuoteHandler = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user as any;
  const isGet = req.method === 'GET';
  const orgId = String((isGet ? req.query.orgId : req.body?.orgId) || '').trim();
  if (!orgId) {
    throw new BadRequestError('orgId es requerido');
  }

  await assertOrgAccess(orgId, user.id);

  const params = isGet ? req.query : req.body;
  const quote = await smartTvService.getBillingQuote({
    organizationId: orgId,
    industry: params.industry as any,
    billingModel: params.billingModel as any,
    idleHoursPerDay:
      params.idleHoursPerDay !== undefined ? Number(params.idleHoursPerDay) : undefined,
    electricityTariffKWhUSD:
      params.electricityTariffKWhUSD !== undefined
        ? Number(params.electricityTariffKWhUSD)
        : undefined,
  });

  res.status(200).json({
    success: true,
    data: quote,
  });
});

router.get('/billing/quote', requireAuth, billingQuoteHandler);
router.post('/billing/quote', requireAuth, billingQuoteHandler);

/**
 * GET /api/v1/smart-tv/:id/stats
 * Agregados de sesiones/CO2 de una TV (para paneles y dashboards).
 */
router.get(
  '/:id/stats',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const stats = await smartTvService.getTvStats(id);

    res.status(200).json({
      success: true,
      data: stats,
    });
  })
);

/**
 * GET /api/v1/smart-tv/org/:orgId/fleet
 * Fleet agregado por organización (vertical comercial: casino/hotel/DOOH).
 * Acceso: owner o member aceptado de la org (assertOrgAccess).
 */
router.get(
  '/org/:orgId/fleet',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = String(req.params.orgId);
    const user = req.user as any;
    await assertOrgAccess(orgId, user.id);

    const fleet = await smartTvService.getOrgFleet(orgId);

    res.status(200).json({
      success: true,
      data: fleet,
    });
  })
);

export default router;

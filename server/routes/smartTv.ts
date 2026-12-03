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
import { anchorOnChainAudited, getAnchor } from '../services/chainAnchor.js';
import { logger } from '../services/logger.js';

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

// ============================================================================
// BEDS-2026 — Certified Efficiency Badge (ámbito: flota de dispositivos)
// ============================================================================
// POST /api/v1/smart-tv/beds/badge   { orgId }  → emite/re-emite el badge de
//   eficiencia energética de la flota de la org: agrega telemetría real de
//   smart_tv_sessions, ancla el snapshot en la L1 (kind='beds') y devuelve el
//   ref público de verificación (/verify/beds/<ref>).
// GET  /api/v1/smart-tv/beds/badge/:ref → lectura pública del anclaje (mismo
//   dato que /api/v1/blockchain-l1/anchor/beds/:ref — atajo para el emisor).
//
// Contrato de honestidad:
//  - Sin sesiones BEDS en la org → 422 NO_BEDS_TELEMETRY (nada de badges
//    fabricados sobre datos inexistentes).
//  - Si toda la telemetría es 'estimated_spec' el badge sale con
//    status='estimated'; 'measured' solo si TODAS las sesiones reportaron
//    watts reales del agente.
//  - accredited=false siempre: es auto-atestación del piloto BEDS-2026, no
//    certificación formal.
// ============================================================================

const BEDS_SITE_URL = process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com';

interface BedsSessionRow {
  smart_tv_id: string | null;
  co2_grams_avoided: number | null;
  emission_factor_kg_per_kwh: number | null;
  methodology: string | null;
  created_at: string | null;
}

/**
 * POST /api/v1/smart-tv/beds/badge
 * Emite el badge BEDS-2026 para la flota Smart TV/DOOH de una organización.
 * Requiere auth + membresía de la org (assertOrgAccess). Idempotente en
 * ref_id (`beds-<orgId>`): cada emisión agrega una attestation nueva con el
 * snapshot del momento; /verify/beds/<ref> muestra siempre la más reciente.
 */
router.post(
  '/beds/badge',
  requireAuth,
  validateBody([rules.string('orgId', true)]),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    const orgId = String(req.body.orgId || '').trim();

    const org = await assertOrgAccess(orgId, user.id);
    if (!org) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'No tenés acceso a esta organización',
      });
      return;
    }

    const { data: rows, error: sessionsError } = await supabaseAdmin
      .from('smart_tv_sessions')
      .select(
        'smart_tv_id, co2_grams_avoided, emission_factor_kg_per_kwh, methodology, created_at'
      )
      .eq('organization_id', orgId)
      .order('created_at', { ascending: true })
      .limit(50000);

    if (sessionsError) {
      logger.error('[BEDS Badge] Error fetching sessions', sessionsError);
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load fleet telemetry' });
      return;
    }

    const sessions = (rows || []) as BedsSessionRow[];
    if (sessions.length === 0) {
      res.status(422).json({
        error: 'NO_BEDS_TELEMETRY',
        message:
          'La organización no tiene telemetría BEDS registrada todavía. ' +
          'El badge se emite solo sobre sesiones reales reportadas por el agente.',
      });
      return;
    }

    let co2gTotal = 0;
    let kwhTotal = 0;
    let measuredSessions = 0;
    let estimatedSessions = 0;
    const deviceIds = new Set<string>();
    let firstAt: string | null = null;
    let lastAt: string | null = null;

    for (const s of sessions) {
      const co2g = Number(s.co2_grams_avoided || 0);
      co2gTotal += co2g;
      const factor = Number(s.emission_factor_kg_per_kwh || 0);
      if (co2g > 0 && factor > 0) {
        // kWh evitado = CO2(g)/1000 / factor(kg CO2e/kWh) — derivado del
        // emission factor persistido por sesión, nunca hardcodeado.
        kwhTotal += co2g / 1000 / factor;
      }
      if (s.methodology === 'measured_agent_reported') measuredSessions++;
      else estimatedSessions++;
      if (s.smart_tv_id) deviceIds.add(s.smart_tv_id);
      if (s.created_at) {
        if (!firstAt || s.created_at < firstAt) firstAt = s.created_at;
        if (!lastAt || s.created_at > lastAt) lastAt = s.created_at;
      }
    }

    const totalSessions = sessions.length;
    const badgeStatus =
      measuredSessions === totalSessions
        ? 'measured'
        : measuredSessions > 0
          ? 'mixed'
          : 'estimated';

    const refId = `beds-${orgId}`;
    const verifyPath = `/verify/beds/${refId}`;
    const attestedAt = new Date().toISOString();

    const snapshot = {
      standard: 'BEDS-2026',
      program_status: 'beta',
      scope: 'device_fleet',
      organization_id: orgId,
      ref_id: refId,
      attested_at: attestedAt,
      period: {
        type: 'all_time',
        sessions_from: firstAt,
        sessions_to: lastAt,
      },
      devices_reporting: deviceIds.size,
      sessions: totalSessions,
      kwh_avoided: Number(kwhTotal.toFixed(3)),
      co2_g_avoided: Number(co2gTotal.toFixed(2)),
      methodology: {
        status: badgeStatus,
        measured_sessions: measuredSessions,
        estimated_sessions: estimatedSessions,
        note:
          badgeStatus === 'estimated'
            ? 'Estimado por especificación de panel — el agente no reportó watts medidos.'
            : 'Parcialmente medido: solo las sesiones measured_agent_reported usaron watts reales del agente.',
      },
      verification_type: 'fleet_self_attestation',
      accredited: false,
      note: 'Auto-atestación criptográfica del piloto BEDS-2026 — no equivale a certificación formal ni a auditoría acreditada.',
    };

    const anchor = await anchorOnChainAudited(
      {
        kind: 'beds',
        ref_id: refId,
        userId: user.id,
        payload: snapshot as unknown as Record<string, unknown>,
      },
      req
    );

    const anchored = !!anchor?.attestation?.hash;
    logger.info('[BEDS Badge] Badge emitido', {
      organization_id: orgId,
      ref_id: refId,
      badge_status: badgeStatus,
      sessions: totalSessions,
      anchored,
    });

    res.status(201).json({
      success: true,
      data: {
        kind: 'beds',
        ref_id: refId,
        verify_url: verifyPath,
        verify_absolute_url: `${BEDS_SITE_URL}${verifyPath}`,
        badge_status: badgeStatus,
        methodology: snapshot.methodology,
        stats: {
          devices_reporting: deviceIds.size,
          sessions: totalSessions,
          kwh_avoided: snapshot.kwh_avoided,
          co2_g_avoided: snapshot.co2_g_avoided,
          period: snapshot.period,
        },
        attestation: {
          anchored,
          anchor_id: anchor?.attestation?.anchor_id ?? null,
          hash: anchor?.attestation?.hash ?? null,
          attested_at: attestedAt,
        },
        accreditation: {
          accredited: false,
          verification_type: 'fleet_self_attestation',
          program_status: 'beta',
        },
      },
    });
  })
);

/**
 * GET /api/v1/smart-tv/beds/badge/:ref
 * Lectura pública del anclaje BEDS (kind='beds'). Sin auth: el hash anclado
 * ES la prueba pública — mismo criterio que /api/v1/blockchain-l1/anchor/*.
 */
router.get(
  '/beds/badge/:ref',
  asyncHandler(async (req: Request, res: Response) => {
    const ref = String(req.params.ref || '').trim();
    if (!ref || ref.length > 256) {
      res.status(400).json({ error: 'BAD_REQUEST', message: 'ref inválido' });
      return;
    }

    const anchor = await getAnchor('beds', ref);
    if (!anchor) {
      res.status(502).json({
        error: 'upstream_unavailable',
        message: 'No se pudo consultar el anclaje L1',
      });
      return;
    }
    if (anchor.count === 0) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'No hay atestaciones BEDS para esta referencia',
      });
      return;
    }

    res.status(200).json({ success: true, data: anchor });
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

/**
 * ByeBut Backend - ESG Certificate Routes
 *
 * ESG certificate generation and verification with Merkle proofs.
 * Uses CO2 calculations with IPCC 2023 real-world data.
 *
 * Endpoints:
 *   POST /api/v1/esg/certificate-claim  - Generate ESG certificate from user CO2 savings
 *   GET  /api/v1/esg/certificates       - List user's ESG certificates
 *   GET  /api/v1/esg/certificates/:id   - Get certificate with Merkle proof
 */

import express, { Request, Response } from 'express';
import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import {
  extractJWT,
  authenticateUser,
  extractJWTDevBypass,
  authenticateUserDevBypass,
} from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import crypto from 'crypto';
import axios from 'axios';
import { RUST_SIDECAR_URL, SIDECAR_API_PATHS, SIDECAR_TIMEOUTS } from '../config/sidecar.js';
import { anchorOnChainAudited } from '../services/chainAnchor.js';

const router = Router();

// Supported regions for ESG calculations
const REGIONS = [
  'ES',
  'PT',
  'FR',
  'DE',
  'UK',
  'US',
  'CA',
  'AU',
  'BR',
  'EU',
  'LATAM',
  'APAC',
  'global',
] as const;
export type Region = (typeof REGIONS)[number];

function utcMonthStart(year: number, monthIndex: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, monthIndex, 1);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

/**
 * Merkle hash calculation for ESG certificate authenticity
 */
export function calculateMerkleHash(data: {
  user_id: string;
  period: string;
  region: Region;
  co2_claimed_g: number;
  timestamp: string;
  data_source: string;
}): string {
  const canonical = JSON.stringify(
    {
      user_id: data.user_id,
      period: data.period,
      region: data.region,
      co2_claimed_g: Math.round(data.co2_claimed_g),
      timestamp: data.timestamp,
      data_source: data.data_source,
      protocol: 'IPCC_2023_AR6',
      version: '1.0',
    },
    Object.keys(data).sort()
  );

  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Mapea una fila real de `esg_certificates` (schema vivo: merkle_root,
 * co2_offset_kg, issued_at, metadata jsonb) al shape que consume el
 * frontend de certificados ESG (co2_claimed_g, period, region,
 * merkle_proof string, issued_date...). Los claims guardan su payload en
 * `metadata`; los certs auto-emitidos por carbon-log no lo tienen y se
 * exponen como period "lifetime".
 */
function mapCertificateRow(c: Record<string, any>) {
  const meta =
    c.metadata && typeof c.metadata === 'object' && !Array.isArray(c.metadata)
      ? (c.metadata as Record<string, any>)
      : {};
  const co2ClaimedG =
    typeof meta.co2_claimed_g === 'number'
      ? meta.co2_claimed_g
      : c.co2_offset_kg != null
        ? Number(c.co2_offset_kg) * 1000
        : 0;
  const proofRaw = c.merkle_root ?? c.merkle_proof;
  return {
    id: c.id,
    user_id: c.user_id ?? null,
    org_id: c.org_id ?? null,
    certificate_type: c.certificate_type ?? null,
    is_revoked: c.is_revoked ?? false,
    co2_claimed_g: co2ClaimedG,
    co2_claimed_kg: co2ClaimedG / 1000,
    region: meta.region ?? null,
    period: meta.period ?? 'lifetime',
    merkle_proof:
      typeof proofRaw === 'string' ? proofRaw : proofRaw ? JSON.stringify(proofRaw) : '',
    issued_date: c.issued_at ?? c.created_at ?? null,
    valid_until: c.valid_until ?? null,
    data_sources: meta.data_sources ?? null,
    records_sampled: meta.records_sampled ?? 0,
  };
}

/**
 * POST /api/v1/esg/certificate-claim
 *
 * Generate ESG certificate from accumulated CO2 savings in a period.
 *
 * Body:
 *   user_id   string (optional) - defaults to authenticated user
 *   period    string (required) - "2024-Q3", "2024-09", "2024" format
 *   region    string (required) - region code (ES, US, EU, global, etc.)
 *
 * Response:
 *   certificate_id      string - unique cert ID (UUID-based)
 *   co2_claimed_g       number - total CO2 savings in grams
 *   co2_claimed_kg      number - total CO2 savings in kilograms
 *   merkle_proof        string - SHA256 Merkle proof for verification
 *   period              string - claimed period
 *   region              string - region code
 *   issued_date         string - ISO timestamp
 *   valid_until         string - ISO timestamp (1 year)
 *   data_sources        object - source attribution (IPCC, ENTSOE, EIA, etc.)
 */
router.post(
  '/certificate-claim',
  extractJWT(),
  authenticateUser(),
  validateBody([
    rules.string('user_id', false, 1, 128),
    rules.string('period', true, 4, 20), // "2024", "2024-Q3" or "2024-09"
    rules.enum('region', [...REGIONS], true),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).user as { id?: string };
    const { user_id: bodyUserId, period, region } = req.body;

    if (!authUser?.id) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authenticated user is required',
      });
    }

    if (bodyUserId && bodyUserId !== authUser.id) {
      await auditLog(supabaseAdmin, {
        userId: authUser.id,
        eventType: 'unauthorized_access',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: 'AUTHENTICATED_USER_MISMATCH',
        additionalMetadata: { route: 'esg.certificate-claim', requested_user_id: bodyUserId },
      });

      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'user_id must match the authenticated user',
      });
    }

    const user_id = authUser.id;

    // Parse period to determine date range — validación de input barata,
    // va antes del gate de suscripción para rechazar períodos inválidos
    // sin tocar la DB.
    const periodMatch = period.match(/^(\d{4})(?:-(Q[1-4]|0[1-9]|1[0-2]))?$/);
    if (!periodMatch) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'period format must be "YYYY-Qn" (e.g., "2024-Q3") or "YYYY-MM"',
      });
    }

    const [, year, quarterOrMonth] = periodMatch;
    let startDate: Date;
    let endDate: Date;

    if (quarterOrMonth?.startsWith('Q')) {
      // Quarter format
      const quarter = Number(quarterOrMonth[1]);
      const yearNumber = Number(year);
      startDate = utcMonthStart(yearNumber, (quarter - 1) * 3);
      endDate = utcMonthStart(yearNumber, quarter * 3);
    } else if (quarterOrMonth) {
      // Month format
      const yearNumber = Number(year);
      const monthIndex = Number(quarterOrMonth) - 1;
      startDate = utcMonthStart(yearNumber, monthIndex);
      endDate = utcMonthStart(yearNumber, monthIndex + 1);
    } else {
      // Year format
      const yearNumber = Number(year);
      startDate = utcMonthStart(yearNumber, 0);
      endDate = utcMonthStart(yearNumber + 1, 0);
    }

    // Gate de suscripción: los certificados ESG con claim de período son una
    // feature premium — requieren plan pago activo o trial vigente.
    // (El auto-issue por hitos de 1kg en carbon-log queda como reward gratis.)
    const { data: sub } = await supabaseAdmin
      .from('subscriptions')
      .select('plan_type, status, trial_ends_at, current_period_ends_at')
      .eq('user_id', user_id)
      .maybeSingle();

    const nowDate = new Date();
    const trialActive = sub?.trial_ends_at ? new Date(sub.trial_ends_at) > nowDate : false;
    const periodActive = sub?.current_period_ends_at
      ? new Date(sub.current_period_ends_at) > nowDate
      : false;
    const paidActive =
      !!sub &&
      sub.status === 'active' &&
      sub.plan_type !== 'free' &&
      (periodActive || trialActive || !sub.current_period_ends_at);

    if (!paidActive) {
      return res.status(402).json({
        error: 'PAYMENT_REQUIRED',
        message:
          'Los certificados ESG requieren una suscripción activa. Actualizá tu plan para emitir claims de período.',
        upgrade_url: '/dashboard/billing',
      });
    }

    // Query CO2 savings for this user in this period
    let totalCo2G = 0;
    let sampledRecords = 0;

    try {
      const { data: records, error } = await supabaseAdmin
        .from('carbon_logs')
        .select('co2_grams, created_at')
        .eq('user_id', user_id)
        .gte('created_at', startDate.toISOString())
        .lt('created_at', endDate.toISOString());

      if (error) {
        logger.error(`ESG certificate query failed: ${error.message}`);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to query CO2 savings',
        });
      }

      // Sum up all CO2 savings (convert to grams)
      if (records) {
        for (const record of records) {
          // Live carbon_logs stores grams in co2_grams
          totalCo2G += record.co2_grams || 0;
          sampledRecords++;
        }
      }
    } catch (dbError) {
      logger.error(`ESG certificate DB error: ${String(dbError)}`);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Database query failed',
      });
    }

    // If no records found, still allow certificate (with 0 CO2 claimed)
    if (sampledRecords === 0) {
      logger.warn(`No CO2 records found for user=${user_id} period=${period}`);
    }

    // Calculate Merkle proof
    const now = new Date();
    const validUntil = new Date(now);
    validUntil.setFullYear(validUntil.getFullYear() + 1);

    const merkleData = {
      user_id,
      period,
      region: region as Region,
      co2_claimed_g: totalCo2G,
      timestamp: now.toISOString(),
      data_source: 'IPCC_2023_AR6_ByeBut',
    };

    const merkle_proof = calculateMerkleHash(merkleData);

    const dataSources = {
      calculation: 'IPCC_2023_AR6',
      grid_data: region === 'ES' ? 'ENTSOE' : region === 'US' ? 'EIA' : 'global_default',
      device_standards: 'IEC_62301',
      attribution:
        'Carbon intensity based on IPCC 2023 AR6 Synthesis Report; regional grid data per ENTSOE (EU) and EIA (US)',
    };

    // Persist certificate anchor in DB — live esg_certificates schema:
    // id (uuid default), user_id, org_id, certificate_type, merkle_root,
    // co2_offset_kg, merkle_proof (jsonb), issued_at, valid_until, metadata (jsonb).
    // El payload del claim (period, region, co2, records) va en metadata para
    // que GET /certificates pueda reconstruir la respuesta sin columnas extra.
    let persistedCertificateId: string | null = null;
    try {
      const { data: orgRow } = await supabaseAdmin
        .from('organizations')
        .select('id')
        .eq('owner_user_id', user_id)
        .maybeSingle();

      const { data: certRow, error: insertError } = await supabaseAdmin
        .from('esg_certificates')
        .insert({
          user_id,
          org_id: orgRow?.id ?? null,
          certificate_type: 'co2_savings_claim',
          co2_offset_kg: totalCo2G / 1000,
          merkle_root: merkle_proof,
          issued_at: now.toISOString(),
          valid_until: validUntil.toISOString(),
          metadata: {
            period,
            region,
            co2_claimed_g: totalCo2G,
            records_sampled: sampledRecords,
            data_sources: dataSources,
          },
        })
        .select('id')
        .single();

      if (insertError) {
        logger.warn(`ESG certificate DB insert warning: ${insertError.message}`);
      } else {
        persistedCertificateId = certRow?.id ?? null;
      }
    } catch (insertError) {
      // Non-fatal: still return certificate even if DB insert fails
      logger.warn(`ESG certificate DB insert warning: ${String(insertError)}`);
    }

    const certificate_id = persistedCertificateId ?? `ESG-${crypto.randomUUID()}`;

    // Anchor the certificate claim on ByeBut Chain L1 (verifiable ledger).
    // anchorOnChainAudited never throws — null if the sidecar is down.
    const anchor = await anchorOnChainAudited(
      {
        kind: 'esg_certificate',
        ref_id: certificate_id,
        userId: user_id,
        payload: {
          merkle_root: merkle_proof,
          user_id,
          period,
          region,
          co2_claimed_g: totalCo2G,
          issued_date: now.toISOString(),
          valid_until: validUntil.toISOString(),
          data_source: 'IPCC_2023_AR6_ByeBut',
        },
      },
      req
    );

    return res.status(201).json({
      certificate_id,
      co2_claimed_g: totalCo2G,
      co2_claimed_kg: Math.round((totalCo2G / 1000) * 100) / 100,
      merkle_proof,
      period,
      region,
      issued_date: now.toISOString(),
      valid_until: validUntil.toISOString(),
      data_sources: dataSources,
      records_sampled: sampledRecords,
      chain_anchor: anchor
        ? {
            anchor_id: anchor.attestation.anchor_id,
            hash: anchor.attestation.hash,
            kind: anchor.attestation.kind,
            verify_url: `/api/v1/blockchain-l1/anchor/esg_certificate/${certificate_id}`,
          }
        : null,
      recommendation:
        totalCo2G > 0
          ? `ESG certificate claimed: ${(totalCo2G / 1000).toFixed(2)}kg CO2. Use Merkle proof for audit verification.`
          : 'No CO2 savings recorded in this period. Certificate issued as zero-claim.',
    });
  })
);

/**
 * GET /api/v1/esg/certificates
 * List all ESG certificates for authenticated user
 */
router.get(
  '/certificates',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).user as { id?: string };
    const user_id = authUser?.id;

    if (!user_id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const { data: certificates, error } = await supabaseAdmin
        .from('esg_certificates')
        .select('*')
        .eq('user_id', user_id)
        .order('issued_at', { ascending: false });

      if (error) {
        logger.error(`ESG certificates query failed: ${error.message}`);
        return res.status(500).json({ error: 'Failed to fetch certificates' });
      }

      const mapped = (certificates || []).map(mapCertificateRow);

      return res.json({
        certificates: mapped,
        total: mapped.length,
      });
    } catch (dbError) {
      logger.error(`ESG certificates DB error: ${String(dbError)}`);
      return res.status(500).json({ error: 'Database query failed' });
    }
  })
);

/**
 * GET /api/v1/esg/certificates/:id
 * Get specific ESG certificate with full Merkle proof
 */
router.get(
  '/certificates/:id',
  extractJWT(),
  authenticateUser(),
  asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).user as { id?: string };
    const user_id = authUser?.id;
    const { id } = req.params;

    if (!user_id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const { data: certificate, error } = await supabaseAdmin
        .from('esg_certificates')
        .select('*')
        .eq('id', id)
        .eq('user_id', user_id) // Ensure user owns this cert
        .single();

      if (error || !certificate) {
        return res.status(404).json({ error: 'Certificate not found' });
      }

      const mapped = mapCertificateRow(certificate);

      return res.json({
        certificate: mapped,
        verification: {
          merkle_proof_valid: mapped.merkle_proof ? true : false,
          proof_hash: mapped.merkle_proof,
          can_audit: true,
          audit_url: `/api/v1/esg/certificates/${id}/audit`,
        },
      });
    } catch (dbError) {
      logger.error(`ESG certificate fetch error: ${String(dbError)}`);
      return res.status(500).json({ error: 'Database query failed' });
    }
  })
);

/**
 * GET /api/v1/esg/certificates/:id/audit
 * Verificación pública de un certificado ESG — sin JWT: la URL de auditoría
 * se comparte con terceros. Devuelve el certificado mapeado + estado de
 * verificación (revocado, vigencia, merkle root).
 */
router.get(
  '/certificates/:id/audit',
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!/^[0-9a-f-]{36}$/i.test(String(id))) {
      return res.status(400).json({ error: 'Invalid certificate id' });
    }

    try {
      const { data: certificate, error } = await supabaseAdmin
        .from('esg_certificates')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error || !certificate) {
        return res.status(404).json({ error: 'Certificate not found' });
      }

      const mapped = mapCertificateRow(certificate);
      const now = new Date();
      const validUntil = mapped.valid_until ? new Date(mapped.valid_until) : null;
      const isExpired = validUntil ? validUntil.getTime() < now.getTime() : false;

      return res.json({
        certificate: mapped,
        verification: {
          certificate_id: id,
          status: mapped.is_revoked ? 'revoked' : isExpired ? 'expired' : 'valid',
          is_revoked: mapped.is_revoked ?? false,
          merkle_root: certificate.merkle_root ?? null,
          merkle_proof_present: Boolean(mapped.merkle_proof),
          issued_date: mapped.issued_date,
          valid_until: mapped.valid_until,
          co2_claimed_kg: mapped.co2_claimed_kg,
          data_source: 'IPCC_2023_AR6_ByeBut',
          audited_at: now.toISOString(),
        },
      });
    } catch (dbError) {
      logger.error(`ESG certificate audit error: ${String(dbError)}`);
      return res.status(500).json({ error: 'Audit query failed' });
    }
  })
);

/**
 * GET /api/v1/esg/report/demo
 *
 * Get ESG reporting demo data from Rust Sidecar.
 * Aggregates GRI 305, SASB, TCFD into single response.
 * Caches for 1 hour.
 *
 * Response: ESG score, CO2 metrics, Merkle verification
 */
router.get(
  '/report/demo',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const cacheKey = 'esg:demo:report';

      // Attempt cache hit (if Redis available)
      try {
        const cached = await (global as any).redis?.get(cacheKey);
        if (cached) {
          logger.info('ESG demo report from cache');
          return res.json(markEsgDemoData(JSON.parse(cached)));
        }
      } catch (cacheError) {
        // Silently ignore cache miss; continue to Rust bridge
      }

      // Call Rust Sidecar @ GET /api/v1/esg/demo
      let response: { statusCode: number; body: unknown } | null = null;
      try {
        const axiosResponse = await axios.get(`${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.ESG}/demo`, {
          timeout: SIDECAR_TIMEOUTS.STATUS,
        });
        response = { statusCode: axiosResponse.status, body: axiosResponse.data };
      } catch {
        response = null;
      }

      if (!response || response.statusCode !== 200) {
        logger.warn(`ESG Rust bridge returned ${response?.statusCode} — using local fallback`);
        return res.json(buildEsgDemoFallback());
      }

      const esgData = markEsgDemoData(response.body);

      // Cache for 1 hour
      try {
        await (global as any).redis?.setex(cacheKey, 3600, JSON.stringify(esgData));
      } catch (cacheError) {
        // Silently ignore cache failures
      }

      return res.json({
        ...(esgData as Record<string, unknown>),
        served_from: 'rust_sidecar',
        cached: false,
      });
    } catch (error) {
      logger.warn(`ESG report demo sidecar error: ${String(error)} — using local fallback`);
      return res.json(buildEsgDemoFallback());
    }
  })
);

/**
 * POST /api/v1/esg/report/consolidated
 *
 * Generate consolidated ESG report for organization.
 * Requires auth, generates custom report based on submitted events.
 *
 * Body:
 *   organization_id  string (required)
 *   period          string (optional) - "current_quarter" | "current_year"
 *   standard        string (optional) - "gri305", "sasb", "tcfd", "consolidated"
 *   events_count    number (optional) - number of demo events (1-10000)
 *
 * Response: Full ESG report with GRI 305, SASB, TCFD scores and Merkle root
 */
router.post(
  '/report/consolidated',
  extractJWT(),
  authenticateUser(),
  validateBody([
    rules.string('organization_id', true, 1, 255),
    rules.string('period', false, 7, 20),
    rules.string('standard', false, 4, 15),
    rules.number('events_count', false, 1, 10000),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).user as { id?: string };

    if (!authUser?.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const {
      organization_id,
      period = 'current_quarter',
      standard = 'consolidated',
      events_count = 500,
    } = req.body;

    try {
      let consolidatedResponse: { statusCode: number; body: unknown } | null = null;
      try {
        const axiosResponse = await axios.post(
          `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.ESG}/report`,
          {
            organization_id,
            period,
            standard,
            events_count,
          },
          { timeout: 10000 }
        );
        consolidatedResponse = { statusCode: axiosResponse.status, body: axiosResponse.data };
      } catch {
        consolidatedResponse = null;
      }

      const response = consolidatedResponse;

      if (!response || response.statusCode !== 200) {
        logger.warn(`ESG Rust bridge error: ${response?.statusCode}`);
        return res.status(503).json({
          error: 'ESG reporting service error',
        });
      }

      // Publish on-chain solo si el reporte es auditable (telemetría real).
      // Los reportes demo/simulados (is_auditable=false) NO se anclan —
      // anclar datos sintéticos en un ledger verificable sería deshonesto.
      const reportBody = (response.body as Record<string, unknown>)?.report as
        Record<string, unknown> | undefined;
      if (reportBody && reportBody.is_auditable === true) {
        try {
          await axios.post(
            `${RUST_SIDECAR_URL}/api/v1/esg-onchain/report`,
            { Consolidated: reportBody },
            {
              headers: process.env.SIDECAR_API_KEY
                ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
                : {},
              timeout: 10000,
            }
          );
        } catch (publishError) {
          logger.warn(`ESG on-chain publish failed (non-fatal): ${String(publishError)}`);
        }
      }

      return res.json({
        ...(response.body as Record<string, unknown>),
        authenticated_user: authUser.id,
        requested_at: new Date().toISOString(),
      });
    } catch (error) {
      logger.error(`ESG consolidated report error: ${String(error)}`);
      return res.status(500).json({
        error: 'Failed to generate consolidated report',
      });
    }
  })
);

/**
 * Fallback demo data when Rust sidecar is unavailable.
 * Matches the shape of get_esg_demo() in rust-sidecar/src/api/esg_drp.rs.
 * Values are representative but clearly marked as demo/fallback.
 */
function buildEsgDemoFallback() {
  const merkleRoot = crypto
    .createHash('sha256')
    .update(`byebut-demo-fallback-${Date.now()}`)
    .digest('hex');

  return {
    message: 'ByeBut ESG Demo Report — Datos sintéticos (fallback Express)',
    is_simulated: true,
    data_mode: 'simulated',
    esg_score: 87.4,
    esg_rating: 'AA',
    total_co2_saved_tonnes: 142.6,
    total_kwh_avoided: 284320,
    equivalent_trees: 2134,
    merkle_root: merkleRoot,
    events_verified: 27000,
    key_achievements: [
      'Ejemplo simulado de reducción de CO₂ equivalente',
      'Ejemplo simulado de energía evitada y equivalencias',
      'Rating ESG ilustrativo, no calculado sobre datos operativos',
      'Ejemplo de formato GRI 305, SASB TC-SI y TCFD; no es una certificación',
      'Eventos sintéticos; el Merkle root no acredita telemetría real',
    ],
    is_auditable: false,
    report_hash: crypto.createHash('sha256').update(`byebut-report-${Date.now()}`).digest('hex'),
    generated_at: new Date().toISOString(),
    served_from: 'express_fallback',
    cached: false,
  };
}

function markEsgDemoData(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return buildEsgDemoFallback();
  }

  return {
    ...(value as Record<string, unknown>),
    is_simulated: true,
    data_mode: 'simulated',
    is_auditable: false,
  };
}

/**
 * GET /api/esg/score/:id
 * Get ESG score for an organization
 */
router.get(
  '/score/:id',
  extractJWTDevBypass(),
  authenticateUserDevBypass(),
  asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).user as { id?: string };
    const { id: organizationId } = req.params;

    if (!authUser?.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      // Bypass ownership check in development mode
      if (process.env.NODE_ENV === 'development') {
        logger.debug('Development mode: organization ownership check bypassed');
      } else {
        // Verify user has access to this organization
        const { data: org, error: orgError } = await supabaseAdmin
          .from('organizations')
          .select('*')
          .eq('id', organizationId)
          .eq('owner_user_id', authUser.id)
          .single();

        if (orgError || !org) {
          return res
            .status(403)
            .json({ error: 'FORBIDDEN', message: 'Access denied to organization' });
        }
      }

      // Get carbon credentials (real data in all environments — no dev mock)
      const { data: creds, error: credError } = await supabaseAdmin
        .from('carbon_credentials')
        .select('*')
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (credError) {
        logger.warn(`ESG score credentials error: ${credError.message}`);
      }
      const credentials = creds;

      // Real CO2 avoided: prefer credentials, else aggregate carbon_logs telemetry
      // for the organization's owner (live schema: user_id + co2_grams).
      let co2AvoidedKg = Number(credentials?.co2_avoided_kg ?? 0);
      if (co2AvoidedKg <= 0) {
        const { data: orgRow } = await supabaseAdmin
          .from('organizations')
          .select('owner_user_id')
          .eq('id', organizationId)
          .maybeSingle();
        if (orgRow?.owner_user_id) {
          const { data: logs } = await supabaseAdmin
            .from('carbon_logs')
            .select('co2_grams')
            .eq('user_id', orgRow.owner_user_id);
          co2AvoidedKg = (logs ?? []).reduce((sum, r) => sum + Number(r.co2_grams ?? 0), 0) / 1000;
        }
      }

      // Scores ESG realmente evaluados: vienen de esg_reports (reportes
      // generados), NO de constantes por tier de certificación.
      const { data: esgReports, error: esgReportsError } = await supabaseAdmin
        .from('esg_reports')
        .select('e_score, s_score, g_score, overall_score, co2_avoided_tons, period_end')
        .eq('org_id', organizationId)
        .order('period_end', { ascending: false })
        .limit(1);

      if (esgReportsError) {
        logger.warn(`ESG score reports query error: ${esgReportsError.message}`);
      }
      const latestReport = esgReports?.[0] ?? null;

      const certificationLevel = credentials?.certification_level || 'basic';

      // Componentes: solo se devuelven los que tienen score real medido.
      // Los no evaluados van como null y se listan en unassessed_components.
      const assessedComponents: Record<string, number> = {};
      const unassessedComponents: string[] = [];
      const assignComponent = (name: string, value: unknown) => {
        if (typeof value === 'number' && Number.isFinite(value)) {
          assessedComponents[name] = Math.min(100, Math.max(0, value));
        } else {
          unassessedComponents.push(name);
        }
      };
      assignComponent('environmental', latestReport?.e_score);
      assignComponent('social', latestReport?.s_score);
      assignComponent('governance', latestReport?.g_score);

      // Score global: overall_score del reporte si existe; si no, promedio de
      // los componentes realmente evaluados (marcado como parcial).
      const assessedValues = Object.values(assessedComponents);
      const score =
        typeof latestReport?.overall_score === 'number' &&
        Number.isFinite(latestReport.overall_score)
          ? Math.min(100, Math.max(0, latestReport.overall_score))
          : assessedValues.length > 0
            ? Math.round(
                (assessedValues.reduce((sum, v) => sum + v, 0) / assessedValues.length) * 10
              ) / 10
            : null;

      return res.json({
        score,
        environmental: assessedComponents.environmental ?? null,
        social: assessedComponents.social ?? null,
        governance: assessedComponents.governance ?? null,
        assessed_components: Object.keys(assessedComponents),
        unassessed_components: unassessedComponents,
        has_data: assessedValues.length > 0 || score !== null,
        data_source: latestReport ? 'esg_reports' : null,
        last_report_period_end: latestReport?.period_end ?? null,
        co2_avoided_kg: co2AvoidedKg > 0 ? co2AvoidedKg : null,
        certification_level: certificationLevel,
        esg_compliance: score !== null ? score >= 70 : null,
      });
    } catch (error) {
      logger.error(`ESG score error: ${String(error)}`);
      return res.status(500).json({ error: 'Failed to get ESG score' });
    }
  })
);

export default router;

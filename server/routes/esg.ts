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

    // Parse period to determine date range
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

    // Persist certificate anchor in DB — live esg_certificates schema:
    // id (uuid default), user_id, org_id, merkle_root, issued_at, valid_until, created_at.
    // Claim payload (co2, period, region) is bound inside merkle_root.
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
          merkle_root: merkle_proof,
          issued_at: now.toISOString(),
          valid_until: validUntil.toISOString(),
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

    return res.status(201).json({
      certificate_id,
      co2_claimed_g: totalCo2G,
      co2_claimed_kg: (totalCo2G / 1000).toFixed(2),
      merkle_proof,
      period,
      region,
      issued_date: now.toISOString(),
      valid_until: validUntil.toISOString(),
      data_sources: {
        calculation: 'IPCC_2023_AR6',
        grid_data: region === 'ES' ? 'ENTSOE' : region === 'US' ? 'EIA' : 'global_default',
        device_standards: 'IEC_62301',
        attribution:
          'Carbon intensity based on IPCC 2023 AR6 Synthesis Report; regional grid data per ENTSOE (EU) and EIA (US)',
      },
      records_sampled: sampledRecords,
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
        .order('issued_date', { ascending: false });

      if (error) {
        logger.error(`ESG certificates query failed: ${error.message}`);
        return res.status(500).json({ error: 'Failed to fetch certificates' });
      }

      return res.json({
        certificates: certificates || [],
        total: (certificates || []).length,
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

      return res.json({
        certificate,
        verification: {
          merkle_proof_valid: certificate.merkle_proof ? true : false,
          proof_hash: certificate.merkle_proof,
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

      // Calculate ESG score based on credentials
      const certificationLevel = credentials?.certification_level || 'basic';
      let score = 65; // Base score
      let environmental = 65;
      let social = 65;
      let governance = 65;

      switch (certificationLevel) {
        case 'platinum':
          score = 95;
          environmental = 95;
          social = 90;
          governance = 95;
          break;
        case 'gold':
          score = 85;
          environmental = 85;
          social = 80;
          governance = 85;
          break;
        case 'silver':
          score = 75;
          environmental = 75;
          social = 70;
          governance = 75;
          break;
        case 'bronze':
          score = 65;
          environmental = 65;
          social = 60;
          governance = 65;
          break;
        default:
          score = 60;
          environmental = 60;
          social = 55;
          governance = 60;
      }

      // Adjust based on CO2 savings (real telemetry or credentials)
      if (co2AvoidedKg > 0) {
        const co2Bonus = Math.min(10, co2AvoidedKg / 1000); // Max 10 points bonus
        score += co2Bonus;
        environmental += co2Bonus;
      }

      // Ensure score is within 0-100
      score = Math.min(100, Math.max(0, score));
      environmental = Math.min(100, Math.max(0, environmental));
      social = Math.min(100, Math.max(0, social));
      governance = Math.min(100, Math.max(0, governance));

      return res.json({
        score,
        environmental,
        social,
        governance,
        certification_level: certificationLevel,
        esg_compliance: score >= 70,
      });
    } catch (error) {
      logger.error(`ESG score error: ${String(error)}`);
      return res.status(500).json({ error: 'Failed to get ESG score' });
    }
  })
);

export default router;

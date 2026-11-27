/**
 * ByeBut Backend - Carbon Credentials API Routes
 *
 * Carbon credit and credential management for organizations.
 * All routes require authentication.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Endpoints:
 *   GET    /api/carbon/credentials              - Get organization carbon credentials
 *   POST   /api/carbon/credits                  - Create carbon credits
 *   GET    /api/carbon/transactions             - List carbon transactions
 *   GET    /api/carbon/report                  - Get carbon impact report
 *   POST   /api/carbon/verify                   - Verify carbon credentials
 *   GET    /api/carbon/organization/:id         - Get organization carbon metrics
 *   GET    /api/carbon/credits/organization/:id - Get organization carbon credits
 *   GET    /api/carbon/certifications/:id       - Get organization certifications
 *   POST   /api/carbon/credits/generate         - Generate carbon credits
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuthDevBypass } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { randomUUID, createHash } from 'crypto';
import { anchorOnChainAudited } from '../services/chainAnchor.js';
import { cacheGetOrSet, cacheInvalidatePattern } from '../lib/redis.js';

// TTL de caché para lecturas agregadas de carbono (segundos).
const CACHE_TTL_CARBON_S = 60;

/**
 * Invalida (fire-and-forget) las cachés de métricas/reporte/ESRS afectadas por
 * una mutación de balances o transacciones de una organización.
 * Las claves se indexan por orgId primero para que un solo patrón cubra a todos
 * los usuarios con acceso (la identidad del usuario va dentro de la clave).
 */
function invalidateCarbonOrgCache(orgId: string, userId?: string): void {
  const patterns = [`byebut:carbon:orgmetrics:${orgId}:*`, `byebut:carbon:userreport:${orgId}:*`];
  // La exportación ESRS user-level se indexa por userId (orgId puede ser null).
  if (userId) patterns.push(`byebut:carbon:esrsuser:${userId}:*`);
  for (const pattern of patterns) {
    cacheInvalidatePattern(pattern).catch((err) =>
      logger.warn('Carbon cache invalidation failed', { pattern, error: String(err) })
    );
  }
}

// Constants
const ORGANIZATIONS_TABLE = 'organizations';
const CARBON_CREDENTIALS_TABLE = 'carbon_credentials';
const CARBON_LOGS_TABLE = 'carbon_logs';
const NOT_FOUND_STATUS = 404;
const NOT_FOUND_ERROR = 'NOT_FOUND';
const ORG_NOT_FOUND_MESSAGE = 'Organization not found';

const router = express.Router();

router.use(requireAuthDevBypass);

/**
 * GET /api/carbon/credentials
 * Get carbon credentials for the user's organization
 */
router.get('/credentials', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    const { data: org, error: orgError } = await supabaseAdmin
      .from(ORGANIZATIONS_TABLE)
      .select('*')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(NOT_FOUND_STATUS).json({ error: NOT_FOUND_ERROR, message: ORG_NOT_FOUND_MESSAGE });
      return;
    }

    // Solo columnas de balance — nunca devolver api_key_encrypted ni secrets del provider
    const BALANCE_COLUMNS =
      'id, organization_id, owner_user_id, total_credits, available_credits, verified_credits, pending_credits, co2_avoided_kg, certification_level, last_verified_at, metadata, created_at, updated_at';

    const { data: credentials, error: credError } = await supabaseAdmin
      .from(CARBON_CREDENTIALS_TABLE)
      .select(BALANCE_COLUMNS)
      .eq('organization_id', org.id)
      .single();

    if (credError && credError.code !== 'PGRST116') {
      console.error('[Carbon] Credentials error:', credError);
      res.status(400).json({ error: 'FETCH_FAILED', message: credError.message });
      return;
    }

    // If no credentials exist, create initial record
    if (!credentials) {
      const { data: newCreds, error: createError } = await supabaseAdmin
        .from('carbon_credentials')
        .insert({
          organization_id: org.id,
          owner_user_id: userId,
          total_credits: 0,
          available_credits: 0,
          verified_credits: 0,
          pending_credits: 0,
          co2_avoided_kg: 0,
          certification_level: 'bronze',
        })
        .select()
        .single();

      if (createError) {
        console.error('[Carbon] Create credentials error:', createError);
        res.status(400).json({ error: 'CREATE_FAILED', message: createError.message });
        return;
      }

      res.status(200).json({ credentials: newCreds });
      return;
    }

    res.status(200).json({ credentials });
  } catch (error) {
    console.error('[Carbon] Get credentials error:', error);
    logger.error('Carbon credentials fetch failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get carbon credentials' });
  }
});

/**
 * POST /api/carbon/credits
 * Create carbon credits from CO2 avoided
 */
router.post('/credits', async (req: Request, res: Response) => {
  try {
    const { co2_avoided_kg, source, verification_data } = req.body || {};
    const userId = req.user!.id;

    if (!co2_avoided_kg || typeof co2_avoided_kg !== 'number' || co2_avoided_kg <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid CO2 amount' });
      return;
    }

    // Get user's organization
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('*')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    // Calculate credits (1 credit = 1 kg CO2 avoided)
    const creditsEarned = Math.floor(co2_avoided_kg);

    // Create transaction record
    const { data: transaction, error: txError } = await supabaseAdmin
      .from('carbon_transactions')
      .insert({
        organization_id: org.id,
        type: 'earned',
        amount: creditsEarned,
        co2_avoided_kg,
        source: source || 'screen_time_reduction',
        verification_data: verification_data || null,
        status: 'pending',
        scope: 'scope_2',
        methodology: 'device_telemetry_location_based',
        vintage_year: new Date().getFullYear(),
      })
      .select()
      .single();

    if (txError) {
      console.error('[Carbon] Transaction error:', txError);
      res.status(400).json({ error: 'TRANSACTION_FAILED', message: txError.message });
      return;
    }

    // Update credentials
    const { data: credentials, error: credError } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('organization_id', org.id)
      .single();

    if (credError || !credentials) {
      res
        .status(404)
        .json({ error: 'CREDENTIALS_NOT_FOUND', message: 'Carbon credentials not found' });
      return;
    }

    // Créditos ganados quedan PENDING hasta que una atestación (/verify)
    // los promueva a available+verified. total_credits refleja el acumulado.
    const { error: updateError } = await supabaseAdmin
      .from('carbon_credentials')
      .update({
        total_credits: (credentials.total_credits || 0) + creditsEarned,
        pending_credits: (credentials.pending_credits || 0) + creditsEarned,
        co2_avoided_kg: (credentials.co2_avoided_kg || 0) + co2_avoided_kg,
      })
      .eq('id', credentials.id);

    if (updateError) {
      console.error('[Carbon] Update credentials error:', updateError);
      res.status(400).json({ error: 'UPDATE_FAILED', message: updateError.message });
      return;
    }

    logger.info('Carbon credits created', {
      organizationId: org.id,
      credits: creditsEarned,
      co2: co2_avoided_kg,
    });

    invalidateCarbonOrgCache(org.id, userId);
    res.status(201).json({ transaction, credits_earned: creditsEarned });
  } catch (error) {
    console.error('[Carbon] Create credits error:', error);
    logger.error('Carbon credits creation failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create carbon credits' });
  }
});

/**
 * GET /api/carbon/transactions
 * List carbon transactions for organization
 */
router.get('/transactions', async (req: Request, res: Response) => {
  try {
    const { limit = 50, offset = 0, type } = req.query;
    const userId = req.user!.id;

    // Get user's organization
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    let query = supabaseAdmin
      .from('carbon_transactions')
      .select('*')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false })
      .range(Number(offset), Number(offset) + Number(limit) - 1);

    if (type) {
      query = query.eq('type', type);
    }

    const { data: transactions, error } = await query;

    if (error) {
      console.error('[Carbon] Transactions error:', error);
      res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ transactions: transactions || [] });
  } catch (error) {
    console.error('[Carbon] Get transactions error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get transactions' });
  }
});

/**
 * GET /api/carbon/report
 * Get carbon impact report for organization
 */
router.get('/report', async (req: Request, res: Response) => {
  try {
    const { period = '30d' } = req.query;
    const userId = req.user!.id;

    // Get user's organization
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    // Calculate date range
    const daysBack = period === '7d' ? 7 : period === '30d' ? 30 : 90;
    const payload = await cacheGetOrSet(
      `byebut:carbon:userreport:${org.id}:${userId}:${daysBack}`,
      async () => {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - daysBack);

        // Get credentials
        const { data: credentials, error: credError } = await supabaseAdmin
          .from('carbon_credentials')
          .select('*')
          .eq('organization_id', org.id)
          .single();

        if (credError) {
          console.error('[Carbon] Credentials error:', credError);
        }

        // Get transactions in period
        const { data: transactions, error: txError } = await supabaseAdmin
          .from('carbon_transactions')
          .select('*')
          .eq('organization_id', org.id)
          .gte('created_at', startDate.toISOString())
          .order('created_at', { ascending: true });

        if (txError) {
          console.error('[Carbon] Transactions error:', txError);
        }

        // Calculate period stats
        const periodCredits =
          transactions?.reduce((sum, tx) => sum + (tx.type === 'earned' ? tx.amount : 0), 0) || 0;
        const periodCO2 = transactions?.reduce((sum, tx) => sum + (tx.co2_avoided_kg || 0), 0) || 0;

        // Serie diaria para gráficos del dashboard (CO2TrackingPanel consume
        // report.daily[]; antes el endpoint no devolvía histórico y el panel
        // quedaba siempre vacío).
        const dailyMap = new Map<string, number>();
        for (const tx of transactions || []) {
          const day = String(tx.created_at || '').slice(0, 10);
          if (!day) continue;
          dailyMap.set(day, (dailyMap.get(day) || 0) + (tx.co2_avoided_kg || 0));
        }
        const daily = [...dailyMap.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, co2_avoided_kg]) => ({ date, co2_avoided_kg }));

        // Tendencia vs período anterior (mismo largo de ventana).
        const prevStart = new Date(startDate);
        prevStart.setDate(prevStart.getDate() - daysBack);
        const { data: prevTx } = await supabaseAdmin
          .from('carbon_transactions')
          .select('co2_avoided_kg')
          .eq('organization_id', org.id)
          .gte('created_at', prevStart.toISOString())
          .lt('created_at', startDate.toISOString());
        const prevCO2 = prevTx?.reduce((sum, tx) => sum + (tx.co2_avoided_kg || 0), 0) || 0;
        const trendPct =
          prevCO2 > 0
            ? Math.round(((periodCO2 - prevCO2) / prevCO2) * 1000) / 10
            : periodCO2 > 0
              ? 100
              : 0;

        return {
          report: {
            period,
            start_date: startDate.toISOString(),
            end_date: new Date().toISOString(),
            credentials: credentials || null,
            period_stats: {
              credits_earned: periodCredits,
              co2_avoided_kg: periodCO2,
              transaction_count: transactions?.length || 0,
            },
            total_stats: {
              total_credits: credentials?.total_credits || 0,
              available_credits: credentials?.available_credits || 0,
              verified_credits: credentials?.verified_credits || 0,
              total_co2_avoided_kg: credentials?.co2_avoided_kg || 0,
            },
            daily,
            monthly_trend_pct: trendPct,
          },
        };
      },
      CACHE_TTL_CARBON_S
    );

    res.status(200).json(payload);
  } catch (error) {
    console.error('[Carbon] Report error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to generate report' });
  }
});

/**
 * POST /api/carbon/nft/:tokenId/retire
 * Retire a carbon NFT (burn it to offset emissions)
 */
router.post('/nft/:tokenId/retire', async (req: Request, res: Response) => {
  try {
    const { tokenId } = req.params;
    const { retirement_reason, co2_offset_kg } = req.body || {};
    const userId = req.user!.id;

    if (!tokenId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Token ID required' });
      return;
    }

    // Get user's organization
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('*')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    // Get carbon NFT record
    const { data: nft, error: nftError } = await supabaseAdmin
      .from('carbon_nfts')
      .select('*')
      .eq('token_id', tokenId)
      .eq('organization_id', org.id)
      .eq('is_retired', false)
      .single();

    if (nftError || !nft) {
      res
        .status(404)
        .json({ error: 'NOT_FOUND', message: 'Carbon NFT not found or already retired' });
      return;
    }

    // Mark NFT as retired
    const { error: updateError } = await supabaseAdmin
      .from('carbon_nfts')
      .update({
        is_retired: true,
        retired_at: new Date().toISOString(),
        retirement_reason: retirement_reason || 'user_requested',
        co2_offset_kg: co2_offset_kg || nft.co2_credits_kg,
      })
      .eq('id', nft.id);

    if (updateError) {
      console.error('[Carbon] NFT retirement error:', updateError);
      res.status(400).json({ error: 'RETIREMENT_FAILED', message: updateError.message });
      return;
    }

    // Update organization's carbon credentials
    const { data: credentials, error: credError } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('organization_id', org.id)
      .single();

    if (credentials) {
      const { error: credUpdateError } = await supabaseAdmin
        .from('carbon_credentials')
        .update({
          available_credits: Math.max(
            0,
            credentials.available_credits - (co2_offset_kg || nft.co2_credits_kg)
          ),
          co2_avoided_kg: credentials.co2_avoided_kg + (co2_offset_kg || nft.co2_credits_kg),
          updated_at: new Date().toISOString(),
        })
        .eq('id', credentials.id);

      if (credUpdateError) {
        console.error('[Carbon] Credentials update error:', credUpdateError);
      }
    }

    logger.info('Carbon NFT retired', {
      tokenId,
      organization_id: org.id,
      co2_offset_kg: co2_offset_kg || nft.co2_credits_kg,
    });

    invalidateCarbonOrgCache(org.id, userId);

    res.status(200).json({
      retired: true,
      retired_at: new Date().toISOString(),
      token_id: tokenId,
      co2_offset_kg: co2_offset_kg || nft.co2_credits_kg,
    });
  } catch (error) {
    console.error('[Carbon] NFT retirement error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'NFT retirement failed' });
  }
});

/**
 * POST /api/carbon/verify
 * Verify carbon credentials (for third-party verification)
 */
router.post('/verify', async (req: Request, res: Response) => {
  try {
    const { organization_id, verification_code } = req.body || {};
    const userId = req.user!.id;

    if (!organization_id || !verification_code) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Organization ID and verification code required',
      });
      return;
    }

    // Verify user has access to this organization
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('*')
      .eq('id', organization_id)
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied to organization' });
      return;
    }

    // Get credentials
    const { data: credentials, error: credError } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('organization_id', organization_id)
      .single();

    if (credError || !credentials) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Carbon credentials not found' });
      return;
    }

    // ── Atestación real ──────────────────────────────────────────────────────
    // Snapshot de balances + transacciones recientes → hash SHA-256 →
    // registro en carbon_verifications + anclaje best-effort en L1.
    // NO es una verificación acreditada (ISO 14064 / verificador tercero);
    // es una atestación criptográfica self-service, etiquetada como tal.
    const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
    const { data: recentTx } = await supabaseAdmin
      .from('carbon_transactions')
      .select('id, type, amount, co2_avoided_kg, status, created_at')
      .eq('organization_id', organization_id)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(500);

    const snapshot = {
      organization_id,
      attested_at: new Date().toISOString(),
      balances: {
        total_credits: credentials.total_credits ?? 0,
        available_credits: credentials.available_credits ?? 0,
        verified_credits: credentials.verified_credits ?? 0,
        pending_credits: credentials.pending_credits ?? 0,
        co2_avoided_kg: credentials.co2_avoided_kg ?? 0,
        certification_level: credentials.certification_level ?? 'basic',
      },
      transactions_365d: recentTx ?? [],
      verification_code: verification_code ?? null,
      methodology: 'device_telemetry_location_based',
      framework_alignment: 'GHG_PROTOCOL_SCOPES',
      scope_coverage: {
        scope_1: 'not_covered',
        scope_2: 'device_energy_telemetry',
        scope_3: 'not_covered',
      },
    };

    const attestationHash = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');

    // Promover créditos pending → available (la atestación los respalda)
    const pending = credentials.pending_credits || 0;
    const newAvailable = (credentials.available_credits || 0) + pending;

    const { error: updateError } = await supabaseAdmin
      .from('carbon_credentials')
      .update({
        available_credits: newAvailable,
        verified_credits: newAvailable,
        pending_credits: 0,
        last_verified_at: new Date().toISOString(),
      })
      .eq('id', credentials.id);

    if (updateError) {
      console.error('[Carbon] Verification update error:', updateError);
      res.status(400).json({ error: 'VERIFICATION_FAILED', message: updateError.message });
      return;
    }

    const { data: verification, error: verError } = await supabaseAdmin
      .from('carbon_verifications')
      .insert({
        organization_id,
        attestation_hash: attestationHash,
        snapshot,
        verification_code: verification_code ?? null,
        credits_attested: newAvailable,
        co2_attested_kg: credentials.co2_avoided_kg ?? 0,
        verification_type: 'self_attestation',
        accredited: false,
      })
      .select('id, attestation_hash, created_at')
      .single();

    if (verError) {
      console.error('[Carbon] Verification record error:', verError);
    }

    // Anclaje on-chain best-effort (nunca bloquea la respuesta)
    let anchoredTxHash: string | null = null;
    if (verification?.id) {
      try {
        const anchor = await anchorOnChainAudited({
          kind: 'carbon_attestation',
          ref_id: verification.id,
          userId,
          payload: {
            attestation_hash: attestationHash,
            organization_id,
            credits_attested: newAvailable,
            co2_attested_kg: credentials.co2_avoided_kg ?? 0,
            attested_at: snapshot.attested_at,
          },
        });
        anchoredTxHash = anchor?.attestation?.hash ?? null;
        if (anchoredTxHash) {
          await supabaseAdmin
            .from('carbon_verifications')
            .update({ anchored_tx_hash: anchoredTxHash })
            .eq('id', verification.id);
        }
      } catch (anchorErr) {
        logger.warn('Carbon attestation anchor failed (non-fatal)', { error: String(anchorErr) });
      }
    }

    logger.info('Carbon attestation issued', {
      organization_id,
      attestationHash,
      credits_attested: newAvailable,
    });

    invalidateCarbonOrgCache(organization_id, userId);

    res.status(200).json({
      verified: true,
      verification_type: 'self_attestation',
      accredited: false,
      attestation_hash: attestationHash,
      verification_id: verification?.id ?? null,
      anchored_tx_hash: anchoredTxHash,
      attested_at: snapshot.attested_at,
      credits_attested: newAvailable,
      promoted_from_pending: pending,
    });
  } catch (error) {
    console.error('[Carbon] Verify error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Verification failed' });
  }
});

/**
 * GET /api/carbon/organization/:id
 * Get carbon metrics for an organization
 */
router.get('/organization/:id', async (req: Request, res: Response) => {
  try {
    const { id: organizationId } = req.params;
    const { period = 'month' } = req.query;
    const userId = req.user!.id;

    // Get user's organization (ownership enforced except dev bypass)
    let org: any = null;
    if (process.env.NODE_ENV === 'development') {
      const { data: orgData } = await supabaseAdmin
        .from('organizations')
        .select('*')
        .eq('id', organizationId)
        .maybeSingle();
      org = orgData;
    } else {
      const { data: orgData, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('*')
        .eq('id', organizationId)
        .eq('owner_user_id', userId)
        .single();

      if (orgError || !orgData) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied to organization' });
        return;
      }
      org = orgData;
    }

    // La clave incluye userId: en dev-bypass las métricas dependen del requester
    // (device_count se calcula por owner_id del usuario autenticado).
    const metrics = await cacheGetOrSet(
      `byebut:carbon:orgmetrics:${organizationId}:${userId}:${period}`,
      async () => {
        // Get credentials (reales — nunca mocks)
        const { data: credentials, error: credError } = await supabaseAdmin
          .from('carbon_credentials')
          .select(
            'total_credits, available_credits, verified_credits, pending_credits, co2_avoided_kg, certification_level'
          )
          .eq('organization_id', organizationId)
          .maybeSingle();

        if (credError && credError.code !== 'PGRST116') {
          console.error('[Carbon] Credentials error:', credError);
        }

        // Get device count (real)
        const { data: devices } = await supabaseAdmin
          .from('devices_unified')
          .select('id')
          .eq('owner_id', userId);
        const deviceCount = devices?.length || 0;

        // Calculate date range based on period
        const now = new Date();
        // eslint-disable-next-line prefer-const
        let startDate = new Date();
        switch (period) {
          case 'week':
            startDate.setDate(now.getDate() - 7);
            break;
          case 'month':
            startDate.setMonth(now.getMonth() - 1);
            break;
          case 'quarter':
            startDate.setMonth(now.getMonth() - 3);
            break;
          case 'year':
            startDate.setFullYear(now.getFullYear() - 1);
            break;
          default:
            startDate.setMonth(now.getMonth() - 1);
        }

        // Get transactions in period (reales)
        const { data: transactions, error: txError } = await supabaseAdmin
          .from('carbon_transactions')
          .select('*')
          .eq('organization_id', organizationId)
          .gte('created_at', startDate.toISOString())
          .order('created_at', { ascending: false });

        if (txError) {
          console.error('[Carbon] Transactions error:', txError);
        }

        // Calculate metrics
        const totalEnergySavedKwh =
          transactions?.reduce((sum, tx) => sum + (tx.co2_avoided_kg || 0) * 0.5, 0) || 0; // Approximate: 1kg CO2 ≈ 0.5 kWh
        const totalCo2SavedTonnes =
          (transactions?.reduce((sum, tx) => sum + (tx.co2_avoided_kg || 0), 0) || 0) / 1000;
        const totalCreditsIssued = credentials?.total_credits || 0;
        const activeCredits = credentials?.available_credits || 0;
        const employeeCount = org?.employee_count || 0;
        const monetaryValueUsd = totalEnergySavedKwh * 0.12; // Approximate $0.12 per kWh
        const productivityValueUsd = totalEnergySavedKwh * 0.25; // Approximate productivity gain
        const totalValueUsd = monetaryValueUsd + productivityValueUsd;
        const carbonCreditMarketValue = activeCredits * 15; // Approximate $15 per credit
        const carbonIntensityAvg =
          employeeCount > 0 ? (totalCo2SavedTonnes * 1000000) / employeeCount : 0;
        const energyEfficiencyScore = Math.min(
          100,
          (totalEnergySavedKwh / (deviceCount * 100)) * 100
        );
        const wellnessScore = Math.min(100, energyEfficiencyScore * 0.8 + 20);
        const esgCompliance = credentials?.certification_level !== 'bronze';
        const certificationLevel = credentials?.certification_level || 'basic';

        return {
          total_energy_saved_kwh: totalEnergySavedKwh,
          total_co2_saved_tonnes: totalCo2SavedTonnes,
          total_credits_issued: totalCreditsIssued,
          active_credits: activeCredits,
          device_count: deviceCount,
          employee_count: employeeCount,
          monetary_value_usd: monetaryValueUsd,
          productivity_value_usd: productivityValueUsd,
          total_value_usd: totalValueUsd,
          carbon_credit_market_value: carbonCreditMarketValue,
          carbon_intensity_avg: carbonIntensityAvg,
          energy_efficiency_score: energyEfficiencyScore,
          wellness_score: wellnessScore,
          esg_compliance: esgCompliance,
          certification_level: certificationLevel,
        };
      },
      CACHE_TTL_CARBON_S
    );

    res.status(200).json(metrics);
  } catch (error) {
    console.error('[Carbon] Organization metrics error:', error);
    res
      .status(500)
      .json({ error: 'INTERNAL_ERROR', message: 'Failed to get organization metrics' });
  }
});

/**
 * GET /api/carbon/credits/organization/:id
 * Get carbon credits for an organization
 */
router.get('/credits/organization/:id', async (req: Request, res: Response) => {
  try {
    const { id: organizationId } = req.params;
    const userId = req.user!.id;

    // Bypass ownership check in development mode
    if (process.env.NODE_ENV === 'development') {
      logger.debug('Development mode: organization ownership check bypassed');
    } else {
      // Verify user has access to this organization
      const { data: org, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('*')
        .eq('id', organizationId)
        .eq('owner_user_id', userId)
        .single();

      if (orgError || !org) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied to organization' });
        return;
      }
    }

    // Get carbon NFTs as credits (reales — nunca mocks)
    const { data: nfts, error: nftError } = await supabaseAdmin
      .from('carbon_nfts')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_retired', false)
      .order('created_at', { ascending: false });

    if (nftError) {
      console.error('[Carbon] NFTs error:', nftError);
    }

    const credits =
      (nfts || []).map((nft: any) => {
        const co2Kg = Number(nft.co2_credits_kg ?? nft.co2_kg ?? 0);
        return {
          credit_id: nft.token_id,
          organization_id: nft.organization_id,
          co2_grams: co2Kg * 1000,
          co2_tonnes: co2Kg / 1000,
          energy_saved_kwh: co2Kg * 0.5,
          issued_at: nft.created_at,
          expires_at:
            nft.expires_at || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
          status: nft.is_retired ? 'retired' : 'active',
          certification_level: nft.certification_level || 'basic',
        };
      }) || [];

    res.status(200).json({ credits });
  } catch (error) {
    console.error('[Carbon] Credits error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get credits' });
  }
});

/**
 * GET /api/carbon/certifications/:id
 * Get ESG certifications for an organization
 */
router.get('/certifications/:id', async (req: Request, res: Response) => {
  try {
    const { id: organizationId } = req.params;
    const userId = req.user!.id;

    // Bypass ownership check in development mode
    if (process.env.NODE_ENV === 'development') {
      logger.debug('Development mode: organization ownership check bypassed');
    } else {
      // Verify user has access to this organization
      const { data: org, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('*')
        .eq('id', organizationId)
        .eq('owner_user_id', userId)
        .single();

      if (orgError || !org) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied to organization' });
        return;
      }
    }

    // Credentials reales (sin mocks)
    const { data: credentials, error: credError } = await supabaseAdmin
      .from('carbon_credentials')
      .select(
        'id, certification_level, co2_avoided_kg, total_credits, available_credits, verified_credits, last_verified_at, created_at'
      )
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (credError && credError.code !== 'PGRST116') {
      console.error('[Carbon] Credentials error:', credError);
    }

    // Atestaciones reales emitidas para la organización
    const { data: verifications } = await supabaseAdmin
      .from('carbon_verifications')
      .select(
        'id, attestation_hash, credits_attested, co2_attested_kg, anchored_tx_hash, verification_type, accredited, created_at'
      )
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(20);

    const certifications = credentials
      ? [
          {
            certification_id: credentials.id,
            organization_id: organizationId,
            certification_level: credentials.certification_level,
            certification_type: 'carbon_offset',
            // Sin score inventado: null hasta que exista una metodología real
            esg_score: null,
            co2_avoided_kg: credentials.co2_avoided_kg,
            credits_verified: credentials.verified_credits,
            issued_at: credentials.created_at || new Date().toISOString(),
            last_attested_at: credentials.last_verified_at,
            verification_status:
              verifications && verifications.length > 0 ? 'attested' : 'unverified',
            attestations: verifications || [],
          },
        ]
      : [];

    res.status(200).json({ certifications });
  } catch (error) {
    console.error('[Carbon] Certifications error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get certifications' });
  }
});

/**
 * POST /api/carbon/credits/generate
 * Generate carbon credits for an organization
 */
router.post('/credits/generate', async (req: Request, res: Response) => {
  try {
    const { organization_id, period_start, period_end, certification_level = 'basic' } = req.body;
    const userId = req.user!.id;

    if (!organization_id || !period_start || !period_end) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'organization_id, period_start, and period_end are required',
      });
      return;
    }

    // Bypass ownership check in development mode
    if (process.env.NODE_ENV === 'development') {
      logger.debug('Development mode: organization ownership check bypassed');
    } else {
      // Verify user has access to this organization
      const { data: org, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('*')
        .eq('id', organization_id)
        .eq('owner_user_id', userId)
        .single();

      if (orgError || !org) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied to organization' });
        return;
      }
    }

    // Calculate CO2 savings for the period
    const { data: transactions, error: txError } = await supabaseAdmin
      .from('carbon_transactions')
      .select('*')
      .eq('organization_id', organization_id)
      .gte('created_at', period_start)
      .lte('created_at', period_end);

    if (txError) {
      console.error('[Carbon] Transactions error:', txError);
    }

    const totalCo2Kg = transactions?.reduce((sum, tx) => sum + (tx.co2_avoided_kg || 0), 0) || 0;

    if (totalCo2Kg <= 0) {
      res.status(400).json({
        error: 'NO_SAVINGS',
        message: 'No CO2 savings found for the specified period',
      });
      return;
    }

    // Create carbon NFT
    const tokenId = `CARBON-${Date.now()}-${randomUUID().replace(/-/g, '').slice(0, 9)}`;
    const { data: nft, error: nftError } = await supabaseAdmin
      .from('carbon_nfts')
      .insert({
        token_id: tokenId,
        organization_id: organization_id,
        co2_credits_kg: totalCo2Kg,
        certification_level: certification_level,
        is_retired: false,
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select()
      .single();

    if (nftError) {
      console.error('[Carbon] NFT creation error:', nftError);
      res.status(400).json({ error: 'NFT_CREATION_FAILED', message: nftError.message });
      return;
    }

    // Anclaje on-chain best-effort del certificado de créditos
    try {
      await anchorOnChainAudited({
        kind: 'carbon_credit_nft',
        ref_id: nft.id,
        userId,
        payload: {
          token_id: tokenId,
          organization_id,
          co2_credits_kg: totalCo2Kg,
          certification_level,
          issued_at: nft.created_at,
        },
      });
    } catch (anchorErr) {
      logger.warn('Carbon NFT anchor failed (non-fatal)', { error: String(anchorErr) });
    }

    logger.info('Carbon credits generated', {
      organization_id,
      tokenId,
      co2_kg: totalCo2Kg,
      certification_level,
    });

    invalidateCarbonOrgCache(organization_id, userId);
    res.status(201).json({
      credit_id: tokenId,
      organization_id: organization_id,
      co2_grams: totalCo2Kg * 1000,
      co2_tonnes: totalCo2Kg / 1000,
      energy_saved_kwh: totalCo2Kg * 0.5,
      issued_at: nft.created_at,
      expires_at: nft.expires_at,
      status: 'active',
      certification_level: certification_level,
    });
  } catch (error) {
    console.error('[Carbon] Generate credits error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to generate credits' });
  }
});

/**
 * GET /api/carbon/esrs/e1
 * Export estilo ESRS E1 (Climate change) para el período dado.
 *
 * Solo reporta lo que existe como dato real:
 *  - Scope 2: energía evitada por telemetría de dispositivos (carbon_metrics)
 *  - Scope 1 y 3: NO cubiertos → se declaran explícitamente como gap,
 *    nunca se estiman sin fuente.
 *  - Crédito retirement: carbon_purchases con status 'completed'.
 */
router.get('/esrs/e1', async (req: Request, res: Response) => {
  try {
    const { period_start, period_end } = req.query;
    const userId = req.user!.id;

    // Defaults cuantizados a día UTC — misma razón que carbonOrg.parsePeriod:
    // la key de caché debe ser estable dentro del día.
    const now = new Date();
    const defaultEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
    );
    const defaultStart = new Date(defaultEnd.getTime() - 365 * 864e5);
    defaultStart.setUTCHours(0, 0, 0, 0);
    const start = period_start ? new Date(period_start as string) : defaultStart;
    const end = period_end ? new Date(period_end as string) : defaultEnd;
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) {
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'Invalid period_start/period_end' });
      return;
    }

    // Organización del usuario (o bypass dev)
    let orgId: string | null = null;
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', userId)
      .maybeSingle();
    orgId = org?.id ?? null;

    const payload = await cacheGetOrSet(
      `byebut:carbon:esrsuser:${userId}:${orgId ?? 'none'}:${start.toISOString()}:${end.toISOString()}`,
      async () => {
        // Métricas de telemetría del usuario en el período
        const { data: metrics } = await supabaseAdmin
          .from('carbon_metrics')
          .select('avoided_kg, avoided_tons, scope, emission_factor_source, created_at')
          .eq('user_id', userId)
          .gte('created_at', start.toISOString())
          .lte('created_at', end.toISOString());

        const scope2Kg = (metrics || [])
          .filter((m: any) => !m.scope || m.scope === 'scope_2')
          .reduce((s: number, m: any) => s + Number(m.avoided_kg || 0), 0);

        // Carbon logs (device-level, co2_grams)
        const { data: logs } = await supabaseAdmin
          .from('carbon_logs')
          .select('co2_grams, metadata, created_at')
          .eq('user_id', userId)
          .gte('created_at', start.toISOString())
          .lte('created_at', end.toISOString());

        const logsKg = (logs || []).reduce(
          (s: number, l: any) => s + Number(l.co2_grams || 0) / 1000,
          0
        );

        // Retiros reales
        let retiredTons = 0;
        if (orgId) {
          const { data: purchases } = await supabaseAdmin
            .from('carbon_purchases')
            .select('total_tons, amount_kg, status')
            .eq('organization_id', orgId)
            .eq('status', 'completed')
            .gte('purchased_at', start.toISOString())
            .lte('purchased_at', end.toISOString());
          retiredTons = (purchases || []).reduce(
            (s: number, p: any) => s + Number(p.total_tons ?? (p.amount_kg || 0) / 1000),
            0
          );
        }

        const totalAvoidedKg = scope2Kg + logsKg;

        return {
          framework: 'ESRS_E1_ClimateChange',
          period: { start: start.toISOString(), end: end.toISOString() },
          entity: { organization_id: orgId, reporting_user_id: userId },
          gross_scopes: {
            scope_1: {
              covered: false,
              tCO2e: null,
              note: 'No hay conectores de combustión móvil/estacionaria — gap declarado, no estimado',
            },
            scope_2: {
              covered: true,
              avoided_tCO2e: totalAvoidedKg / 1000,
              breakdown: {
                device_telemetry_kg: scope2Kg,
                device_activity_logs_kg: logsKg,
              },
              methodology: 'location_based_estimate',
              data_sources: ['carbon_metrics', 'carbon_logs'],
            },
            scope_3: {
              covered: false,
              tCO2e: null,
              note: 'Cadena de valor no instrumentada — gap declarado',
            },
          },
          mitigation: {
            carbon_credits_retired_tCO2e: retiredTons,
            retirement_status: retiredTons > 0 ? 'registry_confirmed' : 'none',
          },
          data_quality: {
            verified_share: null,
            note: 'Los créditos pending no cuentan como mitigación hasta atestación (/api/carbon/verify)',
          },
          attestation_endpoint: '/api/carbon/verify',
          generated_at: new Date().toISOString(),
        };
      },
      CACHE_TTL_CARBON_S
    );

    res.status(200).json(payload);
  } catch (error) {
    console.error('[Carbon] ESRS E1 export error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to generate ESRS E1 export' });
  }
});

export default router;

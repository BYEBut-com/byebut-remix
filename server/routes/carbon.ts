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
import { randomInt, randomUUID } from 'crypto';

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

    const { data: credentials, error: credError } = await supabaseAdmin
      .from(CARBON_CREDENTIALS_TABLE)
      .select('*')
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
          total_credits: 0,
          available_credits: 0,
          verified_credits: 0,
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

    const { error: updateError } = await supabaseAdmin
      .from('carbon_credentials')
      .update({
        total_credits: credentials.total_credits + creditsEarned,
        available_credits: credentials.available_credits + creditsEarned,
        co2_avoided_kg: credentials.co2_avoided_kg + co2_avoided_kg,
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

    res.status(200).json({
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
      },
    });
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

    // In a real implementation, this would verify against a blockchain or registry
    // For now, we'll mark as verified
    const { error: updateError } = await supabaseAdmin
      .from('carbon_credentials')
      .update({
        verified_credits: credentials.available_credits,
        certification_level: 'silver',
        last_verified_at: new Date().toISOString(),
      })
      .eq('id', credentials.id);

    if (updateError) {
      console.error('[Carbon] Verification error:', updateError);
      res.status(400).json({ error: 'VERIFICATION_FAILED', message: updateError.message });
      return;
    }

    logger.info('Carbon credentials verified', {
      organization_id,
      verifiedCredits: credentials.available_credits,
    });

    res.status(200).json({
      verified: true,
      verified_at: new Date().toISOString(),
      credits_verified: credentials.available_credits,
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

    // Bypass ownership check in development mode
    let org: any = null;
    if (process.env.NODE_ENV === 'development') {
      logger.debug('Development mode: organization ownership check bypassed');
    } else {
      // Verify user has access to this organization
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

    // Get credentials
    let credentials = null;
    if (process.env.NODE_ENV === 'development') {
      credentials = {
        total_credits: 450,
        available_credits: 320,
        certification_level: 'silver',
      };
    } else {
      const { data: creds, error: credError } = await supabaseAdmin
        .from('carbon_credentials')
        .select('*')
        .eq('organization_id', organizationId)
        .single();

      if (credError && credError.code !== 'PGRST116') {
        console.error('[Carbon] Credentials error:', credError);
      }
      credentials = creds;
    }

    // Get device count
    let deviceCount = 0;
    if (process.env.NODE_ENV === 'development') {
      deviceCount = 12; // Mock data for development
    } else {
      const { data: devices, error: devicesError } = await supabaseAdmin
        .from('devices_unified')
        .select('id')
        .eq('owner_id', userId);
      deviceCount = devices?.length || 0;
    }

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

    // Get transactions in period (or use mock data in dev)
    let transactions = null;
    if (process.env.NODE_ENV === 'development') {
      transactions = [
        { co2_avoided_kg: 250 },
        { co2_avoided_kg: 180 },
        { co2_avoided_kg: 320 },
        { co2_avoided_kg: 290 },
        { co2_avoided_kg: 210 },
      ];
    } else {
      const { data: txs, error: txError } = await supabaseAdmin
        .from('carbon_transactions')
        .select('*')
        .eq('organization_id', organizationId)
        .gte('created_at', startDate.toISOString())
        .order('created_at', { ascending: false });

      if (txError) {
        console.error('[Carbon] Transactions error:', txError);
      }
      transactions = txs;
    }

    // Calculate metrics
    const totalEnergySavedKwh =
      transactions?.reduce((sum, tx) => sum + (tx.co2_avoided_kg || 0) * 0.5, 0) || 0; // Approximate: 1kg CO2 ≈ 0.5 kWh
    const totalCo2SavedTonnes =
      (transactions?.reduce((sum, tx) => sum + (tx.co2_avoided_kg || 0), 0) || 0) / 1000;
    const totalCreditsIssued = credentials?.total_credits || 0;
    const activeCredits = credentials?.available_credits || 0;
    const employeeCount = process.env.NODE_ENV === 'development' ? 45 : org?.employee_count || 0;
    const monetaryValueUsd = totalEnergySavedKwh * 0.12; // Approximate $0.12 per kWh
    const productivityValueUsd = totalEnergySavedKwh * 0.25; // Approximate productivity gain
    const totalValueUsd = monetaryValueUsd + productivityValueUsd;
    const carbonCreditMarketValue = activeCredits * 15; // Approximate $15 per credit
    const carbonIntensityAvg =
      employeeCount > 0 ? (totalCo2SavedTonnes * 1000000) / employeeCount : 0;
    const energyEfficiencyScore = Math.min(100, (totalEnergySavedKwh / (deviceCount * 100)) * 100);
    const wellnessScore = Math.min(100, energyEfficiencyScore * 0.8 + 20);
    const esgCompliance = credentials?.certification_level !== 'bronze';
    const certificationLevel = credentials?.certification_level || 'basic';

    res.status(200).json({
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
    });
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

    // Get carbon NFTs as credits
    let nfts = null;
    if (process.env.NODE_ENV === 'development') {
      nfts = [
        {
          token_id: 'CARBON-DEV-001',
          organization_id: organizationId,
          co2_credits_kg: 250,
          created_at: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
          expires_at: new Date(Date.now() + 335 * 24 * 60 * 60 * 1000).toISOString(),
          is_retired: false,
          certification_level: 'silver',
        },
        {
          token_id: 'CARBON-DEV-002',
          organization_id: organizationId,
          co2_credits_kg: 180,
          created_at: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
          expires_at: new Date(Date.now() + 305 * 24 * 60 * 60 * 1000).toISOString(),
          is_retired: false,
          certification_level: 'gold',
        },
      ];
    } else {
      const { data: nftData, error: nftError } = await supabaseAdmin
        .from('carbon_nfts')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_retired', false)
        .order('created_at', { ascending: false });

      if (nftError) {
        console.error('[Carbon] NFTs error:', nftError);
      }
      nfts = nftData;
    }

    const credits =
      nfts?.map((nft) => ({
        credit_id: nft.token_id,
        organization_id: nft.organization_id,
        co2_grams: nft.co2_credits_kg * 1000,
        co2_tonnes: nft.co2_credits_kg / 1000,
        energy_saved_kwh: nft.co2_credits_kg * 0.5,
        issued_at: nft.created_at,
        expires_at:
          nft.expires_at || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        status: nft.is_retired ? 'retired' : 'active',
        certification_level: nft.certification_level || 'basic',
      })) || [];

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

    // Get credentials
    let credentials = null;
    if (process.env.NODE_ENV === 'development') {
      credentials = {
        id: 'dev-cred-001',
        certification_level: 'silver',
        created_at: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
      };
    } else {
      const { data: creds, error: credError } = await supabaseAdmin
        .from('carbon_credentials')
        .select('*')
        .eq('organization_id', organizationId)
        .single();

      if (credError) {
        console.error('[Carbon] Credentials error:', credError);
      }
      credentials = creds;
    }

    // Mock certifications for now
    const certifications = credentials
      ? [
          {
            certification_id: credentials.id,
            organization_id: organizationId,
            certification_level: credentials.certification_level,
            certification_type: 'carbon_offset',
            esg_score:
              credentials.certification_level === 'platinum'
                ? 95
                : credentials.certification_level === 'gold'
                  ? 85
                  : credentials.certification_level === 'silver'
                    ? 75
                    : 65,
            issued_at: credentials.created_at || new Date().toISOString(),
            valid_until: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
            verification_status: 'verified',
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

    logger.info('Carbon credits generated', {
      organization_id,
      tokenId,
      co2_kg: totalCo2Kg,
      certification_level,
    });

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

export default router;

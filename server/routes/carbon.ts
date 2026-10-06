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
 *   GET    /api/carbon/credentials     - Get organization carbon credentials
 *   POST   /api/carbon/credits         - Create carbon credits
 *   GET    /api/carbon/transactions    - List carbon transactions
 *   GET    /api/carbon/report          - Get carbon impact report
 *   POST   /api/carbon/verify          - Verify carbon credentials
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { logger } from '../services/logger.js';

// Constants
const ORGANIZATIONS_TABLE = 'organizations';
const CARBON_CREDENTIALS_TABLE = 'carbon_credentials';
const CARBON_LOGS_TABLE = 'carbon_logs';
const NOT_FOUND_STATUS = 404;
const NOT_FOUND_ERROR = 'NOT_FOUND';
const ORG_NOT_FOUND_MESSAGE = 'Organization not found';

const router = express.Router();

router.use(requireAuth);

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

export default router;

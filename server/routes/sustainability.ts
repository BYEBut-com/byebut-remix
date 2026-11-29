/**
 * Sustainability Excellence Routes
 * Advanced ESG, Deep Environmental Gamification, Carbon Credit Marketplace,
 * Impact Tokenization, Certifier Partnerships, Automated Regulatory Reporting
 */

import { Router, Request, Response } from 'express';
import { logger } from '../services/logger.js';
import { pool } from '../services/dbPool.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/auth.js';
import { randomInt, randomUUID } from 'crypto';

export const sustainabilityRouter = Router();

/**
 * POST /api/v1/sustainability/esg-scope
 * Calculate ESG Scope 1-2-3 classification for a user
 */
sustainabilityRouter.post('/esg-scope', async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { region = 'global' } = req.body;

    // Calculate CO2 savings from carbon_logs
    const co2Result = await pool.query(
      `SELECT COALESCE(SUM(co2_saved_kg), 0) as total_co2
       FROM carbon_logs
       WHERE user_id = $1`,
      [user.id]
    );

    const total_co2_kg = parseFloat(co2Result.rows[0]?.total_co2 || '0');

    // Calculate scope breakdown
    const scope_1 = total_co2_kg * 0.7; // 70% direct emissions
    const scope_2 = total_co2_kg * 0.2; // 20% indirect emissions
    const scope_3 = total_co2_kg * 0.1; // 10% other indirect

    const classification = {
      user_id: user.id,
      region,
      scope_1_direct_emissions: scope_1,
      scope_2_indirect_emissions: scope_2,
      scope_3_other_indirect: scope_3,
      total_footprint_kg: total_co2_kg,
      scope_breakdown_percentage: {
        scope_1: 70.0,
        scope_2: 20.0,
        scope_3: 10.0,
      },
      verification_date: new Date().toISOString(),
    };

    // Store classification
    await pool.query(
      `INSERT INTO esg_scope_classifications
       (user_id, region, scope_1_direct_emissions, scope_2_indirect_emissions, scope_3_other_indirect, total_footprint_kg, verification_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, region, verification_date) DO UPDATE SET
         scope_1_direct_emissions = EXCLUDED.scope_1_direct_emissions,
         scope_2_indirect_emissions = EXCLUDED.scope_2_indirect_emissions,
         scope_3_other_indirect = EXCLUDED.scope_3_other_indirect,
         total_footprint_kg = EXCLUDED.total_footprint_kg`,
      [user.id, region, scope_1, scope_2, scope_3, total_co2_kg, new Date()]
    );

    res.json(classification);
  } catch (error) {
    logger.error('Error calculating ESG scope:', error);
    res.status(500).json({ error: 'Failed to calculate ESG scope' });
  }

  return;
});

/**
 * POST /api/v1/sustainability/eco-hero
 * Get Eco-Hero gamification profile
 */
sustainabilityRouter.post('/eco-hero', async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Get or create eco hero profile
    const profileResult = await pool.query(`SELECT * FROM eco_hero_profiles WHERE user_id = $1`, [
      user.id,
    ]);

    let profile;
    if (profileResult.rows.length === 0) {
      const newProfile = await pool.query(
        `INSERT INTO eco_hero_profiles (user_id, eco_hero_level, total_xp, xp_to_next_level, streak_days)
         VALUES ($1, 0, 0, 1000, 0)
         RETURNING *`,
        [user.id]
      );
      profile = newProfile.rows[0];
    } else {
      profile = profileResult.rows[0];
    }

    // Get user badges
    const badgesResult = await pool.query(
      `SELECT b.*, ub.earned_at
       FROM user_badges ub
       JOIN eco_badges b ON ub.badge_id = b.id
       WHERE ub.user_id = $1`,
      [user.id]
    );

    // Get user achievements
    const achievementsResult = await pool.query(
      `SELECT a.*, ua.achieved_at
       FROM user_achievements ua
       JOIN eco_achievements a ON ua.achievement_id = a.id
       WHERE ua.user_id = $1`,
      [user.id]
    );

    // Get active challenges
    const challengesResult = await pool.query(
      `SELECT c.*, ucp.current_progress_kg, ucp.joined_at
       FROM user_challenge_progress ucp
       JOIN eco_challenges c ON ucp.challenge_id = c.id
       WHERE ucp.user_id = $1 AND c.status = 'InProgress'`,
      [user.id]
    );

    const gamification = {
      user_id: user.id,
      eco_hero_level: profile.eco_hero_level,
      total_xp: parseFloat(profile.total_xp),
      xp_to_next_level: parseFloat(profile.xp_to_next_level),
      badges: badgesResult.rows,
      achievements: achievementsResult.rows,
      leaderboards: {
        global_rank: null,
        regional_rank: null,
        organization_rank: null,
        percentile: 0.5,
      },
      active_challenges: challengesResult.rows,
      completed_challenges: 0,
      streak_days: profile.streak_days,
    };

    res.json(gamification);
  } catch (error) {
    logger.error('Error getting eco hero profile:', error);
    res.status(500).json({ error: 'Failed to get eco hero profile' });
  }

  return;
});

/**
 * GET /api/v1/sustainability/marketplace
 * Get carbon credit marketplace listings
 */
sustainabilityRouter.get('/marketplace', async (req: Request, res: Response) => {
  try {
    const listingsResult = await pool.query(
      `SELECT * FROM carbon_credit_listings
       WHERE status = 'Active' AND expiry_date > NOW()
       ORDER BY listing_date DESC
       LIMIT 50`
    );

    const totalMarketCap = await pool.query(
      `SELECT COALESCE(SUM(total_price_usd), 0) as total
       FROM carbon_credit_listings
       WHERE status = 'Active' AND expiry_date > NOW()`
    );

    const marketplace = {
      marketplace_id: 'marketplace-001',
      available_credits: listingsResult.rows,
      transaction_history: [],
      price_index: 15.0, // USD per kg CO2
      volume_24h: 0.0,
      total_market_cap: parseFloat(totalMarketCap.rows[0]?.total || '0'),
      last_updated: new Date().toISOString(),
    };

    res.json(marketplace);
  } catch (error) {
    logger.error('Error getting marketplace:', error);
    res.status(500).json({ error: 'Failed to get marketplace' });
  }
});

/**
 * POST /api/v1/sustainability/mint-token
 * Mint an impact token
 */
sustainabilityRouter.post('/mint-token', async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { backing_co2_kg, token_type = 'CarbonCreditToken' } = req.body;

    if (!backing_co2_kg || backing_co2_kg <= 0) {
      return res.status(400).json({ error: 'Invalid backing CO2 amount' });
    }

    const current_value_usd = backing_co2_kg * 15.0; // 15 USD per kg CO2
    const token_id = `token-${Date.now()}-${randomUUID().replace(/-/g, '').slice(0, 9)}`;
    const blockchain_address = `0x${Buffer.from(token_id).toString('hex').substr(0, 40)}`;

    const tokenResult = await pool.query(
      `INSERT INTO impact_tokens
       (token_id, token_type, backing_co2_kg, minted_at, owner_id, blockchain_address, current_value_usd, staking_apy, is_staked, staking_rewards)
       VALUES ($1, $2, $3, NOW(), $4, $5, $6, 0.05, false, 0.0)
       RETURNING *`,
      [token_id, token_type, backing_co2_kg, user.id, blockchain_address, current_value_usd]
    );

    res.json(tokenResult.rows[0]);
  } catch (error) {
    logger.error('Error minting token:', error);
    res.status(500).json({ error: 'Failed to mint token' });
  }

  return;
});

/**
 * POST /api/v1/sustainability/certifier-partnership
 * Add a certifier partnership (admin only)
 */
sustainabilityRouter.post(
  '/certifier-partnership',
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      if (!user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      // requireAdmin (auth.ts) ya garantizó rol admin/super_admin/owner.
      const {
        certifier_name,
        certification_standards,
        partnership_tier = 'Bronze',
        verification_capacity_kg_per_month,
        verification_fee_percent,
      } = req.body;

      if (!certifier_name || !certification_standards || !verification_capacity_kg_per_month) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const partnership_id = `partnership-${Date.now()}`;

      const partnershipResult = await pool.query(
        `INSERT INTO certifier_partnerships
         (partnership_id, certifier_name, certification_standards, partnership_tier, verification_capacity_kg_per_month, verification_fee_percent, reputation_score, verified_credits_count, partnership_start, partnership_status)
         VALUES ($1, $2, $3, $4, $5, $6, 0.95, 0, NOW(), 'Active')
         RETURNING *`,
        [
          partnership_id,
          certifier_name,
          certification_standards,
          partnership_tier,
          verification_capacity_kg_per_month,
          verification_fee_percent,
        ]
      );

      res.json({
        success: true,
        partnership: partnershipResult.rows[0],
      });
    } catch (error) {
      logger.error('Error adding certifier partnership:', error);
      res.status(500).json({ error: 'Failed to add certifier partnership' });
    }

    return;
  }
);

/**
 * POST /api/v1/sustainability/regulatory-report
 * Generate an automated regulatory report
 */
sustainabilityRouter.post('/regulatory-report', async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { report_type = 'GRI', start_date, end_date, period_type = 'Annual' } = req.body;

    if (!start_date || !end_date) {
      return res.status(400).json({ error: 'Missing start_date or end_date' });
    }

    // Calculate total CO2 for the period
    const co2Result = await pool.query(
      `SELECT COALESCE(SUM(co2_saved_kg), 0) as total_co2
       FROM carbon_logs
       WHERE user_id = $1 AND created_at >= $2 AND created_at <= $3`,
      [user.id, start_date, end_date]
    );

    const total_co2_kg = parseFloat(co2Result.rows[0]?.total_co2 || '0');

    const scope_1 = total_co2_kg * 0.7;
    const scope_2 = total_co2_kg * 0.2;
    const scope_3 = total_co2_kg * 0.1;

    const esg_score = Math.min((total_co2_kg / 10000.0) * 100, 100);
    const compliance_status =
      esg_score >= 80 ? 'Compliant' : esg_score >= 50 ? 'PartiallyCompliant' : 'NonCompliant';

    const report_id = `report-${Date.now()}`;
    const report_hash = Buffer.from(report_id).toString('hex');

    const reportResult = await pool.query(
      `INSERT INTO regulatory_reports
       (report_id, organization_id, report_type, start_date, end_date, period_type, scope_1_emissions, scope_2_emissions, scope_3_emissions, total_footprint_kg, carbon_credits_held, carbon_credits_issued, esg_score, compliance_status, generated_at, report_hash, signature)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), $15, $16)
       RETURNING *`,
      [
        report_id,
        user.id,
        report_type,
        start_date,
        end_date,
        period_type,
        scope_1,
        scope_2,
        scope_3,
        total_co2_kg,
        total_co2_kg,
        total_co2_kg * 0.5,
        esg_score,
        compliance_status,
        report_hash,
        `signed-by-${report_hash}`,
      ]
    );

    res.json(reportResult.rows[0]);
  } catch (error) {
    logger.error('Error generating regulatory report:', error);
    res.status(500).json({ error: 'Failed to generate regulatory report' });
  }

  return;
});

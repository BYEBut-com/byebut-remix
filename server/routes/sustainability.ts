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
import { randomUUID, createHash } from 'crypto';

export const sustainabilityRouter = Router();

// ─── Scope GHG Protocol — datos reales, nada fabricado ───────────────────────
//
// Doctrina mock-transparency (misma que routes/carbon.ts /esrs/e1 y
// services/carbonOrgReport.ts):
//  - Scope 2 = energía evitada medida por telemetría de dispositivos
//    (carbon_metrics.avoided_kg con columna `scope`, y carbon_logs.co2_grams
//    con scope en metadata->>'scope'; filas sin scope = telemetría de
//    dispositivo → scope_2 por convención documentada en la migración
//    20261123000010_carbon_mrv_foundation).
//  - Scope 1 y Scope 3 NO tienen conectores → se declaran covered:false con
//    valor null. NUNCA se reparten porcentajes inventados (70/20/10).
//  - OJO schema live: carbon_logs usa `co2_grams` (gramos) y `user_id`,
//    NO `co2_saved_kg` (ver routes/carbon-log.ts).

interface ScopeAggregate {
  /** kg CO2e evitados medidos por scope (scope_1/2/3/otros). */
  byScopeKg: Record<string, number>;
  /** Fuentes que respondieron OK (para declarar cobertura real). */
  sources: string[];
}

async function aggregateAvoidedByScope(
  userId: string,
  startISO?: string,
  endISO?: string
): Promise<ScopeAggregate> {
  const byScopeKg: Record<string, number> = {};
  const sources: string[] = [];
  const period =
    startISO && endISO ? 'AND created_at >= $2 AND created_at <= $3' : '';
  const params: unknown[] = startISO && endISO ? [userId, startISO, endISO] : [userId];

  // carbon_metrics: telemetría con scope explícito (default 'scope_2').
  try {
    const res = await pool.query(
      `SELECT COALESCE(NULLIF(scope, ''), 'scope_2') AS scope,
              COALESCE(SUM(avoided_kg), 0) AS kg
       FROM carbon_metrics
       WHERE user_id = $1 ${period}
       GROUP BY 1`,
      params
    );
    for (const row of res.rows) {
      const kg = parseFloat(row.kg || '0');
      if (kg !== 0) byScopeKg[row.scope] = (byScopeKg[row.scope] || 0) + kg;
    }
    sources.push('carbon_metrics');
  } catch (e) {
    logger.warn('[sustainability] carbon_metrics scope query failed', {
      error: e instanceof Error ? e.message : String(e),
    });
  }

  // carbon_logs: eventos de dispositivo; scope vive en metadata->>'scope',
  // filas sin scope = scope_2 (energía de dispositivo, convención MRV).
  try {
    const res = await pool.query(
      `SELECT COALESCE(NULLIF(metadata->>'scope', ''), 'scope_2') AS scope,
              COALESCE(SUM(co2_grams), 0) / 1000.0 AS kg
       FROM carbon_logs
       WHERE user_id = $1 ${period}
       GROUP BY 1`,
      params
    );
    for (const row of res.rows) {
      const kg = parseFloat(row.kg || '0');
      if (kg !== 0) byScopeKg[row.scope] = (byScopeKg[row.scope] || 0) + kg;
    }
    sources.push('carbon_logs');
  } catch (e) {
    logger.warn('[sustainability] carbon_logs scope query failed', {
      error: e instanceof Error ? e.message : String(e),
    });
  }

  return { byScopeKg, sources };
}

const SCOPE_GAP_NOTES: Record<string, string> = {
  scope_1: 'Sin conectores de combustión móvil/estacionaria — gap declarado, no estimado',
  scope_3: 'Cadena de valor no instrumentada — gap declarado, no estimado',
};

function scopeCoveragePayload(byScopeKg: Record<string, number>) {
  const scope2Kg = byScopeKg['scope_2'] ?? 0;
  const otherScopes = Object.fromEntries(
    Object.entries(byScopeKg).filter(([k]) => !['scope_1', 'scope_2', 'scope_3'].includes(k))
  );
  return {
    scope_1: {
      covered: false,
      avoided_co2_kg: null,
      note: SCOPE_GAP_NOTES.scope_1,
    },
    scope_2: {
      covered: true,
      avoided_co2_kg: scope2Kg,
      methodology: 'device_energy_telemetry_location_based',
    },
    scope_3: {
      covered: false,
      avoided_co2_kg: null,
      note: SCOPE_GAP_NOTES.scope_3,
    },
    ...(Object.keys(otherScopes).length > 0 ? { other_scopes_kg: otherScopes } : {}),
  };
}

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

    // CO2 evitado real por scope (telemetría). Scope 1/3 sin conectores →
    // covered:false + null, nunca porcentajes inventados.
    const agg = await aggregateAvoidedByScope(user.id);
    const totalAvoidedKg = Object.values(agg.byScopeKg).reduce((s, v) => s + v, 0);
    const scopePayload = scopeCoveragePayload(agg.byScopeKg);

    const classification = {
      user_id: user.id,
      region,
      methodology: 'device_energy_telemetry_location_based',
      simulated: false,
      avoided_co2_kg_by_scope: scopePayload,
      total_avoided_co2_kg: totalAvoidedKg,
      scope_coverage: {
        scope_1: 'not_covered',
        scope_2: 'device_energy_telemetry',
        scope_3: 'not_covered',
      },
      data_sources: agg.sources,
      verification_date: new Date().toISOString(),
    };

    // Persistir clasificación. Columnas legacy *_emissions/total_footprint_kg
    // guardan el CO2 EVITADO medido por scope (0 donde no hay cobertura) —
    // la cobertura real viaja en scope_breakdown_percentage (JSONB).
    await pool.query(
      `INSERT INTO esg_scope_classifications
       (user_id, region, scope_1_direct_emissions, scope_2_indirect_emissions, scope_3_other_indirect, total_footprint_kg, scope_breakdown_percentage, verification_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (user_id, region, verification_date) DO UPDATE SET
         scope_1_direct_emissions = EXCLUDED.scope_1_direct_emissions,
         scope_2_indirect_emissions = EXCLUDED.scope_2_indirect_emissions,
         scope_3_other_indirect = EXCLUDED.scope_3_other_indirect,
         total_footprint_kg = EXCLUDED.total_footprint_kg,
         scope_breakdown_percentage = EXCLUDED.scope_breakdown_percentage`,
      [
        user.id,
        region,
        agg.byScopeKg['scope_1'] ?? 0,
        agg.byScopeKg['scope_2'] ?? 0,
        agg.byScopeKg['scope_3'] ?? 0,
        totalAvoidedKg,
        JSON.stringify({ methodology: classification.methodology, ...scopePayload }),
        new Date(),
      ]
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
    const startD = new Date(start_date);
    const endD = new Date(end_date);
    if (isNaN(startD.getTime()) || isNaN(endD.getTime()) || startD >= endD) {
      return res.status(400).json({ error: 'Invalid start_date or end_date' });
    }

    // CO2 evitado real por scope en el período (telemetría). Scope 1/3 sin
    // conectores → gap declarado; NUNCA split 70/20/10 inventado.
    const agg = await aggregateAvoidedByScope(
      user.id,
      startD.toISOString(),
      endD.toISOString()
    );
    const scopePayload = scopeCoveragePayload(agg.byScopeKg);
    const scope1Kg = agg.byScopeKg['scope_1'] ?? 0;
    const scope2Kg = agg.byScopeKg['scope_2'] ?? 0;
    const scope3Kg = agg.byScopeKg['scope_3'] ?? 0;
    const totalAvoidedKg = scope1Kg + scope2Kg + scope3Kg +
      Object.entries(agg.byScopeKg)
        .filter(([k]) => !['scope_1', 'scope_2', 'scope_3'].includes(k))
        .reduce((s, [, v]) => s + v, 0);

    // Sin inventario gross (Scope 1/3 no instrumentados) no se puede declarar
    // cumplimiento → compliance_status honesto 'DataGapDeclared'.
    const compliance_status =
      agg.sources.length === 0 ? 'NoData' : 'DataGapDeclared';

    const report_id = `report-${Date.now()}`;
    // Hash real del contenido del reporte (sha256), no firma fabricada.
    const reportHash = createHash('sha256')
      .update(
        JSON.stringify({
          report_id,
          user_id: user.id,
          report_type,
          start_date,
          end_date,
          period_type,
          avoided_by_scope: agg.byScopeKg,
        })
      )
      .digest('hex');

    // Columnas legacy *_emissions/total_footprint_kg guardan el CO2 EVITADO
    // medido por scope (no hay gross inventariable a nivel usuario).
    // esg_score no aplica sin cobertura completa → 0 en columna NOT NULL,
    // null honesto en la respuesta.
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
        scope1Kg,
        scope2Kg,
        scope3Kg,
        totalAvoidedKg,
        totalAvoidedKg,
        0,
        0,
        compliance_status,
        reportHash,
        null,
      ]
    );

    res.json({
      ...reportResult.rows[0],
      methodology: 'device_energy_telemetry_location_based',
      simulated: false,
      avoided_co2_kg_by_scope: scopePayload,
      total_avoided_co2_kg: totalAvoidedKg,
      esg_score: null,
      esg_score_note:
        'No calculable: cobertura de scopes incompleta (scope_1/scope_3 sin conectores)',
      data_sources: agg.sources,
      signature: null,
      signature_note: 'Sin firma criptográfica — report_hash es sha256 del contenido',
    });
  } catch (error) {
    logger.error('Error generating regulatory report:', error);
    res.status(500).json({ error: 'Failed to generate regulatory report' });
  }

  return;
});

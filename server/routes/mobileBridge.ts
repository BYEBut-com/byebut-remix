/**
 * ByeBut Backend - Mobile Bridge & Carbon Hashrate Routes
 *
 * Simulated endpoints for mobile telemetry ingestion and Proof of Disconnection (PoD) yield.
 * Helps kids, parents, and adults monitor mobile screen time and earn carbon credits.
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { randomInt, randomUUID } from 'crypto';

const router = express.Router();

// All endpoints require user authentication
router.use(requireAuth);

/**
 * CONSTANTS FOR CONVERSION
 */
const CARBON_INTENSITY = 0.45; // kg CO2 per kWh (global average)
const MOBILE_POWER_KW = 0.005; // Average power consumption of a smartphone active screen (5W = 0.005 kW)
const SHIELDED_HOURS_BASELINE = 8.0; // Standard daily mobile screen time baseline for calculation

/**
 * POST /api/v1/mobile-bridge/telemetry
 * Report simulated screen time from the mobile simulator
 */
router.post(
  '/telemetry',
  asyncHandler(async (req: Request, res: Response) => {
    const { screen_time_hours, device_name, date } = req.body || {};
    const userId = req.user!.id;

    if (
      screen_time_hours === undefined ||
      typeof screen_time_hours !== 'number' ||
      screen_time_hours < 0
    ) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid screen time hours' });
      return;
    }

    // Get user's organization
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res
        .status(404)
        .json({ error: 'NOT_FOUND', message: 'Organization not found. Setup organization first.' });
      return;
    }

    // Calculate energy saved & CO2 avoided compared to baseline
    const hoursAvoided = Math.max(0, SHIELDED_HOURS_BASELINE - screen_time_hours);
    const energySavedKwh = hoursAvoided * MOBILE_POWER_KW;
    const co2AvoidedKg = energySavedKwh * CARBON_INTENSITY;

    // Record the simulation session
    const { data: transaction, error: txError } = await supabaseAdmin
      .from('carbon_transactions')
      .insert({
        organization_id: org.id,
        type: 'earned',
        amount: Math.max(1, Math.round(co2AvoidedKg * 1000)), // Grams of CO2 avoided as credits
        co2_avoided_kg: co2AvoidedKg,
        source: 'mobile_telemetry_simulation',
        verification_data: {
          device_name: device_name || 'Simulated Phone',
          screen_time_hours,
          hours_avoided: hoursAvoided,
          energy_saved_kwh: energySavedKwh,
          simulated_at: new Date().toISOString(),
          reported_date: date || new Date().toISOString().split('T')[0],
        },
        status: 'completed',
      })
      .select()
      .single();

    if (txError) {
      logger.error('[MobileBridge] Failed to insert telemetry transaction:', txError);
      res.status(500).json({ error: 'DB_ERROR', message: txError.message });
      return;
    }

    // Get or initialize carbon credentials
    const { data: initialCreds, error: credError } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('organization_id', org.id)
      .single();
    let creds = initialCreds;

    if (credError && credError.code === 'PGRST116') {
      const { data: newCreds, error: createError } = await supabaseAdmin
        .from('carbon_credentials')
        .insert({
          organization_id: org.id,
          total_credits: 0,
          available_credits: 0,
          verified_credits: 0,
          co2_avoided_kg: 0,
          certification_level: 'basic',
        })
        .select()
        .single();

      if (createError) {
        logger.error('[MobileBridge] Failed to create carbon credentials:', createError);
        res.status(500).json({ error: 'DB_ERROR', message: createError.message });
        return;
      }
      creds = newCreds;
    }

    if (creds) {
      const { error: updateError } = await supabaseAdmin
        .from('carbon_credentials')
        .update({
          total_credits: creds.total_credits + Math.round(co2AvoidedKg * 1000),
          available_credits: creds.available_credits + Math.round(co2AvoidedKg * 1000),
          co2_avoided_kg: creds.co2_avoided_kg + co2AvoidedKg,
        })
        .eq('id', creds.id);

      if (updateError) {
        logger.error('[MobileBridge] Failed to update carbon credentials:', updateError);
      }
    }

    res.status(201).json({
      success: true,
      co2_avoided_kg: co2AvoidedKg,
      energy_saved_kwh: energySavedKwh,
      transaction,
    });
  })
);

/**
 * GET /api/v1/mobile-bridge/stats
 * Get mobile statistics and carbon savings summary
 */
router.get(
  '/stats',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    const { data: txs, error: txsError } = await supabaseAdmin
      .from('carbon_transactions')
      .select('*')
      .eq('organization_id', org.id)
      .eq('source', 'mobile_telemetry_simulation')
      .order('created_at', { ascending: false });

    if (txsError) {
      logger.error('[MobileBridge] Failed to fetch transactions:', txsError);
      res.status(500).json({ error: 'DB_ERROR', message: txsError.message });
      return;
    }

    const totalCo2 = txs?.reduce((sum, tx) => sum + (tx.co2_avoided_kg || 0), 0) || 0;
    const avgScreenTime =
      txs && txs.length > 0
        ? txs.reduce((sum, tx) => sum + (tx.verification_data?.screen_time_hours || 0), 0) /
          txs.length
        : 0;

    res.status(200).json({
      total_co2_saved_kg: totalCo2,
      equivalent_trees: totalCo2 / 21.0,
      equivalent_car_km: totalCo2 / 0.12,
      avg_screen_time_hours: avgScreenTime,
      total_sessions_reported: txs?.length || 0,
      recent_telemetry: txs || [],
    });
  })
);

/**
 * POST /api/v1/mobile-bridge/buy-miner
 * Purchase a Carbon Hashrate Miner (Yield generator)
 */
router.post(
  '/buy-miner',
  asyncHandler(async (req: Request, res: Response) => {
    const { miner_type = 'basic', price_usd = 15.0 } = req.body || {};
    const userId = req.user!.id;

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    const { data: creds, error: credError } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('organization_id', org.id)
      .single();

    if (credError || !creds) {
      res
        .status(404)
        .json({ error: 'CREDENTIALS_NOT_FOUND', message: 'Carbon credentials not initialized' });
      return;
    }

    const currentMetadata = creds.metadata || {};
    const activeMiners = currentMetadata.active_miners || [];

    const newMiner = {
      id: `MINER-${randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase()}`,
      type: miner_type,
      purchased_at: new Date().toISOString(),
      price_usd,
      hashrate_th: miner_type === 'premium' ? 5.0 : 1.0,
      total_yield_co2_kg: 0.0,
      last_yield_payout: new Date().toISOString(),
    };

    activeMiners.push(newMiner);
    currentMetadata.active_miners = activeMiners;

    const { error: updateError } = await supabaseAdmin
      .from('carbon_credentials')
      .update({
        metadata: currentMetadata,
      })
      .eq('id', creds.id);

    if (updateError) {
      logger.error('[MobileBridge] Failed to save miner metadata:', updateError);
      res.status(500).json({ error: 'DB_ERROR', message: updateError.message });
      return;
    }

    res.status(201).json({
      success: true,
      message: 'Carbon Hashrate Miner activated successfully!',
      miner: newMiner,
    });
  })
);

/**
 * GET /api/v1/mobile-bridge/miner-status
 * Fetch yield progress and update payout dynamically
 */
router.get(
  '/miner-status',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    const { data: creds, error: credError } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('organization_id', org.id)
      .single();

    if (credError || !creds) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Carbon credentials not found' });
      return;
    }

    const metadata = creds.metadata || {};
    const activeMiners = metadata.active_miners || [];

    const now = new Date();
    let totalUpdatedYield = 0;
    let payoutTriggered = false;

    const updatedMiners = activeMiners.map((miner: any) => {
      const lastPayout = new Date(miner.last_yield_payout || miner.purchased_at);
      const secondsElapsed = (now.getTime() - lastPayout.getTime()) / 1000;

      if (secondsElapsed > 10) {
        const yieldRate = 0.0001;
        const earned = secondsElapsed * yieldRate * (miner.hashrate_th || 1.0);

        miner.total_yield_co2_kg = (miner.total_yield_co2_kg || 0.0) + earned;
        miner.last_yield_payout = now.toISOString();
        totalUpdatedYield += earned;
        payoutTriggered = true;
      }
      return miner;
    });

    if (payoutTriggered) {
      metadata.active_miners = updatedMiners;
      await supabaseAdmin
        .from('carbon_credentials')
        .update({
          metadata,
          co2_avoided_kg: (creds.co2_avoided_kg || 0) + totalUpdatedYield,
        })
        .eq('id', creds.id);
    }

    res.status(200).json({
      active_miners_count: updatedMiners.length,
      miners: updatedMiners,
      total_simulated_yield_kg: updatedMiners.reduce(
        (sum: number, m: any) => sum + m.total_yield_co2_kg,
        0
      ),
    });
  })
);

export default router;

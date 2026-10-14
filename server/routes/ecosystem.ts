/**
 * ByeBut Backend - Ecosystem Fusion API Routes
 *
 * Ecosystem fusion endpoints: Digital Wellbeing + Energy Savings + Carbon Marketplace + $BYE Token
 * All routes require authentication.
 *
 * Endpoints:
 *   POST   /api/v1/ecosystem/inactive-reward    - Process inactive period reward
 *   GET    /api/v1/ecosystem/impact/:user_id     - Get user ecosystem impact
 *   POST   /api/v1/ecosystem/sync-rewards        - Sync accumulated rewards
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuthDevBypass } from '../middleware/auth.js';
import { logger } from '../services/logger.js';

const router = express.Router();

router.use(requireAuthDevBypass);

/**
 * POST /api/v1/ecosystem/inactive-reward
 * Process inactive period reward from device agent
 * Calculates: 30 seconds inactivity = 0.00005 $BYE
 */
router.post('/inactive-reward', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { device_id, action_type, inactive_seconds, reward_bye, timestamp } = req.body;

    // Validate input
    if (!device_id || !action_type || !inactive_seconds || !reward_bye) {
      res
        .status(400)
        .json({
          error: 'MISSING_FIELDS',
          message: 'device_id, action_type, inactive_seconds, and reward_bye are required',
        });
      return;
    }

    if (action_type !== 'inactive_period') {
      res
        .status(400)
        .json({
          error: 'INVALID_ACTION_TYPE',
          message: 'Only inactive_period action type is supported',
        });
      return;
    }

    // Validate reward calculation (30 seconds = 0.00001 $BYE - CONSERVATIVE)
    const expected_reward = (inactive_seconds / 30) * 0.00001;
    const tolerance = 0.000001; // Small tolerance for floating point
    if (Math.abs(reward_bye - expected_reward) > tolerance) {
      logger.warn(`[Ecosystem] Reward mismatch: expected ${expected_reward}, got ${reward_bye}`);
    }

    // Insert into bye_token_transactions
    const { data: transaction, error: txError } = await supabaseAdmin
      .from('bye_token_transactions')
      .insert({
        user_id: userId,
        amount_bye: reward_bye,
        reason: 'wellness_achievement',
        reference_id: device_id,
        created_at: timestamp || new Date().toISOString(),
      })
      .select()
      .single();

    if (txError) {
      console.error('[Ecosystem] Transaction error:', txError);
      res.status(400).json({ error: 'TRANSACTION_FAILED', message: txError.message });
      return;
    }

    // Create revenue entry with USD conversion
    const { data: revenue, error: revenueError } = await supabaseAdmin.rpc(
      'create_bye_revenue_entry',
      {
        p_transaction_id: transaction.id,
        p_user_id: userId,
        p_amount_bye: reward_bye,
      }
    );

    if (revenueError) {
      console.error('[Ecosystem] Revenue error:', revenueError);
      // Non-fatal: log but continue
    }

    logger.info(
      `[Ecosystem] Inactive reward: ${reward_bye} $BYE for ${inactive_seconds}s inactivity (user: ${userId})`
    );

    res.status(200).json({
      success: true,
      transaction_id: transaction.id,
      reward_bye: reward_bye,
      revenue_usd: revenue?.amount_usd || 0,
      message: 'Inactive reward processed successfully',
    });
  } catch (error) {
    console.error('[Ecosystem] Inactive reward error:', error);
    logger.error('Ecosystem inactive reward failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to process inactive reward' });
  }
});

/**
 * GET /api/v1/ecosystem/impact/:user_id
 * Get user's total ecosystem impact (admin only)
 */
router.get('/impact/:user_id', async (req: Request, res: Response) => {
  try {
    const requestingUserId = req.user!.id;
    const targetUserId = req.params.user_id;

    // Only allow users to see their own impact or admins to see all
    if (requestingUserId !== targetUserId) {
      // Check if admin (simplified - in production, use proper RBAC)
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('role')
        .eq('id', requestingUserId)
        .single();

      if (!profile || profile.role !== 'admin') {
        res.status(403).json({ error: 'FORBIDDEN', message: 'You can only view your own impact' });
        return;
      }
    }

    // Get $BYE revenue
    const { data: revenue } = await supabaseAdmin.rpc('get_user_bye_revenue', {
      p_user_id: targetUserId,
    });

    // Get carbon credentials
    const { data: carbon } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('owner_user_id', targetUserId)
      .single();

    res.status(200).json({
      user_id: targetUserId,
      bye_revenue: revenue || { total_bye: 0, total_usd: 0, transaction_count: 0 },
      carbon_credentials: carbon || null,
    });
  } catch (error) {
    console.error('[Ecosystem] Impact error:', error);
    logger.error('Ecosystem impact query failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get ecosystem impact' });
  }
});

/**
 * POST /api/v1/ecosystem/sync-rewards
 * Sync accumulated rewards from device agent (batch)
 */
router.post('/sync-rewards', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { rewards } = req.body; // Array of reward objects

    if (!Array.isArray(rewards) || rewards.length === 0) {
      res
        .status(400)
        .json({ error: 'INVALID_INPUT', message: 'rewards must be a non-empty array' });
      return;
    }

    // Process each reward
    const results = [];
    for (const reward of rewards) {
      const { device_id, inactive_seconds, reward_bye, timestamp } = reward;

      const { data: transaction, error: txError } = await supabaseAdmin
        .from('bye_token_transactions')
        .insert({
          user_id: userId,
          amount_bye: reward_bye,
          reason: 'wellness_achievement',
          reference_id: device_id,
          created_at: timestamp || new Date().toISOString(),
        })
        .select()
        .single();

      if (txError) {
        results.push({ success: false, error: txError.message });
        continue;
      }

      // Create revenue entry
      await supabaseAdmin.rpc('create_bye_revenue_entry', {
        p_transaction_id: transaction.id,
        p_user_id: userId,
        p_amount_bye: reward_bye,
      });

      results.push({ success: true, transaction_id: transaction.id });
    }

    const successCount = results.filter((r) => r.success).length;

    logger.info(
      `[Ecosystem] Batch sync: ${successCount}/${rewards.length} rewards processed (user: ${userId})`
    );

    res.status(200).json({
      success: true,
      processed: successCount,
      total: rewards.length,
      results,
    });
  } catch (error) {
    console.error('[Ecosystem] Sync rewards error:', error);
    logger.error('Ecosystem sync rewards failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to sync rewards' });
  }
});

export default router;

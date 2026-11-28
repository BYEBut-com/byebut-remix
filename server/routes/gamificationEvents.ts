/**
 * ByeBut Backend - Gamification Events Routes
 *
 * Endpoints for receiving gamification events from Device Agent
 * Processes events like screen time compliance, curfew compliance, positive behavior
 * Generates XP/coins based on configurable rules
 *
 * Endpoints:
 *   POST /api/gamification/events - Receive gamification event from device agent
 *   GET /api/gamification/rules - Get current gamification rules
 *   GET /api/gamification/leaderboard - Get family leaderboard
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import { asyncHandler, BadRequestError, NotFoundError } from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// ─── Types ──────────────────────────────────────────────────────────────────

interface GamificationEvent {
  device_id: string;
  event_type:
    | 'screen_time_respected'
    | 'curfew_complied'
    | 'healthy_break_taken'
    | 'content_filtered'
    | 'positive_behavior'
    | 'co2_milestone'
    | 'carbon_hashrate_yield'
    | 'disconnection_streak';
  timestamp: string;
  data?: Record<string, any>;
}

interface GamificationRule {
  event_type: string;
  xp_reward: number;
  coins_reward: number;
  description: string;
  cooldown_minutes: number;
}

// ─── Gamification Rules Configuration ───────────────────────────────────────

const GAMIFICATION_RULES: Record<string, GamificationRule> = {
  screen_time_respected: {
    event_type: 'screen_time_respected',
    xp_reward: 10,
    coins_reward: 5,
    description: 'Screen time limit respected for the day',
    cooldown_minutes: 1440, // 24 hours
  },
  curfew_complied: {
    event_type: 'curfew_complied',
    xp_reward: 15,
    coins_reward: 8,
    description: 'Curfew time respected - device disconnected before curfew',
    cooldown_minutes: 1440, // 24 hours
  },
  healthy_break_taken: {
    event_type: 'healthy_break_taken',
    xp_reward: 5,
    coins_reward: 2,
    description: 'Healthy break taken from screen time',
    cooldown_minutes: 60, // 1 hour
  },
  content_filtered: {
    event_type: 'content_filtered',
    xp_reward: 3,
    coins_reward: 1,
    description: 'Inappropriate content blocked successfully',
    cooldown_minutes: 30, // 30 minutes
  },
  positive_behavior: {
    event_type: 'positive_behavior',
    xp_reward: 20,
    coins_reward: 10,
    description: 'Positive behavior detected by parents',
    cooldown_minutes: 480, // 8 hours
  },
  // 🌍 CARBON HASHRATE & CO₂ MILESTONES
  co2_milestone: {
    event_type: 'co2_milestone',
    xp_reward: 50,
    coins_reward: 25,
    description: '🌍 Carbon Milestone Achieved! (1kg CO₂ saved)',
    cooldown_minutes: 0, // No cooldown - based on actual CO₂ saved
  },
  carbon_hashrate_yield: {
    event_type: 'carbon_hashrate_yield',
    xp_reward: 8,
    coins_reward: 4,
    description: '⛏️ Daily Carbon Hashrate Yield Collected',
    cooldown_minutes: 1440, // 24 hours
  },
  disconnection_streak: {
    event_type: 'disconnection_streak',
    xp_reward: 30,
    coins_reward: 15,
    description: '🔥 Disconnection Streak - 7 days of healthy usage!',
    cooldown_minutes: 10080, // 7 days
  },
};

// ─── Helper Functions ───────────────────────────────────────────────────────

/**
 * Check if event is within cooldown period for a device
 */
async function isEventInCooldown(deviceId: string, eventType: string): Promise<boolean> {
  const cooldownMinutes = GAMIFICATION_RULES[eventType]?.cooldown_minutes || 60;
  const cooldownStart = new Date(Date.now() - cooldownMinutes * 60 * 1000).toISOString();

  const { data, error } = await supabaseAdmin
    .from('xp_transactions')
    .select('id')
    .eq('reference_type', 'gamification_event')
    .eq('category', eventType)
    .gte('created_at', cooldownStart)
    .limit(1);

  if (error) {
    logger.error('[GamificationEvents] Cooldown check failed:', error);
    return false; // Allow event if check fails
  }

  return data && data.length > 0;
}

/**
 * Add XP and coins to user account
 */
async function addGamificationReward(
  userId: string,
  xp: number,
  coins: number,
  eventType: string,
  deviceId: string,
  description: string
): Promise<void> {
  // Get current family state
  const { data: state, error: stateError } = await supabaseAdmin
    .from('family_state')
    .select('family_xp, kid_coins')
    .eq('user_id', userId)
    .single();

  if (stateError || !state) {
    // Create family state if it doesn't exist
    const { error: createError } = await supabaseAdmin.from('family_state').insert({
      user_id: userId,
      family_xp: xp,
      kid_coins: coins,
    });

    if (createError) {
      throw new Error(`Failed to create family state: ${createError.message}`);
    }
  } else {
    // Update existing state
    const newXp = state.family_xp + xp;
    const newCoins = state.kid_coins + coins;

    const { error: updateError } = await supabaseAdmin
      .from('family_state')
      .update({
        family_xp: newXp,
        kid_coins: newCoins,
      })
      .eq('user_id', userId);

    if (updateError) {
      throw new Error(`Failed to update family state: ${updateError.message}`);
    }

    // Record XP transaction
    if (xp > 0) {
      await supabaseAdmin.from('xp_transactions').insert({
        user_id: userId,
        amount: xp,
        balance_after: newXp,
        reason: description,
        category: eventType,
        reference_type: 'gamification_event',
        reference_id: deviceId,
      });
    }

    // Record coins transaction
    if (coins > 0) {
      await supabaseAdmin.from('xp_transactions').insert({
        user_id: userId,
        amount: coins,
        balance_after: newCoins,
        reason: description,
        category: 'coins_earned',
        reference_type: 'gamification_event',
        reference_id: deviceId,
      });
    }
  }
}

/**
 * Get user ID from device ID
 */
async function getUserIdFromDevice(deviceId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from('child_devices')
    .select('parent_user_id')
    .eq('device_id', deviceId)
    .single();

  if (error || !data) {
    return null;
  }

  return data.parent_user_id;
}

// ─── Routes ─────────────────────────────────────────────────────────────────

/**
 * POST /api/gamification/events
 * Receive gamification event from device agent
 */
router.post(
  '/events',
  requireDeviceAuth,
  validateBody([
    rules.string('device_id', true),
    rules.enum(
      'event_type',
      [
        'screen_time_respected',
        'curfew_complied',
        'healthy_break_taken',
        'content_filtered',
        'positive_behavior',
        'co2_milestone',
        'carbon_hashrate_yield',
        'disconnection_streak',
      ],
      true
    ),
    rules.string('timestamp', true),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { device_id, event_type, timestamp, data } = req.body as GamificationEvent;

    logger.info('[GamificationEvents] Received event', {
      device_id,
      event_type,
      timestamp,
    });

    // Validate event type
    const rule = GAMIFICATION_RULES[event_type];
    if (!rule) {
      throw new BadRequestError(`Unknown event type: ${event_type}`);
    }

    // Get user ID from device
    const userId = await getUserIdFromDevice(device_id);
    if (!userId) {
      throw new NotFoundError('Device not found or not linked to user');
    }

    // Check cooldown
    const inCooldown = await isEventInCooldown(device_id, event_type);
    if (inCooldown) {
      logger.info('[GamificationEvents] Event in cooldown, skipping reward', {
        device_id,
        event_type,
      });

      return res.json({
        success: true,
        message: 'Event received but reward skipped due to cooldown',
        reward_applied: false,
        cooldown_active: true,
      });
    }

    // Apply reward
    try {
      await addGamificationReward(
        userId,
        rule.xp_reward,
        rule.coins_reward,
        event_type,
        device_id,
        rule.description
      );

      logger.info('[GamificationEvents] Reward applied successfully', {
        device_id,
        event_type,
        xp_reward: rule.xp_reward,
        coins_reward: rule.coins_reward,
      });

      res.json({
        success: true,
        message: 'Gamification event processed and reward applied',
        reward_applied: true,
        xp_rewarded: rule.xp_reward,
        coins_rewarded: rule.coins_reward,
        rule: rule.description,
      });
    } catch (error) {
      logger.error('[GamificationEvents] Failed to apply reward:', error);

      throw new BadRequestError('Failed to apply gamification reward');
    }

    return;
  })
);

/**
 * GET /api/gamification/rules
 * Get current gamification rules (public endpoint)
 */
router.get(
  '/rules',
  asyncHandler(async (req: Request, res: Response) => {
    res.json({
      rules: GAMIFICATION_RULES,
    });
  })
);

/**
 * GET /api/gamification/leaderboard
 * Get family leaderboard (requires auth)
 */
router.get(
  '/leaderboard',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { data, error } = await supabaseAdmin
      .from('family_state')
      .select('user_id, family_xp, kid_coins')
      .order('family_xp', { ascending: false })
      .limit(10);

    if (error) {
      throw new BadRequestError('Failed to fetch leaderboard');
    }

    // Get user profiles for leaderboard
    const userIds = data?.map((item) => item.user_id) || [];
    const { data: profiles, error: profilesError } = await supabaseAdmin
      .from('profiles')
      .select('id, display_name, avatar_url')
      .in('id', userIds);

    if (profilesError) {
      throw new BadRequestError('Failed to fetch user profiles');
    }

    // Combine data
    const leaderboard =
      data?.map((state) => {
        const profile = profiles?.find((p) => p.id === state.user_id);
        return {
          user_id: state.user_id,
          display_name: profile?.display_name || 'Anonymous',
          avatar_url: profile?.avatar_url,
          family_xp: state.family_xp,
          kid_coins: state.kid_coins,
        };
      }) || [];

    res.json({
      leaderboard,
    });
  })
);

/**
 * GET /api/gamification/xp-history?days=30
 * Serie diaria REAL de XP ganada por el usuario (excluye coins).
 * Dos writers conviven en xp_transactions: simulatorService usa
 * transaction_type ('xp_earned'|'coins_earned'|'coins_spent') y
 * gamificationEvents usa category (event_type | 'coins_earned').
 * Se filtra en JS para cubrir ambos esquemas.
 */
router.get(
  '/xp-history',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const days = Math.min(90, Math.max(1, parseInt(req.query.days as string) || 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabaseAdmin
      .from('xp_transactions')
      .select('amount, transaction_type, category, created_at')
      .eq('user_id', req.user!.id)
      .gte('created_at', since)
      .order('created_at', { ascending: true });

    if (error) {
      throw new BadRequestError('Failed to fetch xp history');
    }

    const isCoins = (r: { transaction_type?: string | null; category?: string | null }) =>
      r.transaction_type === 'coins_earned' ||
      r.transaction_type === 'coins_spent' ||
      r.category === 'coins_earned';

    const byDay = new Map<string, number>();
    for (const r of data || []) {
      const amount = Number((r as { amount?: number | string }).amount ?? 0);
      if (!Number.isFinite(amount) || amount <= 0 || isCoins(r as never)) continue;
      const day = String((r as { created_at: string }).created_at).slice(0, 10);
      byDay.set(day, (byDay.get(day) ?? 0) + amount);
    }

    // Buckets completos: días sin eventos reportan 0 (historia honesta).
    const series: { date: string; xp: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      series.push({ date: key, xp: byDay.get(key) ?? 0 });
    }

    res.json({ days, series });
  })
);

/**
 * GET /api/gamification/device/:deviceId
 * Datos de gamificación de un dispositivo hijo del usuario autenticado.
 * Devuelve el device, el family_state del padre y los eventos de
 * gamificación recientes del dispositivo (xp_transactions con
 * reference_id = device_id). 404 si el device no existe o no es del user.
 * Consumido por gamificationApi.getDeviceData (landing-next/src/lib/api.ts).
 */
router.get(
  '/device/:deviceId',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const deviceId = String(req.params.deviceId);
    const userId = req.user!.id;

    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('device_id, device_name, parent_user_id, status, last_heartbeat')
      .eq('device_id', deviceId)
      .maybeSingle();

    if (deviceError) {
      throw new BadRequestError('Failed to fetch device');
    }
    if (!device || (device as any).parent_user_id !== userId) {
      throw new NotFoundError('Device not found');
    }

    const [stateRes, eventsRes] = await Promise.all([
      supabaseAdmin
        .from('family_state')
        .select('family_xp, kid_coins, updated_at')
        .eq('user_id', userId)
        .maybeSingle(),
      supabaseAdmin
        .from('xp_transactions')
        .select('amount, reason, category, created_at')
        .eq('user_id', userId)
        .eq('reference_id', deviceId)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    res.json({
      data: {
        device,
        family_state: stateRes.data ?? null,
        recent_events: eventsRes.data ?? [],
      },
    });
  })
);

export default router;

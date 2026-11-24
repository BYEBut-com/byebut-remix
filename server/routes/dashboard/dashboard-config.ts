/**
 * Dashboard Configuration Routes
 *
 * Endpoints for dashboard config, widgets, and stats.
 *
 * Task: 2.9 Implement dashboard config endpoint
 * Task: 2.11 Implement dashboard stats endpoint
 */

import { Router } from 'express';
import { logger } from '../../services/logger';
import { supabaseAdmin } from '../../lib/supabase-server';
import { cacheGet, cacheSet, cacheDelete } from '../../lib/redis';
import type { AuthenticatedRequest } from '../../middleware/auth';

const router = Router();

router.use(async (req, res, next) => {
  const accountIdInput = req.method === 'PUT' ? req.body?.account_id : req.query.account_id;

  if (accountIdInput === undefined || accountIdInput === null || accountIdInput === '') {
    next();
    return;
  }
  if (typeof accountIdInput !== 'string') {
    res.status(400).json({ error: 'Bad Request', message: 'account_id must be a string' });
    return;
  }
  const accountId = accountIdInput;

  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized', message: 'User not authenticated' });
    return;
  }

  try {
    const { data: membership, error } = await supabaseAdmin
      .from('account_members')
      .select('account_id')
      .eq('account_id', accountId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();

    if (error) {
      logger.error('Dashboard account access check failed:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to verify account access',
      });
      return;
    }

    if (!membership) {
      logger.warn(`User ${userId} does not have access to account ${accountId}`);
      res.status(403).json({
        error: 'Forbidden',
        message: 'You do not have access to this account',
      });
      return;
    }

    (req as AuthenticatedRequest).accountId = accountId;
    next();
  } catch (error) {
    logger.error('Dashboard account access check failed:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to verify account access',
    });
  }
});

// ============================================
// GET DASHBOARD CONFIG
// ============================================

/**
 * GET /api/dashboard/config?account_id=:id
 *
 * Returns:
 * - account info (id, account_type, subscription_tier)
 * - active members list
 * - widget layout (default layout from DB, or empty)
 * - features enabled for the subscription tier
 *
 * Cache: Redis key byebut:dashboard:config:{accountId}, TTL 15 min (900 s)
 */
router.get('/', async (req, res) => {
  try {
    const accountId = req.query.account_id as string;

    if (!accountId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id query param is required',
      });
    }

    logger.debug(`Getting dashboard config for account=${accountId}`);

    // 1. Check Redis cache
    const cacheKey = `byebut:dashboard:config:${accountId}`;
    const cached = await cacheGet(cacheKey).catch(() => null);
    if (cached) return res.status(200).json(JSON.parse(cached as string));

    // 2. Query account
    const { data: account, error: accountError } = await supabaseAdmin
      .from('accounts')
      .select('id, account_type, subscription_tier, created_at')
      .eq('id', accountId)
      .single();

    if (accountError || !account) {
      logger.warn(`Account not found: ${accountId} — ${accountError?.message ?? 'no data'}`);
      return res.status(404).json({ error: 'Not Found', message: 'Account not found' });
    }

    // 3. Query active members
    const { data: members } = await supabaseAdmin
      .from('account_members')
      .select('id, user_id, member_role, status')
      .eq('account_id', accountId)
      .eq('status', 'active');

    // 4. Query default widget layout
    const { data: widgetLayout } = await supabaseAdmin
      .from('widget_layouts')
      .select('widgets, layout_name')
      .eq('account_id', accountId)
      .eq('is_default', true)
      .maybeSingle();

    // 5. Features per subscription tier
    const TIER_FEATURES: Record<string, string[]> = {
      free: ['basic_monitoring', 'qr_onboarding'],
      basic: ['basic_monitoring', 'qr_onboarding', 'pin_onboarding', 'carbon_tracking'],
      premium: [
        'basic_monitoring',
        'qr_onboarding',
        'pin_onboarding',
        'carbon_tracking',
        'nft_marketplace',
        'challenges',
        'analytics',
      ],
      enterprise: [
        'basic_monitoring',
        'qr_onboarding',
        'pin_onboarding',
        'carbon_tracking',
        'nft_marketplace',
        'challenges',
        'analytics',
        'custom_widgets',
        'api_access',
      ],
    };

    // 6. Build response
    const config = {
      account: {
        id: account.id,
        account_type: account.account_type,
        subscription_tier: account.subscription_tier,
      },
      members: members ?? [],
      widgets: widgetLayout?.widgets ?? [],
      features: TIER_FEATURES[account.subscription_tier as string] ?? TIER_FEATURES.free,
    };

    // 7. Cache for 15 minutes
    await cacheSet(cacheKey, JSON.stringify(config), 900).catch(() => {});

    return res.status(200).json(config);
  } catch (error) {
    logger.error('Dashboard config fetch failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to get dashboard config',
    });
  }
});

// ============================================
// UPDATE WIDGET LAYOUT
// ============================================

/**
 * PUT /api/dashboard/config/widgets
 *
 * Save widget layout for account.
 *
 * Body:
 * - account_id: UUID
 * - layout: array of widget configs
 *
 * Returns: Updated layout
 */
router.put('/widgets', async (req, res) => {
  try {
    const { account_id, layout } = req.body;

    if (!account_id || !layout) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id and layout are required',
      });
    }

    logger.debug(`Saving widget layout for account=${account_id}`);

    const userId = (req as any).user?.id;

    // Validate layout is an array
    if (!Array.isArray(layout)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'layout must be an array',
      });
    }

    // Upsert widget_layouts (is_default=true for the user's default layout)
    const { data, error } = await supabaseAdmin
      .from('widget_layouts')
      .upsert(
        {
          account_id: account_id,
          created_by_user_id: userId,
          widgets: layout,
          layout_name: 'default',
          is_default: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'account_id,layout_name' }
      )
      .select()
      .single();

    if (error) {
      logger.error('Widget layout upsert failed:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to save widget layout',
      });
    }

    // Invalidate config cache so next GET /config returns fresh layout
    await cacheDelete(`byebut:dashboard:config:${account_id}`).catch(() => {});

    return res.status(200).json({
      layout: data.widgets,
      message: 'Widget layout saved',
    });
  } catch (error) {
    logger.error('Widget layout save failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to save widget layout',
    });
  }
});

// ============================================
// GET DASHBOARD STATS
// ============================================

/**
 * GET /api/dashboard/stats?account_id=:id
 *
 * Returns aggregated statistics:
 * - device counts (total, online, offline)
 * - screen time (placeholder until telemetry is wired up)
 * - carbon savings (weekly and monthly from carbon_stats)
 * - eco points balance (latest transaction balance)
 *
 * Cache: Redis key byebut:dashboard:stats:{accountId}, TTL 5 min (300 s)
 */
router.get('/stats', async (req, res) => {
  try {
    const accountId = req.query.account_id as string;

    if (!accountId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id query param is required',
      });
    }

    logger.debug(`Getting dashboard stats for account=${accountId}`);

    // 1. Check Redis cache
    const cacheKey = `byebut:dashboard:stats:${accountId}`;
    const cached = await cacheGet(cacheKey).catch(() => null);
    if (cached) return res.status(200).json(JSON.parse(cached as string));

    // 2. Device counts
    const { data: devices } = await supabaseAdmin
      .from('devices_unified')
      .select('status')
      .eq('account_id', accountId);

    const total = devices?.length ?? 0;
    const online = devices?.filter((d: { status: string }) => d.status === 'online').length ?? 0;

    // Miembros activos de la cuenta → user_ids para agregados user-keyed.
    // (screen_time_logs y carbon_logs son user_id-keyed; carbon_stats no
    // tiene account_id/period_type en el schema real — drift histórico.)
    const { data: acctMembers } = await supabaseAdmin
      .from('account_members')
      .select('user_id')
      .eq('account_id', accountId)
      .eq('status', 'active');
    const memberUserIds = (acctMembers || []).map((m: any) => m.user_id).filter(Boolean);

    // 3-4. Carbon real: carbon_logs.co2_grams de los user_ids de la cuenta —
    // últimos 7 y 30 días (antes consultaba carbon_stats.account_id/
    // period_type, columnas que no existen → endpoint 500).
    let weekKg = 0;
    let monthKg = 0;
    if (memberUserIds.length > 0) {
      try {
        const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString();
        const weekAgoTs = new Date(Date.now() - 7 * 864e5).toISOString();
        const { data: clRows, error: clError } = await supabaseAdmin
          .from('carbon_logs')
          .select('co2_grams, created_at')
          .in('user_id', memberUserIds)
          .gte('created_at', monthAgo);
        if (clError) throw clError;
        const rows = clRows || [];
        monthKg = rows.reduce((acc: number, r: any) => acc + (r.co2_grams || 0) / 1000, 0);
        weekKg = rows
          .filter((r: any) => r.created_at >= weekAgoTs)
          .reduce((acc: number, r: any) => acc + (r.co2_grams || 0) / 1000, 0);
      } catch (err) {
        logger.warn('carbon_logs aggregation failed (non-fatal):', {
          accountId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // 4b. Screen time real: screen_time_logs es user_id-keyed → agregar
    // minutos de hoy y promedio diario de los últimos 7 días para los
    // user_ids activos de la cuenta.
    let todayMinutes = 0;
    let weeklyAverageMinutes = 0;
    try {
      if (memberUserIds.length > 0) {
        const today = new Date().toISOString().slice(0, 10);
        const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
        const { data: stRows, error: stError } = await supabaseAdmin
          .from('screen_time_logs')
          .select('date, minutes')
          .in('user_id', memberUserIds)
          .gte('date', weekAgo)
          .lte('date', today);
        if (stError) throw stError;
        const rows = stRows || [];
        todayMinutes = rows
          .filter((r: any) => r.date === today)
          .reduce((acc: number, r: any) => acc + (r.minutes || 0), 0);
        const daysWithData = new Set(rows.map((r: any) => r.date)).size;
        const totalMinutes = rows.reduce((acc: number, r: any) => acc + (r.minutes || 0), 0);
        weeklyAverageMinutes = daysWithData > 0 ? Math.round(totalMinutes / daysWithData) : 0;
      }
    } catch (err) {
      logger.warn('screen_time aggregation failed (non-fatal):', {
        accountId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // 5. Eco points — latest balance
    const { data: ecoPointsRow } = await supabaseAdmin
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    // 6. Build response
    const stats = {
      devices: { total, online, offline: total - online },
      screenTime: { todayMinutes, weeklyAverageMinutes },
      carbon: {
        weekKg: Math.round(weekKg * 1000) / 1000,
        monthKg: Math.round(monthKg * 1000) / 1000,
      },
      ecoPoints: {
        balance: (ecoPointsRow as { balance_after: number } | null)?.balance_after ?? 0,
        rank: null,
      },
    };

    // 7. Cache for 5 minutes
    await cacheSet(cacheKey, JSON.stringify(stats), 300).catch(() => {});

    return res.status(200).json(stats);
  } catch (error) {
    logger.error('Dashboard stats fetch failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to get dashboard stats',
    });
  }
});

export default router;

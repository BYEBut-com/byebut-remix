/**
 * ByeBut Backend - Ecosystem Fusion API Routes (Fase 4 - Single Source of Truth)
 *
 * Ecosystem fusion endpoints: Digital Wellbeing + Energy Savings + Carbon Marketplace + $BYE Token
 * All routes require authentication.
 *
 * ARCHITECTURE CHANGE (Fase 4):
 * - Express acts as proxy to Rust sidecar for all fusion operations
 * - Supabase provides persistence layer for additional analytics
 * - Removed: /inactive-reward (absorbed into /fusion/action)
 * - Removed: /sync-rewards (replaced with /fusion/batch)
 *
 * Endpoints (Proxy to Rust):
 *   POST   /api/v1/ecosystem/fusion/action          - Execute single fusion action
 *   POST   /api/v1/ecosystem/fusion/batch          - Execute batch fusion actions
 *   GET    /api/v1/ecosystem/fusion/result/:id     - Get fusion result by ID
 *   GET    /api/v1/ecosystem/fusion/impact/:user_id - Get user ecosystem impact (Rust + Supabase)
 *   POST   /api/v1/ecosystem/fusion/admin/price     - Update $BYE price (admin only)
 *   GET    /api/v1/ecosystem/fusion/metrics        - Get fusion engine metrics
 *   POST   /api/v1/ecosystem/fusion/tune           - Auto-tune fusion parameters
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuthDevBypass } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import Queue from 'bull';

// Redis connection for Bull queue (fallback to in-memory if Redis not available)
let ecosystemQueue: Queue.Queue | null = null;
try {
  ecosystemQueue = new Queue(
    'ecosystem-fusion',
    process.env.REDIS_URL || 'redis://localhost:6379',
    {
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    }
  );
  logger.info('[Ecosystem] Bull queue initialized with Redis');
} catch (error) {
  logger.warn('[Ecosystem] Redis not available, queue disabled (fallback to direct processing)');
}

// Latency telemetry for BICC predictor
const actionLatencyMetrics: Map<string, number[]> = new Map();

const router = express.Router();

// Timeouts for Rust proxy calls
const RUST_TIMEOUT = 5000; // 5s default for single actions
const BATCH_TIMEOUT = 10000; // 10s for batch operations
const METRICS_TIMEOUT = 3000; // 3s for metrics queries

// Rust sidecar URL (adjust based on deployment)
const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';

router.use(requireAuthDevBypass);

/**
 * Helper: Proxy request to Rust sidecar with timeout
 */
async function proxyToRust(
  path: string,
  method: 'GET' | 'POST',
  body?: any,
  timeout: number = RUST_TIMEOUT
): Promise<any> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const url = `${RUST_SIDECAR_URL}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Rust proxy error: ${response.status} - ${errorText}`);
    }

    return await response.json();
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`Rust proxy timeout after ${timeout}ms`);
    }
    throw error;
  }
}

/**
 * POST /api/v1/ecosystem/fusion/action
 * Execute single fusion action (proxies to Rust)
 * Replaces legacy /inactive-reward endpoint
 */
router.post('/fusion/action', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { device_id, action_type, inactive_seconds, timestamp } = req.body;

    // Validate input
    if (!device_id || !action_type) {
      res.status(400).json({
        error: 'MISSING_FIELDS',
        message: 'device_id and action_type are required',
      });
      return;
    }

    // Proxy to Rust
    const rustResponse = await proxyToRust(
      '/api/v1/ecosystem/fusion/action',
      'POST',
      {
        user_id: userId,
        device_id,
        action_type,
        inactive_seconds,
        timestamp,
      },
      RUST_TIMEOUT
    );

    logger.info(
      `[Ecosystem] Fusion action executed: ${action_type} for user ${userId} (Rust: ${rustResponse.success})`
    );

    res.status(200).json(rustResponse);
  } catch (error) {
    console.error('[Ecosystem] Fusion action error:', error);
    logger.error('Ecosystem fusion action failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to execute fusion action',
    });
  }
});

/**
 * POST /api/v1/ecosystem/fusion/batch
 * Execute batch fusion actions (proxies to Rust)
 * Replaces legacy /sync-rewards endpoint
 */
router.post('/fusion/batch', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { actions } = req.body; // Array of action objects

    if (!Array.isArray(actions) || actions.length === 0) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'actions must be a non-empty array',
      });
      return;
    }

    // Proxy to Rust with longer timeout for batch
    const rustResponse = await proxyToRust(
      '/api/v1/ecosystem/fusion/batch',
      'POST',
      {
        user_id: userId,
        actions,
      },
      BATCH_TIMEOUT
    );

    logger.info(
      `[Ecosystem] Batch fusion executed: ${actions.length} actions for user ${userId} (Rust: ${rustResponse.success})`
    );

    res.status(200).json(rustResponse);
  } catch (error) {
    console.error('[Ecosystem] Batch fusion error:', error);
    logger.error('Ecosystem batch fusion failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to execute batch fusion',
    });
  }
});

/**
 * GET /api/v1/ecosystem/fusion/result/:id
 * Get fusion result by ID (proxies to Rust)
 */
router.get('/fusion/result/:id', async (req: Request, res: Response) => {
  try {
    const resultId = req.params.id;

    // Proxy to Rust
    const rustResponse = await proxyToRust(
      `/api/v1/ecosystem/fusion/result/${resultId}`,
      'GET',
      undefined,
      RUST_TIMEOUT
    );

    res.status(200).json(rustResponse);
  } catch (error) {
    console.error('[Ecosystem] Fusion result error:', error);
    logger.error('Ecosystem fusion result query failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to get fusion result',
    });
  }
});

/**
 * GET /api/v1/ecosystem/fusion/impact/:user_id
 * Get user ecosystem impact (Rust + Supabase hybrid)
 * Proxy to Rust for calculation, augment with Supabase data
 */
router.get('/fusion/impact/:user_id', async (req: Request, res: Response) => {
  try {
    const requestingUserId = req.user!.id;
    const targetUserId = req.params.user_id;

    // Only allow users to see their own impact or admins to see all
    if (requestingUserId !== targetUserId) {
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

    // Proxy to Rust for fusion-specific impact metrics
    const rustResponse = await proxyToRust(
      `/api/v1/ecosystem/fusion/impact/${targetUserId}`,
      'GET',
      undefined,
      RUST_TIMEOUT
    );

    // Augment with Supabase data for additional analytics
    const { data: revenue } = await supabaseAdmin.rpc('get_user_bye_revenue', {
      p_user_id: targetUserId,
    });

    const { data: carbon } = await supabaseAdmin
      .from('carbon_credentials')
      .select('*')
      .eq('owner_user_id', targetUserId)
      .single();

    // Merge Rust response with Supabase data
    const mergedResponse = {
      ...rustResponse,
      user_id: targetUserId,
      bye_revenue: revenue || { total_bye: 0, total_usd: 0, transaction_count: 0 },
      carbon_credentials: carbon || null,
    };

    res.status(200).json(mergedResponse);
  } catch (error) {
    console.error('[Ecosystem] Fusion impact error:', error);
    logger.error('Ecosystem fusion impact query failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to get ecosystem impact',
    });
  }
});

/**
 * POST /api/v1/ecosystem/fusion/admin/price
 * Update $BYE price (admin only, proxies to Rust)
 */
router.post('/fusion/admin/price', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // Verify admin role
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single();

    if (!profile || profile.role !== 'admin') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Admin access required' });
      return;
    }

    const { price_usd } = req.body;

    if (typeof price_usd !== 'number' || price_usd <= 0) {
      res.status(400).json({
        error: 'INVALID_PRICE',
        message: 'price_usd must be a positive number',
      });
      return;
    }

    // Proxy to Rust
    const rustResponse = await proxyToRust(
      '/api/v1/ecosystem/fusion/price',
      'POST',
      { price_usd },
      RUST_TIMEOUT
    );

    logger.info(`[Ecosystem] $BYE price updated to $${price_usd} by admin ${userId}`);

    res.status(200).json(rustResponse);
  } catch (error) {
    console.error('[Ecosystem] Price update error:', error);
    logger.error('Ecosystem price update failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update price',
    });
  }
});

/**
 * GET /api/v1/ecosystem/fusion/metrics
 * Get fusion engine metrics (proxies to Rust)
 */
router.get('/fusion/metrics', async (req: Request, res: Response) => {
  try {
    // Proxy to Rust with shorter timeout for metrics
    const rustResponse = await proxyToRust(
      '/api/v1/ecosystem/fusion/metrics',
      'GET',
      undefined,
      METRICS_TIMEOUT
    );

    res.status(200).json(rustResponse);
  } catch (error) {
    console.error('[Ecosystem] Metrics error:', error);
    logger.error('Ecosystem metrics query failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to get metrics',
    });
  }
});

/**
 * POST /api/v1/ecosystem/fusion/tune
 * Auto-tune fusion parameters (proxies to Rust)
 */
router.post('/fusion/tune', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // Verify admin role
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single();

    if (!profile || profile.role !== 'admin') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Admin access required' });
      return;
    }

    const { parameters } = req.body;

    // Proxy to Rust
    const rustResponse = await proxyToRust(
      '/api/v1/ecosystem/fusion/tune',
      'POST',
      { parameters },
      RUST_TIMEOUT
    );

    logger.info(`[Ecosystem] Fusion parameters tuned by admin ${userId}`);

    res.status(200).json(rustResponse);
  } catch (error) {
    console.error('[Ecosystem] Tune error:', error);
    logger.error('Ecosystem tune failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to tune parameters',
    });
  }
});

/**
 * POST /api/v1/ecosystem/device-action
 * Process sustainable action from device agent (Fase 7 - Real-time Integration)
 * Supports all SustainableAction types: inactive_period, screen_time_reduction,
 * energy_efficiency, carbon_offset, wellness_achievement
 *
 * Uses Bull queue for async processing to avoid blocking
 * Telemetry of latency is recorded for BICC predictor
 */
router.post('/device-action', async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const userId = req.user!.id;
    const { action_type, device_id, value, metadata } = req.body;

    // Validate input
    if (!action_type || !device_id) {
      res.status(400).json({
        error: 'MISSING_FIELDS',
        message: 'action_type and device_id are required',
      });
      return;
    }

    const validActionTypes = [
      'inactive_period',
      'screen_time_reduction',
      'energy_efficiency',
      'carbon_offset',
      'wellness_achievement',
    ];

    if (!validActionTypes.includes(action_type)) {
      res.status(400).json({
        error: 'INVALID_ACTION_TYPE',
        message: `action_type must be one of: ${validActionTypes.join(', ')}`,
      });
      return;
    }

    // Prepare action data
    const actionData = {
      action_type,
      device_id,
      user_id: userId,
      value: value || 0,
      timestamp: new Date().toISOString(),
      metadata: metadata || {},
    };

    // Add to queue if available, otherwise process directly
    if (ecosystemQueue) {
      const job = await ecosystemQueue.add('process-action', actionData);
      logger.info(`[Ecosystem] Action queued: ${action_type} (job ${job.id})`);

      // Record latency telemetry for predictor
      const latency = Date.now() - startTime;
      if (!actionLatencyMetrics.has(action_type)) {
        actionLatencyMetrics.set(action_type, []);
      }
      const metrics = actionLatencyMetrics.get(action_type)!;
      metrics.push(latency);
      if (metrics.length > 100) {
        metrics.shift();
      }

      res.status(202).json({
        success: true,
        message: 'Action queued for processing',
        job_id: job.id,
        action_type,
        queue_latency_ms: latency,
      });
    } else {
      // Fallback: process directly (synchronous)
      logger.warn('[Ecosystem] Queue not available, processing directly');
      await processActionDirectly(actionData);

      const latency = Date.now() - startTime;
      res.status(200).json({
        success: true,
        message: 'Action processed directly (queue unavailable)',
        action_type,
        processing_latency_ms: latency,
      });
    }
  } catch (error) {
    console.error('[Ecosystem] Device action error:', error);
    logger.error('Ecosystem device action failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to process device action',
    });
  }
});

/**
 * Direct action processing (fallback when queue is unavailable)
 */
async function processActionDirectly(actionData: any) {
  const { action_type, device_id, user_id, value, metadata } = actionData;

  // Calculate reward based on action type
  let reward_bye = 0.0;
  let reason = '';

  switch (action_type) {
    case 'inactive_period':
      reward_bye = (value / 30) * 0.00001;
      reason = 'wellness_achievement';
      break;
    case 'screen_time_reduction':
      reward_bye = (value / 300) * 0.00005;
      reason = 'screen_time_reduction';
      break;
    case 'energy_efficiency':
      reward_bye = 0.0001;
      reason = 'energy_conservation';
      break;
    case 'carbon_offset':
      reward_bye = value * 0.001;
      reason = 'carbon_offset';
      break;
    case 'wellness_achievement':
      reward_bye = 0.0005;
      reason = 'wellness_achievement';
      break;
    default:
      logger.warn(`[Ecosystem] Unknown action type: ${action_type}`);
      return;
  }

  // Insert transaction if reward > 0
  if (reward_bye > 0) {
    const { data: transaction, error: txError } = await supabaseAdmin
      .from('bye_token_transactions')
      .insert({
        user_id,
        amount_bye: reward_bye,
        reason,
        reference_id: device_id,
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (txError) {
      throw new Error(`Transaction failed: ${txError.message}`);
    }

    // Create revenue entry
    await supabaseAdmin.rpc('create_bye_revenue_entry', {
      p_transaction_id: transaction.id,
      p_user_id: user_id,
      p_amount_bye: reward_bye,
    });

    logger.info(`[Ecosystem] Processed ${action_type}: ${reward_bye} $BYE`);
  }
}

/**
 * GET /api/v1/ecosystem/telemetry
 * Get latency telemetry for BICC predictor
 */
router.get('/telemetry', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // Verify admin role
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single();

    if (!profile || profile.role !== 'admin') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Admin access required' });
      return;
    }

    // Calculate statistics for each action type
    const telemetry: Record<string, any> = {};
    for (const [actionType, latencies] of actionLatencyMetrics.entries()) {
      if (latencies.length > 0) {
        const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
        const min = Math.min(...latencies);
        const max = Math.max(...latencies);
        telemetry[actionType] = {
          count: latencies.length,
          avg_latency_ms: avg,
          min_latency_ms: min,
          max_latency_ms: max,
        };
      }
    }

    res.status(200).json({
      queue_enabled: ecosystemQueue !== null,
      telemetry,
    });
  } catch (error) {
    console.error('[Ecosystem] Telemetry error:', error);
    logger.error('Ecosystem telemetry query failed', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to get telemetry',
    });
  }
});

export default router;

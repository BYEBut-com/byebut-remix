/**
 * Devices API Routes
 *
 * Endpoints for device management and heartbeat.
 *
 * Task: 2.8 Implement device heartbeat endpoint
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 Device Agent Integration
 */

import { Router, type Response } from 'express';
import { requireAccountAccess, type AuthenticatedRequest } from '../../middleware/auth';
import { verifyDeviceJWTMiddleware } from '../../lib/device-jwt';
import { supabaseAdmin } from '../../lib/supabase-server';
import { cacheSet } from '../../lib/redis';
import { logger } from '../../services/logger';
import { rustBridge } from '../../index';

const router = Router();

async function authorizeDeviceAccess(
  req: AuthenticatedRequest,
  res: Response,
  deviceId: string
): Promise<{ account_id: string | null } | null> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized', message: 'User not authenticated' });
    return null;
  }

  const { data: device, error: deviceError } = await supabaseAdmin
    .from('devices_unified')
    .select('owner_id, account_id')
    .eq('device_id', deviceId)
    .maybeSingle();

  if (deviceError) {
    logger.error('Device access lookup failed', {
      error: deviceError.message,
      device_id: deviceId,
    });
    res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to verify device access' });
    return null;
  }
  if (!device) {
    res.status(404).json({ error: 'Not Found', message: 'Device not found' });
    return null;
  }
  if (device.owner_id === userId) return { account_id: device.account_id };
  if (!device.account_id) {
    res.status(403).json({ error: 'Forbidden', message: 'You do not have access to this device' });
    return null;
  }

  const { data: membership, error: membershipError } = await supabaseAdmin
    .from('account_members')
    .select('account_id')
    .eq('account_id', device.account_id)
    .eq('user_id', userId)
    .eq('status', 'active')
    .maybeSingle();

  if (membershipError) {
    logger.error('Device account access lookup failed', {
      error: membershipError.message,
      account_id: device.account_id,
      user_id: userId,
    });
    res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to verify device access' });
    return null;
  }
  if (!membership) {
    res.status(403).json({ error: 'Forbidden', message: 'You do not have access to this device' });
    return null;
  }
  return { account_id: device.account_id };
}

// ============================================
// LIST DEVICES
// ============================================

/**
 * GET /api/dashboard/devices?account_id=:id
 */
router.get('/', requireAccountAccess(), async (req, res) => {
  try {
    const accountId = (req as AuthenticatedRequest).accountId!;
    logger.debug(`Listing devices for account=${accountId}`);
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select(
        'id, device_id, device_name, device_type, status, last_heartbeat, storage_mode, created_at'
      )
      .eq('account_id', accountId)
      .order('last_heartbeat', { ascending: false });
    if (error) {
      logger.error('Device listing failed:', error);
      return res
        .status(500)
        .json({ error: 'Internal Server Error', message: 'Failed to list devices' });
    }
    return res.status(200).json({ devices: data ?? [], total: (data ?? []).length });
  } catch (err) {
    logger.error('Device listing exception:', err);
    return res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to list devices' });
  }
});

// ============================================
// GET DEVICE DETAILS
// ============================================

router.get('/:device_id', async (req, res) => {
  try {
    const { device_id } = req.params;
    if (!(await authorizeDeviceAccess(req as AuthenticatedRequest, res, device_id))) return;
    logger.debug(`Getting device=${device_id}`);
    const { data: device, error } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('device_id', device_id)
      .single();
    if (error || !device) {
      return res.status(404).json({ error: 'Not Found', message: 'Device not found' });
    }
    return res.status(200).json({ device });
  } catch (err) {
    logger.error('Get device exception:', err);
    return res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to get device details' });
  }
});

// ============================================
// UPDATE DEVICE
// ============================================

router.put('/:device_id', async (req, res) => {
  try {
    const { device_id } = req.params;
    if (!(await authorizeDeviceAccess(req as AuthenticatedRequest, res, device_id))) return;
    const { device_name, assigned_member_id, metadata } = req.body;
    logger.debug(`Updating device=${device_id}`);
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (device_name !== undefined) updates.device_name = device_name;
    if (assigned_member_id !== undefined) updates.assigned_member_id = assigned_member_id;
    if (metadata !== undefined) updates.metadata = metadata;
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .update(updates)
      .eq('device_id', device_id)
      .select()
      .single();
    if (error || !data) {
      return res.status(404).json({ error: 'Not Found', message: 'Device not found' });
    }
    return res.status(200).json({ device: data });
  } catch (err) {
    logger.error('Device update exception:', err);
    return res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to update device' });
  }
});

// ============================================
// DELETE DEVICE
// ============================================

router.delete('/:device_id', async (req, res) => {
  try {
    const { device_id } = req.params;
    if (!(await authorizeDeviceAccess(req as AuthenticatedRequest, res, device_id))) return;
    logger.debug(`Deleting device=${device_id}`);
    const { error } = await supabaseAdmin
      .from('devices_unified')
      .delete()
      .eq('device_id', device_id);
    if (error) {
      logger.error('Device delete failed:', error);
      return res
        .status(500)
        .json({ error: 'Internal Server Error', message: 'Failed to delete device' });
    }
    return res.status(204).send();
  } catch (err) {
    logger.error('Device delete exception:', err);
    return res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to delete device' });
  }
});

// ============================================
// DEVICE HEARTBEAT
// ============================================

/**
 * POST /api/dashboard/devices/heartbeat
 *
 * Auth: Device JWT validated by verifyDeviceJWTMiddleware.
 *
 * Enhanced: Now integrates with Rust Sidecar Local AI for sentiment analysis.
 * Payload includes current_activity and screen_content_summary for classification.
 */
router.post('/heartbeat', verifyDeviceJWTMiddleware(), async (req, res) => {
  try {
    const deviceAuth = (req as any).deviceAuth as { device_id: string; account_id: string };
    const {
      screen_time_minutes,
      battery_percent,
      active_apps,
      activity,
      current_activity,
      screen_content_summary,
    } = req.body;
    const now = new Date().toISOString();
    logger.debug(`Heartbeat from device=${deviceAuth.device_id}`);

    // 1. Classify sentiment using Rust Local AI if activity data provided
    let sentiment: { sentiment: string; confidence: number; child_safe: boolean } | null = null;
    if (current_activity || screen_content_summary) {
      try {
        // Combine activity and summary for sentiment analysis
        const textToAnalyze =
          `${current_activity || 'unknown'} - ${screen_content_summary || ''}`.trim();
        const aiEvaluation = await rustBridge.analyzeLocalAi(textToAnalyze, deviceAuth.account_id);

        // Extract sentiment from AI evaluation
        sentiment = {
          sentiment: aiEvaluation.sentiment_polarity.toLowerCase(),
          confidence: aiEvaluation.sentiment_score,
          child_safe:
            aiEvaluation.highest_severity !== 'Critical' &&
            aiEvaluation.highest_severity !== 'High',
        };
        logger.debug(
          `Sentiment classified: ${JSON.stringify(sentiment)} for device=${deviceAuth.device_id}`
        );
      } catch (aiError) {
        // Log but don't fail: sentiment analysis is non-critical
        logger.warn(`Sentiment analysis failed (non-critical): ${String(aiError)}`);
        sentiment = null;
      }
    }

    // 2. Update last_heartbeat and status
    const updatePayload: Record<string, unknown> = {
      status: 'online',
      last_heartbeat: now,
      updated_at: now,
    };

    // 3. Persist sentiment in metadata if available
    if (sentiment) {
      try {
        const { data: deviceData } = await supabaseAdmin
          .from('devices_unified')
          .select('metadata')
          .eq('device_id', deviceAuth.device_id)
          .single();

        const currentMetadata = (deviceData?.metadata || {}) as Record<string, unknown>;
        currentMetadata.last_sentiment = {
          ...sentiment,
          timestamp: now,
          activity: current_activity,
          summary: screen_content_summary,
        };
        updatePayload.metadata = currentMetadata;
      } catch (metadataError) {
        logger.warn(`Failed to read device metadata for sentiment: ${String(metadataError)}`);
        // Continue without persisting sentiment in this case
      }
    }

    const { error: updateError } = await supabaseAdmin
      .from('devices_unified')
      .update(updatePayload)
      .eq('device_id', deviceAuth.device_id);
    if (updateError) {
      logger.error(
        `Heartbeat: failed to update device=${deviceAuth.device_id}: ${String(updateError)}`
      );
      return res
        .status(500)
        .json({ error: 'Internal Server Error', message: 'Failed to process heartbeat' });
    }

    // 4. Buffer telemetry in Redis (TTL 5 min) — non-blocking
    const telemetry = {
      device_id: deviceAuth.device_id,
      account_id: deviceAuth.account_id,
      timestamp: now,
      screen_time_minutes: screen_time_minutes ?? 0,
      battery_percent: battery_percent ?? null,
      active_apps: active_apps ?? [],
      activity: activity ?? null,
      current_activity: current_activity ?? null,
      screen_content_summary: screen_content_summary ?? null,
      sentiment: sentiment,
    };
    await cacheSet(
      `byebut:telemetry:${deviceAuth.device_id}`,
      JSON.stringify(telemetry),
      300
    ).catch((e: unknown) => logger.warn(`Redis telemetry write skipped: ${String(e)}`));

    logger.debug(`Heartbeat OK for device=${deviceAuth.device_id}`);
    return res.status(200).json({
      next_heartbeat_seconds: 60,
      commands: [],
      timestamp: now,
      sentiment_acknowledged: sentiment ? true : false,
    });
  } catch (err) {
    logger.error('Device heartbeat exception:', err);
    return res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to process device heartbeat' });
  }
});

export default router;

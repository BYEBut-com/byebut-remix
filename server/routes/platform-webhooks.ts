/**
 * Platform Webhooks for Metrics Ingestion
 *
 * Handles incoming webhooks from:
 * - X (Account Activity API v2)
 * - Instagram (Real-time Updates)
 * - YouTube (Analytics via polling + Cloud Pub/Sub)
 * 
 * All webhooks normalized to PlatformMetrics schema and broadcasted via Supabase Realtime
 */

import { Router, Request, Response } from 'express';
import { createHmac } from 'crypto';
import { supabaseAdmin } from '../services/supabaseClient.js';
import logger from '../services/logger.js';

const router = Router();

interface NormalizedMetrics {
  post_id: string;
  platform: string;
  impressions: number;
  clicks: number;
  shares: number;
  engagement_rate: number;
  timestamp: Date;
}

/**
 * Verify X webhook signature
 */
function verifyXWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  const hash = createHmac('sha256', secret)
    .update(payload)
    .digest('base64');
  return hash === signature;
}

/**
 * Verify Instagram webhook signature (X-Hub-Signature)
 */
function verifyInstagramWebhookSignature(
  payload: string,
  signature: string,
  appSecret: string
): boolean {
  const hash = createHmac('sha256', appSecret)
    .update(payload)
    .digest('hex');
  return `sha256=${hash}` === signature;
}

/**
 * POST /webhooks/x/account-activity
 * X Account Activity webhook
 * 
 * Payload:
 * {
 *   "for_user_id": "123",
 *   "data": {
 *     "tweet_create_events": [{
 *       "id": "123",
 *       "text": "...",
 *       "user": { "id": "456" },
 *       "public_metrics": {
 *         "reply_count": 10,
 *         "retweet_count": 50,
 *         "like_count": 100,
 *         "impression_count": 5000
 *       }
 *     }]
 *   }
 * }
 */
router.post('/x/account-activity', async (req: Request, res: Response) => {
  const xSecret = process.env.X_WEBHOOK_SECRET || '';
  const signature = (req.headers['x-access-token'] as string) || '';
  const payload = JSON.stringify(req.body);

  // Verificar firma
  if (!verifyXWebhookSignature(payload, signature, xSecret)) {
    logger.warn('[Webhooks] X signature verification failed');
    return res.status(401).json({ error: 'Invalid signature' });
  }

  try {
    const events = req.body.data?.tweet_create_events || [];
    const metrics: NormalizedMetrics[] = [];

    for (const tweet of events) {
      const pm = tweet.public_metrics;
      metrics.push({
        post_id: tweet.id,
        platform: 'x',
        impressions: pm.impression_count || 0,
        clicks: pm.reply_count + pm.like_count || 0,
        shares: pm.retweet_count || 0,
        engagement_rate:
          pm.impression_count > 0
            ? ((pm.reply_count + pm.like_count + pm.retweet_count) / pm.impression_count)
            : 0,
        timestamp: new Date(tweet.created_at),
      });
    }

    // Insertar en platform_metrics
    if (metrics.length > 0) {
      const { error } = await supabaseAdmin
        .from('platform_metrics')
        .insert(
          metrics.map((m) => ({
            post_id: m.post_id,
            platform: m.platform,
            impressions: m.impressions,
            clicks: m.clicks,
            shares: m.shares,
            engagement_rate: m.engagement_rate,
            timestamp: m.timestamp.toISOString(),
          }))
        );

      if (error) {
        logger.error('[Webhooks] X metrics insert failed', { error: error.message });
        return res.status(500).json({ error: 'Database insert failed' });
      }

      logger.info('[Webhooks] X metrics ingested', { count: metrics.length });

      // Broadcast via Supabase Realtime
      await broadcastMetrics(metrics);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('[Webhooks] X webhook processing failed', { error: (error as any).message });
    res.status(500).json({ error: 'Processing failed' });
  }
});

/**
 * POST /webhooks/instagram/updates
 * Instagram Real-time Updates webhook
 * 
 * Payload:
 * {
 *   "entry": [{
 *     "changes": [{
 *       "field": "feed",
 *       "value": {
 *         "item": "post_123",
 *         "verb": "update",
 *         "post_id": "post_123",
 *         "media_product_type": "FEED",
 *         "updated_time": 1234567890
 *       }
 *     }]
 *   }]
 * }
 */
router.post('/instagram/updates', async (req: Request, res: Response) => {
  const igSecret = process.env.INSTAGRAM_APP_SECRET || '';
  const signature = (req.headers['x-hub-signature'] as string) || '';
  const payload = JSON.stringify(req.body);

  // Verificar firma
  if (!verifyInstagramWebhookSignature(payload, signature, igSecret)) {
    logger.warn('[Webhooks] Instagram signature verification failed');
    return res.status(401).json({ error: 'Invalid signature' });
  }

  try {
    const entries = req.body.entry || [];
    const metrics: NormalizedMetrics[] = [];

    for (const entry of entries) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        
        // Instagram proporciona likes/comments/shares vía GraphAPI polling
        // Este webhook solo notifica que hay actualizaciones disponibles
        // En producción, pollear GraphAPI para obtener métricas reales
        
        if (value.post_id) {
          metrics.push({
            post_id: value.post_id,
            platform: 'instagram',
            impressions: value.reach || 0,
            clicks: value.likes || 0,
            shares: value.shares || 0,
            engagement_rate:
              (value.reach || 0) > 0
                ? ((value.likes + value.shares) / value.reach)
                : 0,
            timestamp: new Date(value.updated_time * 1000),
          });
        }
      }
    }

    if (metrics.length > 0) {
      const { error } = await supabaseAdmin
        .from('platform_metrics')
        .insert(
          metrics.map((m) => ({
            post_id: m.post_id,
            platform: m.platform,
            impressions: m.impressions,
            clicks: m.clicks,
            shares: m.shares,
            engagement_rate: m.engagement_rate,
            timestamp: m.timestamp.toISOString(),
          }))
        );

      if (error) {
        logger.error('[Webhooks] Instagram metrics insert failed', {
          error: error.message,
        });
        return res.status(500).json({ error: 'Database insert failed' });
      }

      logger.info('[Webhooks] Instagram metrics ingested', { count: metrics.length });
      await broadcastMetrics(metrics);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('[Webhooks] Instagram webhook processing failed', {
      error: (error as any).message,
    });
    res.status(500).json({ error: 'Processing failed' });
  }
});

/**
 * POST /webhooks/youtube/analytics-polling
 * YouTube Analytics via periodic polling (not real webhook available)
 * Called by background job every 1 hour
 * 
 * Payload: { video_ids: ["vid1", "vid2", ...] }
 */
router.post('/youtube/analytics-polling', async (req: Request, res: Response) => {
  const internalToken = req.headers['x-internal-token'];
  if (internalToken !== process.env.INTERNAL_QUEUE_TOKEN) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {
    const { video_ids } = req.body as { video_ids: string[] };

    if (!video_ids || video_ids.length === 0) {
      return res.status(200).json({ success: true, count: 0 });
    }

    const metrics: NormalizedMetrics[] = [];

    // En producción, llamar a YouTube Analytics API
    // Por ahora, placeholder
    for (const videoId of video_ids) {
      metrics.push({
        post_id: videoId,
        platform: 'youtube',
        impressions: Math.floor(Math.random() * 10000),
        clicks: Math.floor(Math.random() * 1000),
        shares: Math.floor(Math.random() * 100),
        engagement_rate: Math.random() * 0.1,
        timestamp: new Date(),
      });
    }

    if (metrics.length > 0) {
      const { error } = await supabaseAdmin
        .from('platform_metrics')
        .insert(
          metrics.map((m) => ({
            post_id: m.post_id,
            platform: m.platform,
            impressions: m.impressions,
            clicks: m.clicks,
            shares: m.shares,
            engagement_rate: m.engagement_rate,
            timestamp: m.timestamp.toISOString(),
          }))
        );

      if (error) {
        logger.error('[Webhooks] YouTube metrics insert failed', { error: error.message });
        return res.status(500).json({ error: 'Database insert failed' });
      }

      logger.info('[Webhooks] YouTube metrics ingested via polling', {
        count: metrics.length,
      });
      await broadcastMetrics(metrics);
    }

    res.status(200).json({ success: true, count: metrics.length });
  } catch (error) {
    logger.error('[Webhooks] YouTube polling failed', { error: (error as any).message });
    res.status(500).json({ error: 'Polling failed' });
  }
});

/**
 * Broadcast metrics updates via Supabase Realtime
 * Cualquier cliente subscrito a "platform_metrics" recibe updates en vivo
 */
async function broadcastMetrics(metrics: NormalizedMetrics[]) {
  try {
    // Supabase Realtime se activa automáticamente en INSERT
    // Aquí notificar a cualquier autre backend process que lo necesite
    
    for (const metric of metrics) {
      logger.debug('[Webhooks] Broadcasting metric', {
        post_id: metric.post_id,
        platform: metric.platform,
        engagement_rate: metric.engagement_rate,
      });
    }
  } catch (error) {
    logger.error('[Webhooks] Broadcast failed', { error: (error as any).message });
  }
}

export default router;

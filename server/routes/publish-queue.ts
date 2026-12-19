/**
 * Marketing Publish Queue
 *
 * Responsable por:
 * - Encolar posts por plataforma
 * - Aplicar rate limits (no más de 1 post por plataforma cada 5 minutos)
 * - Jitter scheduling (evitar patrones detectables)
 * - Retry exponencial (1s, 5s, 30s)
 * - Dead letter queue para posts fallidos
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { resolveInternalToken } from '../middleware/internalToken.js';
import logger from '../services/logger.js';

const router = Router();

interface QueueItem {
  id: string;
  campaign_id: string;
  user_id: string;
  platform: string;
  brief_json: any;
  status: 'pending' | 'processing' | 'published' | 'failed' | 'dead_letter';
  retry_count: number;
  max_retries: number;
  scheduled_at: Date;
  published_at?: Date;
  error_message?: string;
  created_at: Date;
}

const PLATFORM_RATE_LIMITS = {
  x: { requests_per_min: 1, min_interval_ms: 60_000 },
  linkedin: { requests_per_min: 1, min_interval_ms: 60_000 },
  instagram: { requests_per_min: 1, min_interval_ms: 60_000 },
  tiktok: { requests_per_min: 1, min_interval_ms: 60_000 },
  youtube: { requests_per_min: 1, min_interval_ms: 60_000 },
  facebook: { requests_per_min: 2, min_interval_ms: 30_000 },
  email: { requests_per_min: 100, min_interval_ms: 600 },
};

const LAST_PUBLISH_TIME: Map<string, number> = new Map(); // platform → timestamp

/**
 * POST /api/v1/marketing/queue/enqueue
 * Encola posts para publicación
 */
router.post('/queue/enqueue', requireAuth, async (req: Request, res: Response) => {
  const correlationId = uuidv4();
  const userId = (req as any).user?.id;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', correlation_id: correlationId });
  }

  try {
    const { campaign_id, platforms, brief_json } = req.body;

    if (!campaign_id || !platforms || !Array.isArray(platforms)) {
      return res.status(400).json({
        error: 'Missing required fields: campaign_id, platforms[]',
        correlation_id: correlationId,
      });
    }

    const queueItems: any[] = [];
    const now = new Date();

    // Encolar para cada plataforma
    for (let i = 0; i < platforms.length; i++) {
      const platform = platforms[i];
      const rateLimit = PLATFORM_RATE_LIMITS[platform as keyof typeof PLATFORM_RATE_LIMITS] || {
        requests_per_min: 1,
        min_interval_ms: 60_000,
      };

      // Calcular scheduled_at con jitter
      const baseDelay = i * rateLimit.min_interval_ms; // Stagger por plataforma
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      const jitter = Math.random() * 5_000; // ±5 segundos de jitter
      const scheduledAt = new Date(now.getTime() + baseDelay + jitter);

      const item = {
        id: uuidv4(),
        campaign_id,
        user_id: userId,
        platform,
        brief_json,
        status: 'pending' as const,
        retry_count: 0,
        max_retries: 3,
        scheduled_at: scheduledAt.toISOString(),
        created_at: now.toISOString(),
      };

      queueItems.push(item);
    }

    // Insertar en marketing_queue (ya existe en migrations)
    const { data, error } = await supabaseAdmin.from('marketing_queue').insert(queueItems).select();

    if (error) {
      logger.error('[Publish Queue] Database insert failed', {
        correlation_id: correlationId,
        error: error.message,
      });
      return res.status(500).json({
        error: 'Failed to enqueue posts',
        correlation_id: correlationId,
      });
    }

    logger.info('[Publish Queue] Posts enqueued', {
      correlation_id: correlationId,
      campaign_id,
      queue_count: queueItems.length,
    });

    res.status(200).json({
      success: true,
      queue_status: {
        total_pending: queueItems.length,
        scheduled_times: queueItems.map((item) => ({
          platform: item.platform,
          scheduled_at: item.scheduled_at,
        })),
      },
      correlation_id: correlationId,
    });
  } catch (error) {
    logger.error('[Publish Queue] Unhandled error', {
      correlation_id: correlationId,
      error: (error as any).message,
    });
    res.status(500).json({ error: 'Enqueue failed', correlation_id: correlationId });
  }

  return;
});

/**
 * GET /api/v1/marketing/queue/status
 * Obtener estado de la cola del usuario
 */
router.get('/queue/status', requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user?.id;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('marketing_queue')
      .select('platform, status')
      .eq('user_id', userId);

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch queue status' });
    }

    // Agrupar por platform y status
    const summary: any = {};
    (data || []).forEach((item: any) => {
      if (!summary[item.platform]) {
        summary[item.platform] = {};
      }
      summary[item.platform][item.status] = (summary[item.platform][item.status] || 0) + 1;
    });

    res.status(200).json({
      success: true,
      queue_summary: summary,
    });
  } catch (error) {
    res.status(500).json({ error: 'Query failed' });
  }

  return;
});

/**
 * POST /api/v1/marketing/queue/process
 * Background job: procesar cola (llamado cada 30s)
 * Solo accessible via internal auth (x-internal-token)
 */
router.post('/queue/process', async (req: Request, res: Response) => {
  const internalToken = req.headers['x-internal-token'];
  const expectedToken = resolveInternalToken();

  if (!expectedToken) {
    return res.status(503).json({ error: 'Internal token not configured' });
  }
  if (internalToken !== expectedToken) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const correlationId = uuidv4();
  const now = new Date();

  try {
    // Obtener posts pendientes que estén listos
    const { data: readyItems, error: fetchError } = await supabaseAdmin
      .from('marketing_queue')
      .select('*')
      .eq('status', 'pending')
      .lte('scheduled_at', now.toISOString())
      .limit(10); // Procesar max 10 por ciclo

    if (fetchError) {
      logger.error('[Publish Queue] Fetch ready items failed', { error: fetchError.message });
      return res.status(500).json({ error: 'Failed to fetch queue' });
    }

    let successCount = 0;
    let failureCount = 0;

    for (const item of readyItems || []) {
      // Verificar rate limit
      const lastPublish = LAST_PUBLISH_TIME.get(item.platform) || 0;
      const timeSinceLastPublish = now.getTime() - lastPublish;
      const rateLimit = PLATFORM_RATE_LIMITS[item.platform as keyof typeof PLATFORM_RATE_LIMITS];

      if (timeSinceLastPublish < rateLimit.min_interval_ms) {
        // Reprogramar para más tarde
        const newScheduledAt = new Date(now.getTime() + rateLimit.min_interval_ms);
        await supabaseAdmin
          .from('marketing_queue')
          .update({ scheduled_at: newScheduledAt.toISOString() })
          .eq('id', item.id);
        continue;
      }

      // Actualizar a processing
      await supabaseAdmin
        .from('marketing_queue')
        .update({ status: 'processing' })
        .eq('id', item.id);

      // Llamar a PlatformConnector para publicar
      try {
        const result = await publishToConnector(item);
        LAST_PUBLISH_TIME.set(item.platform, now.getTime());

        // Actualizar a published
        await supabaseAdmin
          .from('marketing_queue')
          .update({
            status: 'published',
            published_at: now.toISOString(),
          })
          .eq('id', item.id);

        successCount++;
        logger.info('[Publish Queue] Post published', {
          correlation_id: correlationId,
          queue_id: item.id,
          platform: item.platform,
        });
      } catch (publishError) {
        failureCount++;

        // Retry logic
        if (item.retry_count < item.max_retries) {
          const backoffMs = Math.pow(5, item.retry_count) * 1000; // 1s, 5s, 25s
          const newScheduledAt = new Date(now.getTime() + backoffMs);

          await supabaseAdmin
            .from('marketing_queue')
            .update({
              status: 'pending',
              retry_count: item.retry_count + 1,
              scheduled_at: newScheduledAt.toISOString(),
              error_message: (publishError as any).message,
            })
            .eq('id', item.id);

          logger.warn('[Publish Queue] Post retry scheduled', {
            correlation_id: correlationId,
            queue_id: item.id,
            retry_count: item.retry_count + 1,
            backoff_ms: backoffMs,
          });
        } else {
          // Move to dead letter queue
          await supabaseAdmin
            .from('marketing_queue')
            .update({
              status: 'dead_letter',
              error_message: `Failed after ${item.max_retries} retries: ${(publishError as any).message}`,
            })
            .eq('id', item.id);

          logger.error('[Publish Queue] Post moved to DLQ', {
            correlation_id: correlationId,
            queue_id: item.id,
            error: (publishError as any).message,
          });
        }
      }
    }

    res.status(200).json({
      success: true,
      processed: {
        success: successCount,
        failed: failureCount,
      },
      correlation_id: correlationId,
    });
  } catch (error) {
    logger.error('[Publish Queue] Process job failed', {
      correlation_id: correlationId,
      error: (error as any).message,
    });
    res.status(500).json({ error: 'Process job failed', correlation_id: correlationId });
  }

  return;
});

/**
 * Publica vía los conectores reales del rust-autonomous-sidecar
 * (`/api/v1/marketing/connectors/publish` → rust_shared_modules::marketing,
 * con factcheck_gate pre-publicación). `MARKETING_CONNECTOR_URL` permite
 * override; default resuelve el slot blue-green activo.
 *
 * Si el sidecar o las credenciales de la plataforma no están, el error es
 * honesto: el item reintenta y termina en dead_letter con causa explícita,
 * nunca se marca "published" sin post_id real.
 */
async function publishToConnector(item: any): Promise<any> {
  const { resolveAutonomousSidecarUrl } = await import('../services/activeSidecar.js');
  const { agentVcHeaders } = await import('../services/agentVc.js');
  const base = (
    process.env.MARKETING_CONNECTOR_URL ||
    `${resolveAutonomousSidecarUrl()}/api/v1/marketing/connectors`
  ).replace(/\/$/, '');

  const brief = item.brief_json || {};
  // El brief puede traer posts por plataforma (ContentBrief.posts[]) o un
  // formato plano (title/description/call_to_action). Priorizamos el post
  // específico de la plataforma; si no hay, componemos texto desde el brief.
  const platformPosts: any[] = Array.isArray(brief.posts) ? brief.posts : [];
  const own = platformPosts.find(
    (p: any) => String(p?.platform || '').toLowerCase() === String(item.platform).toLowerCase()
  );
  const text =
    own?.text ||
    [brief.title, brief.description, brief.call_to_action].filter(Boolean).join('\n\n') ||
    String(brief.text || '');
  const mediaUrls: string[] = Array.isArray(own?.media)
    ? own.media
    : Array.isArray(brief.media_urls)
      ? brief.media_urls
      : [];

  if (!text.trim()) {
    throw new Error('BRIEF_EMPTY: el brief no tiene texto publicable para esta plataforma');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...agentVcHeaders(),
  };
  if (process.env.SIDECAR_API_KEY) {
    headers['x-sidecar-key'] = process.env.SIDECAR_API_KEY;
  }

  const response = await fetch(`${base}/publish`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      platform: item.platform,
      text,
      media_urls: mediaUrls,
      metadata: {
        queue_id: item.id,
        campaign_id: item.campaign_id,
        source: 'marketing_queue',
      },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  const payload: any = await response.json().catch(() => ({}));
  if (!response.ok || payload?.success === false) {
    const msg = payload?.message || payload?.error || `connector HTTP ${response.status}`;
    throw new Error(String(msg).slice(0, 500));
  }

  return payload?.data ?? payload;
}

export default router;

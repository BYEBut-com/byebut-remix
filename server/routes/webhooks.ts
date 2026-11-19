/**
 * ByeBut Backend - Webhook Routes
 *
 * Manages webhook delivery tracking and audit logging.
 * All webhook events are logged to audit_log for compliance.
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { auditLog, AuditEventType } from '../services/auditLogger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

router.use(requireAuth);

/**
 * POST /api/webhooks/track
 * Track a webhook delivery event and log to audit_log
 */
router.post('/track', async (req: Request, res: Response) => {
  try {
    const { event_type, endpoint, status_code, latency_ms, payload } = req.body;
    const userId = req.user?.id;

    if (!event_type || !endpoint || !status_code) {
      return res.status(400).json({
        error: 'MISSING_FIELDS',
        message: 'event_type, endpoint, and status_code are required',
      });
    }

    // Log to audit_log
    await auditLog(supabaseAdmin, {
      userId: userId || null,
      eventType: 'webhook_delivery' as AuditEventType,
      success: status_code >= 200 && status_code < 300,
      failureReason: status_code >= 400 ? `HTTP ${status_code}` : null,
      additionalMetadata: {
        event_type,
        endpoint,
        status_code,
        latency_ms,
        payload_summary: payload ? JSON.stringify(payload).substring(0, 500) : null,
      },
    });

    // Also store in dedicated webhook_logs table if it exists
    try {
      await supabaseAdmin.from('webhook_logs').insert({
        user_id: userId,
        event_type,
        endpoint,
        status_code,
        latency_ms,
        payload: payload || null,
        created_at: new Date().toISOString(),
      });
    } catch (tableError) {
      // Table might not exist, that's okay
      console.warn('[Webhooks] webhook_logs table might not exist:', tableError);
    }

    res.json({ success: true, message: 'Webhook event tracked and logged' });
  } catch (error) {
    console.error('[Webhooks] Track error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to track webhook event' });
  }

  return;
});

/**
 * GET /api/webhooks/logs
 * Get webhook delivery logs for the current user
 */
router.get('/logs', async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const limit = parseInt(req.query.limit as string) || 50;

    // Try to get from dedicated table first
    const { data: webhookLogs, error: tableError } = await supabaseAdmin
      .from('webhook_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (!tableError && webhookLogs) {
      return res.json({ logs: webhookLogs, source: 'webhook_logs' });
    }

    // Fallback to audit_log
    const { data: auditLogs, error: auditError } = await supabaseAdmin
      .from('audit_log')
      .select('*')
      .eq('user_id', userId)
      .eq('event_type', 'webhook_delivery')
      .order('event_timestamp', { ascending: false })
      .limit(limit);

    if (auditError) throw auditError;

    const formattedLogs = (auditLogs || []).map((log: any) => ({
      id: log.id,
      event_type: log.additional_metadata?.event_type || 'unknown',
      endpoint: log.additional_metadata?.endpoint || 'unknown',
      status_code: log.additional_metadata?.status_code || 0,
      latency_ms: log.additional_metadata?.latency_ms || 0,
      payload: log.additional_metadata?.payload_summary
        ? JSON.parse(log.additional_metadata.payload_summary)
        : null,
      created_at: log.event_timestamp,
      success: log.success,
    }));

    res.json({ logs: formattedLogs, source: 'audit_log' });
  } catch (error) {
    console.error('[Webhooks] Logs error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch webhook logs' });
  }

  return;
});

export default router;

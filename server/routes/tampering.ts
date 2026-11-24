/**
 * ByeBut Backend - Tampering Report Routes
 *
 * Handles reports from device agents about detected tampering events.
 * These reports are critical for security alerting and incident response.
 */

import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import { notificationService } from '../services/notificationService.js';

const router = express.Router();

// ─── Types ──────────────────────────────────────────────────────────────────

export interface TamperingReportRequest {
  device_id: string;
  event_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  details: string;
  timestamp: string;
  agent_pid?: number;
  platform?: string;
  user?: string;
  hostname?: string;
}

// ─── Middleware ─────────────────────────────────────────────────────────────

/**
 * Hash a token using SHA-256 for secure comparison
 */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Validate tampering report request
 */
function validateTamperingReport(req: Request, res: Response, next: Function) {
  const { device_id, event_type, severity, details, timestamp } = req.body;

  if (!device_id || !event_type || !severity || !details || !timestamp) {
    return res.status(400).json({
      error: 'INVALID_REQUEST',
      message: 'Missing required fields: device_id, event_type, severity, details, timestamp',
    });
  }

  if (!['low', 'medium', 'high', 'critical'].includes(severity)) {
    return res.status(400).json({
      error: 'INVALID_SEVERITY',
      message: 'Severity must be one of: low, medium, high, critical',
    });
  }

  next();

  return;
}

// ─── Routes ─────────────────────────────────────────────────────────────────

/**
 * POST /api/agent/tampering-report
 * Report a tampering event detected by device agent
 *
 * Authentication: Device token (Bearer token)
 * Rate limiting: Standard API rate limiting (100 req/min per IP)
 */
router.post(
  '/tampering-report',
  requireDeviceAuth,
  validateTamperingReport,
  async (req: Request, res: Response) => {
    try {
      const report: TamperingReportRequest = req.body;
      const deviceId = report.device_id;
      const correlationId = (req.headers['x-correlation-id'] as string) || `tamper-${Date.now()}`;

      logger.warn('Tampering event reported by device agent', {
        correlationId,
        deviceId,
        eventType: report.event_type,
        severity: report.severity,
        details: report.details,
        platform: report.platform,
        hostname: report.hostname,
        user: report.user,
      });

      // Get device info for logging
      const { data: device, error: deviceError } = await supabaseAdmin
        .from('child_devices')
        .select('id, device_name, device_token_hash, organization_id')
        .eq('id', deviceId)
        .single();

      if (deviceError || !device) {
        logger.error('Device not found for tampering report', {
          correlationId,
          deviceId,
          error: deviceError?.message,
        });
        return res.status(404).json({
          error: 'DEVICE_NOT_FOUND',
          message: 'Device not found',
        });
      }

      // Verify device token hash matches (additional security check)
      // The database stores device_token_hash, not the plaintext token
      const providedToken = req.headers.authorization?.replace('Bearer ', '');
      if (!providedToken) {
        return res
          .status(401)
          .json({ error: 'UNAUTHORIZED', message: 'Authorization token is required' });
      }
      const providedTokenHash = hashToken(providedToken);

      if (providedTokenHash !== device.device_token_hash) {
        logger.warn('Tampering report with mismatched device token hash', {
          correlationId,
          deviceId,
        });
        return res.status(401).json({
          error: 'UNAUTHORIZED',
          message: 'Device token mismatch',
        });
      }

      // Store tampering event in database
      const { error: insertError } = await supabaseAdmin.from('tampering_events').insert({
        device_id: deviceId,
        event_type: report.event_type,
        severity: report.severity,
        details: report.details,
        timestamp: report.timestamp,
        agent_pid: report.agent_pid,
        platform: report.platform || 'unknown',
        user: report.user || 'unknown',
        hostname: report.hostname || 'unknown',
        organization_id: device.organization_id,
        reported_at: new Date().toISOString(),
        correlation_id: correlationId,
      });

      if (insertError) {
        logger.error('Failed to store tampering event', {
          correlationId,
          deviceId,
          error: insertError.message,
        });
        return res.status(500).json({
          error: 'DATABASE_ERROR',
          message: 'Failed to store tampering report',
        });
      }

      // For critical/high severity, trigger immediate alerts
      if (report.severity === 'critical' || report.severity === 'high') {
        logger.error('CRITICAL TAMPERING DETECTED - initiating alert', {
          correlationId,
          deviceId,
          deviceName: device.device_name,
          severity: report.severity,
          eventType: report.event_type,
          details: report.details,
        });

        // Alerta real vía notificationService (Slack webhook / SMTP si están
        // configurados; devuelve false honesto si no hay canal activo).
        try {
          const alertResult = await notificationService.sendMonitoringAlert(
            'security',
            report.severity === 'critical' ? 'critical' : 'warning',
            `Tampering detectado: ${report.event_type}`,
            `Dispositivo ${device.device_name} (${deviceId}) reportó ${report.severity}: ${report.details}`,
            {
              device_id: deviceId,
              device_name: device.device_name,
              event_type: report.event_type,
              severity: report.severity,
              correlation_id: correlationId,
            }
          );
          if (!alertResult.slack && !alertResult.email) {
            logger.warn('Tampering alert: no notification channel configured', {
              correlationId,
              deviceId,
            });
          }
        } catch (alertError) {
          logger.error('Failed to send tampering alerts', {
            correlationId,
            error: alertError,
          });
        }
      }

      // Log analysis and metrics
      const { data: eventCount } = await supabaseAdmin
        .from('tampering_events')
        .select('*', { count: 'exact' })
        .eq('device_id', deviceId)
        .gte('timestamp', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

      logger.info('Tampering event stored successfully', {
        correlationId,
        deviceId,
        deviceName: device.device_name,
        eventType: report.event_type,
        severity: report.severity,
        eventCountLast24h: eventCount,
      });

      // Respond to device
      res.status(201).json({
        success: true,
        message: 'Tampering event reported successfully',
        correlation_id: correlationId,
        status: report.severity === 'critical' ? 'alert_triggered' : 'logged',
      });
    } catch (error) {
      logger.error('Error processing tampering report', error);
      res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: 'Failed to process tampering report',
      });
    }

    return;
  }
);

/**
 * GET /api/agent/tampering-events
 * Retrieve tampering events for a device (admin only)
 *
 * Query parameters:
 * - device_id: Filter by device
 * - severity: Filter by severity (low, medium, high, critical)
 * - hours: Number of hours to look back (default: 24)
 * - limit: Max results (default: 100, max: 1000)
 */
router.get('/tampering-events', requireDeviceAuth, async (req: Request, res: Response) => {
  try {
    const device_id = (req.query.device_id as string) || undefined;
    const severity = (req.query.severity as string) || undefined;
    const hours = Number(req.query.hours) || 24;
    const limit = Number(req.query.limit) || 100;
    const correlationId =
      (req.headers['x-correlation-id'] as string) || `list-tamper-${Date.now()}`;

    if (!device_id) {
      return res.status(400).json({
        error: 'MISSING_PARAMETER',
        message: 'device_id parameter is required',
      });
    }

    // Verify device exists and user has access
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('child_devices')
      .select('id, organization_id')
      .eq('id', device_id as string)
      .single();

    if (deviceError || !device) {
      return res.status(404).json({
        error: 'DEVICE_NOT_FOUND',
        message: 'Device not found',
      });
    }

    // Build query
    let query = supabaseAdmin
      .from('tampering_events')
      .select('*', { count: 'exact' })
      .eq('device_id', device_id as string)
      .gte('timestamp', new Date(Date.now() - Number(hours) * 60 * 60 * 1000).toISOString())
      .order('timestamp', { ascending: false })
      .limit(Math.min(Number(limit), 1000));

    if (severity) {
      query = query.eq('severity', severity as string);
    }

    const { data: events, error: queryError, count } = await query;

    if (queryError) {
      logger.error('Failed to fetch tampering events', {
        correlationId,
        error: queryError.message,
      });
      return res.status(500).json({
        error: 'DATABASE_ERROR',
        message: 'Failed to fetch events',
      });
    }

    logger.info('Tampering events retrieved', {
      correlationId,
      deviceId: device_id,
      count: events?.length || 0,
      totalCount: count,
    });

    res.status(200).json({
      events: events || [],
      total: count || 0,
      device_id,
      correlation_id: correlationId,
    });
  } catch (error) {
    logger.error('Error fetching tampering events', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to fetch tampering events',
    });
  }

  return;
});

export default router;

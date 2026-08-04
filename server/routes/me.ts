/**
 * ByeBut Backend - My Account Routes
 *
 * User data export (GDPR Art.20 - Data portability)
 * and account deletion requests (GDPR Art.17 - Right to erasure).
 *
 * All routes require authentication.
 *
 * Endpoints:
 *   GET  /api/me/export             - Export all user data as JSON
 *   POST /api/me/request-deletion   - Request account deletion
 *   GET  /api/me/deletion-status    - Check status of deletion request
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/me/export
 * Export all user data as a JSON payload (GDPR Art.20 - Data portability)
 *
 * Returns: profile, devices, subscriptions, consents, audit_log entries
 */
router.get('/export', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const exportTimestamp = new Date().toISOString();

    logger.info('[Me] Export requested', { userId });

    // Fetch all user data in parallel
    const [
      profileResult,
      devicesResult,
      subscriptionsResult,
      consentsResult,
      auditLogResult,
    ] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single(),
      supabaseAdmin
        .from('devices')
        .select('*')
        .eq('owner_id', userId)
        .order('registered_at', { ascending: false }),
      supabaseAdmin
        .from('subscriptions')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle(),
      supabaseAdmin
        .from('user_consents')
        .select('*')
        .eq('user_id', userId)
        .order('accepted_at', { ascending: false }),
      supabaseAdmin
        .from('audit_log')
        .select('*')
        .eq('user_id', userId)
        .order('event_timestamp', { ascending: false })
        .limit(500), // Limit to last 500 entries for performance
    ]);

    // Build export payload
    const exportData = {
      export_metadata: {
        exported_at: exportTimestamp,
        user_id: userId,
        email: req.user!.email,
        format_version: '1.0',
        generated_by: 'ByeBut Backend',
        data_retention_policy: 'https://byebut.app/legal/data-retention',
      },
      profile: profileResult.data ? {
        id: profileResult.data.id,
        email: profileResult.data.email,
        display_name: profileResult.data.display_name,
        timezone: profileResult.data.timezone,
        language: profileResult.data.language,
        created_at: profileResult.data.created_at,
        last_login_at: profileResult.data.last_login_at,
        is_active: profileResult.data.is_active,
      } : null,
      devices: (devicesResult.data || []).map(d => ({
        id: d.id,
        device_id: d.device_id,
        device_name: d.device_name,
        device_type: d.device_type,
        is_active: d.is_active,
        registered_at: d.registered_at,
        last_seen_at: d.last_seen_at,
      })),
      subscription: subscriptionsResult.data ? {
        plan_type: subscriptionsResult.data.plan_type,
        status: subscriptionsResult.data.status,
        started_at: subscriptionsResult.data.started_at,
        trial_ends_at: subscriptionsResult.data.trial_ends_at,
        current_period_ends_at: subscriptionsResult.data.current_period_ends_at,
        max_devices: subscriptionsResult.data.max_devices,
      } : null,
      consents: (consentsResult.data || []).map(c => ({
        id: c.id,
        consent_type: c.consent_type,
        document_version: c.document_version,
        accepted_at: c.accepted_at,
        is_active: c.is_active,
        revoked_at: c.revoked_at,
      })),
      audit_log: (auditLogResult.data || []).map(a => ({
        event_type: a.event_type,
        event_timestamp: a.event_timestamp,
        success: a.success,
        failure_reason: a.failure_reason,
        ip_address: a.ip_address,
      })),
      privacy_notice: {
        what_we_store: [
          'Account information (email, display name)',
          'Device registration metadata',
          'Subscription and billing data',
          'Consent records (what you accepted, when)',
          'Security audit events (login, logout)',
        ],
        what_we_DO_NOT_store: [
          'Browsing history',
          'App usage logs',
          'Messages or communications',
          'Location data',
          'Content from minors\' devices',
        ],
        more_info: 'https://byebut.app/legal/privacy',
      },
    };

    // Audit log the export
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'data_exported',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        action: 'data_export',
        export_timestamp: exportTimestamp,
      },
    });

    logger.info('[Me] Export completed', { userId, deviceCount: exportData.devices.length });

    // Set headers for file download
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="byebut-export-${userId.slice(0, 8)}-${new Date().toISOString().split('T')[0]}.json"`);

    res.status(200).json(exportData);
  } catch (error) {
    logger.error('[Me] Export error', error);
    res.status(500).json({ error: 'EXPORT_FAILED', message: 'Failed to export data. Please try again.' });
  }
});

/**
 * POST /api/me/request-deletion
 * Request account deletion (GDPR Art.17 - Right to erasure)
 *
 * Body: { reason? }
 * This creates a deletion request. Actual deletion is handled asynchronously
 * after a 30-day grace period.
 */
router.post('/request-deletion', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { reason } = req.body || {};

    logger.info('[Me] Deletion requested', { userId });

    // Check if there's already a pending deletion request
    const { data: existingRequest } = await supabaseAdmin
      .from('deletion_requests')
      .select('id, status, requested_at')
      .eq('user_id', userId)
      .in('status', ['pending', 'processing'])
      .maybeSingle();

    if (existingRequest) {
      res.status(409).json({
        error: 'REQUEST_EXISTS',
        message: 'Ya tienes una solicitud de eliminación pendiente',
        deletionRequest: {
          id: existingRequest.id,
          status: existingRequest.status,
          requestedAt: existingRequest.requested_at,
        },
      });
      return;
    }

    // Capture IP and user agent
    const ipAddress = extractIp(req);
    const userAgent = req.headers['user-agent'] ?? null;

    // Insert deletion request
    const { data, error } = await supabaseAdmin
      .from('deletion_requests')
      .insert({
        user_id: userId,
        reason: reason || null,
        ip_address: ipAddress,
        user_agent: userAgent,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      logger.error('[Me] Deletion request insert failed', error, { userId });
      res.status(400).json({ error: 'REQUEST_FAILED', message: error.message });
      return;
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'deletion_requested',
      ipAddress: ipAddress,
      userAgent: userAgent,
      success: true,
      additionalMetadata: {
        action: 'deletion_requested',
        deletion_request_id: data.id,
        effective_deletion_at: data.effective_deletion_at,
        reason_provided: !!reason,
      },
    });

    logger.info('[Me] Deletion request created', {
      userId,
      requestId: data.id,
      effectiveDeletionAt: data.effective_deletion_at,
    });

    res.status(201).json({
      message: 'Solicitud de eliminación registrada exitosamente',
      deletionRequest: {
        id: data.id,
        status: data.status,
        requestedAt: data.requested_at,
        effectiveDeletionAt: data.effective_deletion_at,
        gracePeriodDays: 30,
        note: 'Tienes 30 días para cancelar esta solicitud. Después de ese período, tus datos serán eliminados permanentemente.',
      },
    });
  } catch (error) {
    logger.error('[Me] Deletion request error', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to process deletion request' });
  }
});

/**
 * GET /api/me/deletion-status
 * Check the status of deletion requests
 */
router.get('/deletion-status', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    const { data, error } = await supabaseAdmin
      .from('deletion_requests')
      .select('*')
      .eq('user_id', userId)
      .order('requested_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      logger.error('[Me] Deletion status fetch failed', error, { userId });
      res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      return;
    }

    if (!data) {
      res.status(200).json({
        hasActiveRequest: false,
        deletionRequest: null,
      });
      return;
    }

    res.status(200).json({
      hasActiveRequest: true,
      deletionRequest: {
        id: data.id,
        status: data.status,
        requestedAt: data.requested_at,
        effectiveDeletionAt: data.effective_deletion_at,
        processedAt: data.processed_at,
        daysRemaining: data.effective_deletion_at
          ? Math.max(0, Math.ceil((new Date(data.effective_deletion_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
          : null,
      },
    });
  } catch (error) {
    logger.error('[Me] Deletion status error', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to check deletion status' });
  }
});

/**
 * POST /api/me/cancel-deletion
 * Cancel a pending deletion request
 */
router.post('/cancel-deletion', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    const { data: pendingRequest } = await supabaseAdmin
      .from('deletion_requests')
      .select('id, status')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .maybeSingle();

    if (!pendingRequest) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'No hay una solicitud de eliminación pendiente para cancelar',
      });
      return;
    }

    const { error } = await supabaseAdmin
      .from('deletion_requests')
      .update({
        status: 'rejected',
        processed_at: new Date().toISOString(),
        admin_notes: 'Cancelado por el usuario',
      })
      .eq('id', pendingRequest.id);

    if (error) {
      logger.error('[Me] Cancel deletion failed', error, { userId });
      res.status(400).json({ error: 'CANCEL_FAILED', message: error.message });
      return;
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'deletion_cancelled',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        action: 'deletion_cancelled',
        deletion_request_id: pendingRequest.id,
      },
    });

    logger.info('[Me] Deletion request cancelled', { userId, requestId: pendingRequest.id });

    res.status(200).json({
      message: 'Solicitud de eliminación cancelada exitosamente',
    });
  } catch (error) {
    logger.error('[Me] Cancel deletion error', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to cancel deletion request' });
  }
});

export default router;


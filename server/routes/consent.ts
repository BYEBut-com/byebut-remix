/**
 * ByeBut Backend - Consent Routes
 *
 * GDPR-compliant consent management.
 * All routes require authentication.
 *
 * Endpoints:
 *   GET   /api/consent/status  - List current active consents
 *   POST  /api/consent/accept  - Accept a consent (or re-accept new version)
 *   POST  /api/consent/revoke  - Revoke a previously accepted consent
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin, verifySupabaseToken } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// ─── Constants ──────────────────────────────────────────────────────────────

const VALID_CONSENT_TYPES = [
  'privacy_policy',
  'terms_of_service',
  'parental_consent',
  'data_sharing',
  'marketing_emails',
] as const;

type ConsentType = (typeof VALID_CONSENT_TYPES)[number];

const CONSENT_LABELS: Record<ConsentType, string> = {
  privacy_policy: 'Política de Privacidad',
  terms_of_service: 'Términos y Condiciones',
  parental_consent: 'Consentimiento Parental',
  data_sharing: 'Compromiso de Datos Anónimos',
  marketing_emails: 'Correos de Marketing',
};

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/consent/status
 * Returns all consents for the current user (active and historical)
 */
router.get('/status', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    const { data, error } = await supabaseAdmin
      .from('user_consents')
      .select('*')
      .eq('user_id', userId)
      .order('accepted_at', { ascending: false });

    if (error) {
      logger.error('[Consent] Status fetch failed', error, { userId });
      res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      return;
    }

    // Separate active and historical consents
    const consents = data || [];
    const active = consents.filter(c => c.is_active);
    const history = consents.filter(c => !c.is_active);

    res.status(200).json({
      consents: {
        active: active.map(c => ({
          id: c.id,
          consentType: c.consent_type,
          label: CONSENT_LABELS[c.consent_type as ConsentType] || c.consent_type,
          documentVersion: c.document_version,
          acceptedAt: c.accepted_at,
          additionalMetadata: c.additional_metadata,
        })),
        history: history.map(c => ({
          id: c.id,
          consentType: c.consent_type,
          label: CONSENT_LABELS[c.consent_type as ConsentType] || c.consent_type,
          documentVersion: c.document_version,
          acceptedAt: c.accepted_at,
          revokedAt: c.revoked_at,
        })),
        summary: {
          totalActive: active.length,
          totalHistorical: history.length,
          allAccepted: active.length >= Object.keys(CONSENT_LABELS).length,
        },
      },
    });
  } catch (error) {
    logger.error('[Consent] Status error', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch consent status' });
  }
});

/**
 * POST /api/consent/accept
 * Accept a consent (or re-accept a newer version)
 * Body: { consentType, documentVersion, additionalMetadata? }
 */
router.post('/accept', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { consentType, documentVersion, additionalMetadata } = req.body || {};

    // Validate consent type
    if (!consentType || !VALID_CONSENT_TYPES.includes(consentType)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `consentType must be one of: ${VALID_CONSENT_TYPES.join(', ')}`,
      });
      return;
    }

    // Validate document version
    if (!documentVersion || typeof documentVersion !== 'string') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'documentVersion is required (e.g., "1.0")',
      });
      return;
    }

    // Check if there's already an active consent of this type with the same version
    const { data: existing } = await supabaseAdmin
      .from('user_consents')
      .select('id, document_version, accepted_at')
      .eq('user_id', userId)
      .eq('consent_type', consentType)
      .eq('is_active', true)
      .maybeSingle();

    if (existing && existing.document_version === documentVersion) {
      // Same version already accepted — return it
      res.status(200).json({
        message: 'Consent already accepted for this version',
        consent: {
          id: existing.id,
          consentType,
          documentVersion: existing.document_version,
          acceptedAt: existing.accepted_at,
        },
      });
      return;
    }

    // Insert new consent record (trigger will auto-revoke previous)
    const { data, error } = await supabaseAdmin
      .from('user_consents')
      .insert({
        user_id: userId,
        consent_type: consentType,
        document_version: documentVersion,
        ip_address: extractIp(req),
        user_agent: req.headers['user-agent'] ?? null,
        additional_metadata: additionalMetadata || {},
      })
      .select()
      .single();

    if (error) {
      logger.error('[Consent] Accept failed', error, { userId, consentType, documentVersion });
      res.status(400).json({ error: 'ACCEPT_FAILED', message: error.message });
      return;
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'consent_accepted',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        consent_type: consentType,
        document_version: documentVersion,
        action: 'consent_accept',
      },
    });

    logger.info('[Consent] Accepted', { userId, consentType, documentVersion });

    res.status(201).json({
      message: 'Consent accepted successfully',
      consent: {
        id: data.id,
        consentType: data.consent_type,
        label: CONSENT_LABELS[consentType as ConsentType] || consentType,
        documentVersion: data.document_version,
        acceptedAt: data.accepted_at,
      },
    });
  } catch (error) {
    logger.error('[Consent] Accept error', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to accept consent' });
  }
});

/**
 * POST /api/consent/revoke
 * Revoke a previously accepted consent
 * Body: { consentType }
 */
router.post('/revoke', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { consentType } = req.body || {};

    // Validate consent type
    if (!consentType || !VALID_CONSENT_TYPES.includes(consentType)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `consentType must be one of: ${VALID_CONSENT_TYPES.join(', ')}`,
      });
      return;
    }

    // Check if there's an active consent to revoke
    const { data: activeConsent } = await supabaseAdmin
      .from('user_consents')
      .select('id')
      .eq('user_id', userId)
      .eq('consent_type', consentType)
      .eq('is_active', true)
      .maybeSingle();

    if (!activeConsent) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'No active consent found for this type',
      });
      return;
    }

    // Revoke: soft-delete by setting is_active=false
    const { data, error } = await supabaseAdmin
      .from('user_consents')
      .update({
        is_active: false,
        revoked_at: new Date().toISOString(),
      })
      .eq('id', activeConsent.id)
      .select()
      .single();

    if (error) {
      logger.error('[Consent] Revoke failed', error, { userId, consentType });
      res.status(400).json({ error: 'REVOKE_FAILED', message: error.message });
      return;
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'consent_revoked',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        consent_type: consentType,
        action: 'consent_revoke',
      },
    });

    logger.info('[Consent] Revoked', { userId, consentType });

    res.status(200).json({
      message: 'Consent revoked successfully',
      consent: {
        id: data.id,
        consentType: data.consent_type,
        documentVersion: data.document_version,
        acceptedAt: data.accepted_at,
        revokedAt: data.revoked_at,
      },
    });
  } catch (error) {
    logger.error('[Consent] Revoke error', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to revoke consent' });
  }
});

export default router;


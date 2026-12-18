/**
 * ByeBut Backend - Consent Routes
 *
 * GDPR-compliant consent management.
 * All routes require authentication.
 *
 * Endpoints:
 *   GET     /api/consent/status                  - List current active consents
 *   POST    /api/consent/accept                  - Accept a consent (or re-accept new version)
 *   POST    /api/consent/revoke                  - Revoke a previously accepted consent
 *   POST    /api/consent/send-verification-email - Send 6-digit code to parent email
 *   POST    /api/consent/verify-email            - Verify 6-digit code
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin, verifySupabaseToken } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { logger } from '../services/logger.js';
import sgMail from '@sendgrid/mail';
import { generateVerificationCode, verifyCode } from '../services/verificationCodeService.js';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getRedisClient } from '../lib/redis.js';
import { emitServiceWarning } from '../utils/optionalServiceLogging.js';
import { randomInt, createHash } from 'node:crypto';

const router = express.Router();

// ────────────────────────────────────────────────────────────────────────────
// Redis client for email verification storage
// ────────────────────────────────────────────────────────────────────────────

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  emitServiceWarning('Consent', 'REDIS_URL not configured - using in-memory fallback', {
    required: false,
  });
}

// Cliente canónico (ioredis, singleton de lib/redis) — lazy via getRedisClient()
// en cada handler. El cliente node-redis anterior nunca llamaba connect() y
// estaba roto: setEx/get/del tiraban ClientClosedError en runtime.

// Fallback in-memory store for development
const emailVerificationStore = new Map<
  string,
  { email: string; consentType: string; createdAt: number }
>();

// ────────────────────────────────────────────────────────────────────────────
// SendGrid configuration
// ────────────────────────────────────────────────────────────────────────────

const sendgridApiKey = process.env.SENDGRID_API_KEY;
const sendgridFromEmail = process.env.SENDGRID_FROM_EMAIL || 'noreply@byebut.com';

if (sendgridApiKey) {
  sgMail.setApiKey(sendgridApiKey);
} else {
  logger.warn('[Consent] SENDGRID_API_KEY not configured - email sending disabled');
}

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

// Triple store de consentimientos (user_consents / data_consent_records /
// consents) — fix aplicado: grant y revoke/oppose se espejan best-effort en
// los otros dos stores (helpers mirror* de este archivo + espejo inverso en
// dataEconomyService.recordDataConsent/revokeDataConsent). No bloquea el
// flujo si falla.
const LEGACY_CONSENTS_TYPE_MAP: Record<string, string> = {
  privacy_policy: 'privacy',
  terms_of_service: 'terms',
  parental_consent: 'parental',
  marketing_emails: 'marketing',
  data_sharing: 'data_processing',
};

async function mirrorRevokeToLegacyConsents(userId: string, consentType: string): Promise<void> {
  const legacyType = LEGACY_CONSENTS_TYPE_MAP[consentType];
  if (!legacyType) return;
  try {
    await supabaseAdmin
      .from('consents')
      .update({ granted: false, revoked_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('consent_type', legacyType)
      .is('revoked_at', null);
  } catch (err) {
    logger.warn('[Consent] Mirror revoke to legacy consents table failed (non-blocking)', {
      userId,
      consentType,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ip_address en `consents` es INET — solo persistir si tiene pinta de IP
// válida; si no, NULL (extractIp puede devolver 'unknown').
function sanitizeInet(ip: string | null): string | null {
  if (!ip) return null;
  return /^[0-9a-fA-F:.]+$/.test(ip) && /\d/.test(ip) ? ip : null;
}

/**
 * Espejo de GRANT en la tabla legacy `consents` (la lee dataExportService).
 * No hay UNIQUE (user_id, consent_type): se actualiza la fila más reciente
 * del tipo mapeado o se inserta una nueva si no existe ninguna.
 * Best-effort, no bloquea el flujo principal.
 */
async function mirrorGrantToLegacyConsents(
  userId: string,
  consentType: string,
  documentVersion: string,
  ipAddress: string | null,
  userAgent: string | null
): Promise<void> {
  const legacyType = LEGACY_CONSENTS_TYPE_MAP[consentType];
  if (!legacyType) return;
  try {
    const { data: latest } = await supabaseAdmin
      .from('consents')
      .select('id')
      .eq('user_id', userId)
      .eq('consent_type', legacyType)
      .order('granted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const payload = {
      consent_version: documentVersion,
      granted: true,
      granted_at: new Date().toISOString(),
      revoked_at: null,
      ip_address: sanitizeInet(ipAddress),
      user_agent: userAgent,
    };

    if (latest?.id) {
      await supabaseAdmin.from('consents').update(payload).eq('id', latest.id);
    } else {
      await supabaseAdmin.from('consents').insert({
        user_id: userId,
        consent_type: legacyType,
        ...payload,
      });
    }
  } catch (err) {
    logger.warn('[Consent] Mirror grant to legacy consents table failed (non-blocking)', {
      userId,
      consentType,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Espejo en `data_consent_records` (opt-in global de la data economy, UNIQUE
 * por user_id). Solo 'data_sharing' mapea 1:1 — es el mismo consentimiento
 * semántico que maneja dataEconomyService.recordDataConsent/revokeDataConsent.
 * Los demás consent_type de user_consents NO tienen equivalente ahí.
 * Best-effort, no bloquea.
 */
async function mirrorDataConsentRecord(
  userId: string,
  consentType: string,
  documentVersion: string,
  ipAddress: string | null,
  granted: boolean
): Promise<void> {
  if (consentType !== 'data_sharing') return;
  try {
    if (granted) {
      await supabaseAdmin.from('data_consent_records').upsert(
        {
          user_id: userId,
          consented_at: new Date().toISOString(),
          consent_version: documentVersion,
          ip_address: ipAddress || 'unknown',
          revoked_at: null,
        },
        { onConflict: 'user_id' }
      );
    } else {
      await supabaseAdmin
        .from('data_consent_records')
        .update({ revoked_at: new Date().toISOString() })
        .eq('user_id', userId)
        .is('revoked_at', null);
    }
  } catch (err) {
    logger.warn('[Consent] Mirror to data_consent_records failed (non-blocking)', {
      userId,
      consentType,
      granted,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Email Verification Endpoints (No auth required for verification flow)
// ────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/consent/send-verification-email
 * Envía código de 6 dígitos al email del padre
 * Body: { email: string, consentType: string }
 */
router.post('/send-verification-email', async (req: Request, res: Response) => {
  try {
    const { email, consentType } = req.body;

    // Validar email
    if (!email || !email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      return res.status(400).json({ error: 'Invalid email' });
    }

    // Generar código 6-digit
    const code = randomInt(100000, 1000000).toString();

    // Guardar en Redis con TTL 10 min
    const verificationKey = `email_verification:${email}:${code}`;

    const redis = getRedisClient();
    if (redis) {
      await redis.setex(
        verificationKey,
        600,
        JSON.stringify({
          email,
          consentType,
          createdAt: Date.now(),
        })
      );
    } else {
      // Fallback in-memory store
      emailVerificationStore.set(verificationKey, {
        email,
        consentType,
        createdAt: Date.now(),
      });
    }

    // Enviar email via SendGrid
    if (sendgridApiKey) {
      const msg = {
        to: email,
        from: sendgridFromEmail,
        subject: 'Código de Verificación de Consentimiento Parental',
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #1e293b;">Bienvenido a ByeBut</h2>
            <p style="color: #475569; line-height: 1.6;">
              Tu código de verificación es:
            </p>
            <div style="background: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
              <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: bold; color: #ea580c; letter-spacing: 4px;">
                ${code}
              </span>
            </div>
            <p style="color: #475569; line-height: 1.6;">
              Este código expira en <strong>10 minutos</strong>.
            </p>
            <p style="color: #94a3b8; font-size: 14px; margin-top: 20px;">
              No compartas este código con nadie. Si no solicitaste este código, puedes ignorar este correo.
            </p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 30px 0;">
            <p style="color: #94a3b8; font-size: 12px;">
              ByeBut - Protegiendo la privacidad de tu familia<br>
              Este es un mensaje automático, por favor no responder.
            </p>
          </div>
        `,
      };

      // Send email with exponential retry
      const maxRetries = 3;
      let lastError: any;

      for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
          await sgMail.send(msg);
          logger.info('[Consent] Verification email sent', {
            email,
            consentType,
            attempt: attempt + 1,
          });
          lastError = null;
          break; // Success - exit retry loop
        } catch (sendError) {
          lastError = sendError;
          const retryDelay = Math.pow(2, attempt) * 1000; // Exponential backoff: 1s, 2s, 4s

          if (attempt < maxRetries - 1) {
            logger.warn('[Consent] Email send failed, retrying', {
              email,
              attempt: attempt + 1,
              nextRetryMs: retryDelay,
              error: sendError,
            });
            // Wait before retrying
            await new Promise((resolve) => setTimeout(resolve, retryDelay));
          } else {
            logger.error('[Consent] Email send failed after all retries', {
              email,
              attempts: maxRetries,
              error: sendError,
            });
          }
        }
      }

      if (lastError) {
        // Log this as a failed email send but don't block verification code generation
        // Columnas reales de audit_log (ver migración ghost_tables_restore):
        // no existen actor_type/resource_type/action y `success` es NOT NULL —
        // el insert anterior fallaba siempre en silencio.
        await supabaseAdmin.from('audit_log').insert({
          event_type: 'email_send_failed',
          event_timestamp: new Date().toISOString(),
          success: false,
          failure_reason: (lastError as Error).message,
          additional_metadata: {
            email,
            consent_type: consentType,
            actor_type: 'system',
            resource_type: 'email_verification',
            action: 'send_email',
            max_retries: maxRetries,
          },
        });
      }
    } else {
      logger.info('[Consent] Email NOT sent (SendGrid not configured)', { email, code });
    }

    res.status(200).json({
      message: 'Verification email sent',
      expiresIn: 600,
    });
  } catch (error) {
    logger.error('[Consent] Send verification email error', error);
    res.status(500).json({ error: 'SEND_EMAIL_FAILED' });
  }

  return;
});

/**
 * POST /api/consent/verify-email
 * Verifica código 6-digit
 * Body: { email: string, code: string }
 */
router.post('/verify-email', async (req: Request, res: Response) => {
  try {
    const { email, code } = req.body;

    // Buscar en Redis
    const verificationKey = `email_verification:${email}:${code}`;
    let data: { email: string; consentType: string; createdAt: number } | null = null;

    const redis = getRedisClient();
    if (redis) {
      const cachedData = await redis.get(verificationKey);
      if (cachedData && typeof cachedData === 'string') {
        data = JSON.parse(cachedData) as { email: string; consentType: string; createdAt: number };
      }
    } else {
      data = emailVerificationStore.get(verificationKey) || null;
    }

    if (!data) {
      return res.status(400).json({ error: 'Invalid or expired code' });
    }

    // Marcar como verificado en Supabase
    const userId = req.user?.id;

    if (userId) {
      // Insertar registro de verificación de email
      await supabaseAdmin.from('user_email_verifications').upsert(
        {
          user_id: userId,
          email,
          verified_at: new Date().toISOString(),
          ip_address: extractIp(req),
          user_agent: req.headers['user-agent'] ?? null,
        },
        {
          onConflict: 'user_id,email',
        }
      );
    }

    // Limpiar key de verificación
    if (redis) {
      await redis.del(verificationKey);
    } else {
      emailVerificationStore.delete(verificationKey);
    }

    res.status(200).json({
      message: 'Email verified successfully',
      email,
    });
  } catch (error) {
    logger.error('[Consent] Verify email error', error);
    res.status(500).json({ error: 'VERIFY_FAILED' });
  }

  return;
});

// ────────────────────────────────────────────────────────────────────────────
// Consent Management Endpoints (Require auth)
// ────────────────────────────────────────────────────────────────────────────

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
    const active = consents.filter((c) => c.is_active);
    const history = consents.filter((c) => !c.is_active);

    res.status(200).json({
      consents: {
        active: active.map((c) => ({
          id: c.id,
          consentType: c.consent_type,
          label: CONSENT_LABELS[c.consent_type as ConsentType] || c.consent_type,
          documentVersion: c.document_version,
          acceptedAt: c.accepted_at,
          additionalMetadata: c.additional_metadata,
        })),
        history: history.map((c) => ({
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
      // Same version already accepted — return it.
      // Self-heal del espejo legacy por si un accept anterior falló al espejar.
      void Promise.allSettled([
        mirrorGrantToLegacyConsents(
          userId,
          consentType,
          documentVersion,
          extractIp(req),
          req.headers['user-agent'] ?? null
        ),
        mirrorDataConsentRecord(userId, consentType, documentVersion, extractIp(req), true),
      ]);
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

    // Insert new consent record (trigger will auto-revoke previous).
    // is_active debe ser true explícito: la columna no tiene default y
    // hasRemoteStorageConsent filtra is_active=true — sin esto el consent
    // queda inactivo y device register responde CONSENT_REQUIRED.
    // Registro verificable (LEGAL_COMPLIANCE_STATUS): huella del
    // documento aceptado + método de verificación + email confirmado.
    const documentHash = createHash('sha256')
      .update(`${consentType}:${documentVersion}`)
      .digest('hex');
    const verificationMethod = 'authenticated_session_jwt';
    const emailVerified =
      (req.user as { email_confirmed_at?: string | null } | undefined)?.email_confirmed_at != null;

    const { data, error } = await supabaseAdmin
      .from('user_consents')
      .insert({
        user_id: userId,
        consent_type: consentType,
        document_version: documentVersion,
        is_active: true,
        ip_address: extractIp(req),
        user_agent: req.headers['user-agent'] ?? null,
        document_hash: documentHash,
        verification_method: verificationMethod,
        email_verified: emailVerified,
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

    // Espejos best-effort en los otros dos stores (GDPR: un accept en
    // user_consents debe verse igual en `consents` y, para data_sharing,
    // en `data_consent_records`). No bloquean la respuesta.
    const reqIp = extractIp(req);
    const reqUa = req.headers['user-agent'] ?? null;
    await Promise.allSettled([
      mirrorGrantToLegacyConsents(userId, consentType, documentVersion, reqIp, reqUa),
      mirrorDataConsentRecord(userId, consentType, documentVersion, reqIp, true),
    ]);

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

    // Espejo en tabla legacy `consents` (best-effort, no bloquea)
    await mirrorRevokeToLegacyConsents(userId, consentType);
    // Espejo en data_consent_records si el tipo es data_sharing (opt-out
    // de la data economy — mismo efecto que revokeDataConsent).
    await mirrorDataConsentRecord(userId, consentType, '', extractIp(req), false);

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

/**
 * POST /api/consent/oppose
 * Oponerse al tratamiento de datos (GDPR Art. 21)
 * Body: { consentType, reason? }
 */
router.post('/oppose', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { consentType, reason } = req.body || {};

    // Validate consent type
    if (!consentType || !VALID_CONSENT_TYPES.includes(consentType)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `consentType must be one of: ${VALID_CONSENT_TYPES.join(', ')}`,
      });
      return;
    }

    // For marketing and data_sharing, we can process immediately
    if (consentType === 'marketing_emails' || consentType === 'data_sharing') {
      // Check if there's an active consent
      const { data: activeConsent } = await supabaseAdmin
        .from('user_consents')
        .select('id, additional_metadata')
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

      // Revoke: soft-delete by setting is_active=false with opposition flag
      const { data, error } = await supabaseAdmin
        .from('user_consents')
        .update({
          is_active: false,
          revoked_at: new Date().toISOString(),
          additional_metadata: {
            ...(activeConsent.additional_metadata || {}),
            opposed: true,
            opposition_reason: reason,
            opposition_at: new Date().toISOString(),
          },
        })
        .eq('id', activeConsent.id)
        .select()
        .single();

      if (error) {
        logger.error('[Consent] Oppose failed', error, { userId, consentType });
        res.status(400).json({ error: 'OPPOSE_FAILED', message: error.message });
        return;
      }

      // Espejo en tabla legacy `consents` (best-effort, no bloquea)
      await mirrorRevokeToLegacyConsents(userId, consentType);
      // Oposición a data_sharing = opt-out de la data economy.
      await mirrorDataConsentRecord(userId, consentType, '', extractIp(req), false);

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'consent_opposed',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: {
          consent_type: consentType,
          reason,
          action: 'consent_oppose',
        },
      });

      logger.info('[Consent] Opposed', { userId, consentType, reason });

      res.status(200).json({
        message: 'Opposition registered successfully',
        consent: {
          id: data.id,
          consentType: data.consent_type,
          documentVersion: data.document_version,
          revokedAt: data.revoked_at,
          opposed: true,
          oppositionReason: reason,
        },
      });
      return;
    }

    // For other consents, we can only revoke (not oppose)
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Opposition only available for marketing_emails and data_sharing',
    });
  } catch (error) {
    logger.error('[Consent] Oppose error', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to oppose consent' });
  }
});

export default router;

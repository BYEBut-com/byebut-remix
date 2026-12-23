/**
 * ByeBut Backend – Audit Logger Service
 *
 * Centraliza la escritura de eventos de seguridad en la tabla audit_log.
 * Evita duplicar lógica en cada ruta y garantiza formato consistente.
 *
 * Uso:
 *   import { auditLog } from '../services/auditLogger.js';
 *   await auditLog(supabaseAdmin, { userId, eventType: 'login_success', ... });
 */

import { Request } from 'express';
import { SupabaseClient } from '@supabase/supabase-js';

export type AuditEventType =
  | 'login_success'
  | 'login_failure'
  | 'login_mfa_challenge'
  | 'login_mfa_failure'
  | 'logout'
  | 'register_success'
  | 'register_failure'
  | 'token_refresh'
  | 'token_refresh_failure'
  | 'unauthorized_access'
  | 'glyph_consumed'
  | 'consent_accepted'
  | 'consent_revoked'
  | 'consent_opposed'
  | 'data_exported'
  | 'deletion_requested'
  | 'deletion_cancelled'
  | 'webhook_delivery'
  | 'relay_session_create'
  | 'relay_session_close'
  | 'device_register'
  | 'device_unregister'
  | 'device_pause'
  | 'device_resume'
  | 'enforcement_status_check'
  | 'child_device_registered'
  | 'child_device_linked'
  | 'child_device_paused'
  | 'child_device_resumed'
  | 'child_device_deleted'
  | 'child_profile_created'
  | 'child_profile_updated'
  | 'child_profile_deleted'
  | 'extra_time_added'
  | 'device_heartbeat_success'
  | 'device_screen_time_reported'
  | 'unlock_token_issued'
  | 'unlock_token_invalidated'
  | 'device_command_enqueued'
  | 'autorouter_route'
  | 'autorouter_feedback'
  | 'autorouter_approve'
  | 'autorouter_reject'
  | 'autorouter_learning'
  | 'device_command_acked'
  | 'device_force_reconciled'
  | 'binary_checksum_mismatch'
  | 'permission_request_created'
  | 'permission_request_responded'
  | 'oauth_login_success'
  | 'oauth_register_success'
  | 'oauth_login_failure'
  | 'oauth_register_failure'
  | 'binary_downloaded'
  | 'binary_integrity_verified'
  | 'otp_send_success'
  | 'otp_send_failure'
  | 'otp_verify_success'
  | 'otp_verify_failure'
  | 'otp_resend_success'
  | 'otp_resend_failure'
  | 'profile_updated'
  | 'password_changed'
  | 'phone_verified'
  | 'swarm_status_check'
  | 'swarm_autonomy_changed'
  | 'swarm_event_dispatched'
  | 'swarm_decision_approved'
  | 'swarm_decision_rejected'
  | 'swarm_decision_feedback'
  | 'curfew_rule_created'
  | 'curfew_rule_updated'
  | 'curfew_rule_deleted'
  | 'curfew_override_created'
  | 'curfew_override_cancelled'
  | 'report_created'
  | 'report_updated'
  | 'report_deleted'
  | 'report_generated'
  | 'report_scheduled'
  | 'device_rule_created'
  | 'device_rule_updated'
  | 'device_rule_deleted'
  | 'metaverse_command_executed'
  | 'user_created_bulk_import'
  | 'bulk_import_completed'
  | 'sso_configured'
  | 'sso_disabled'
  | 'signup_success'
  | 'signup_failure'
  | 'checkout_success'
  | 'checkout_failure'
  | 'age_verification'
  | 'parental_consent'
  | 'parent_requested_minor_deletion'
  | 'admin_processed_minor_deletions'
  | 'minor_data_deletion_requested'
  | 'minor_data_deletion_cancelled'
  | 'minor_retention_policy_updated'
  | 'rls_policy_check'
  | 'rls_compliance_audit'
  | 'dpa_compliance'
  | 'device_token_generated'
  | 'device_token_unauthorized'
  | 'storage_mode_changed'
  | 'device_heartbeat_received'
  | 'device_registration_success'
  | 'device_registration_failure'
  | 'chain_anchor_success'
  | 'chain_anchor_failed'
  | 'ip_report_received';

export interface AuditLogEntry {
  userId?: string | null;
  deviceId?: string | null;
  eventType: AuditEventType;
  ipAddress?: string | null;
  userAgent?: string | null;
  success: boolean;
  failureReason?: string | null;
  additionalMetadata?: Record<string, unknown> | null;
}

/**
 * Escribe un evento de auditoría en la tabla audit_log.
 * Fire-and-forget seguro: nunca lanza ni corta el flujo principal.
 */
export async function auditLog(supabase: SupabaseClient, entry: AuditLogEntry): Promise<void> {
  const auditRow = {
    user_id: entry.userId ?? null,
    device_id: entry.deviceId ?? null,
    event_type: entry.eventType,
    ip_address: entry.ipAddress ?? null,
    user_agent: entry.userAgent ?? null,
    success: entry.success,
    failure_reason: entry.failureReason ?? null,
    additional_metadata: entry.additionalMetadata ?? null,
    event_timestamp: new Date().toISOString(),
  };

  try {
    const { error } = await supabase.from('audit_log').insert(auditRow);

    if (error) {
      if (error.message.includes('additional_metadata') && error.message.includes('schema cache')) {
        const { additional_metadata: _metadata, ...legacyAuditRow } = auditRow;
        const legacyResult = await supabase.from('audit_log').insert(legacyAuditRow);
        if (!legacyResult.error) {
          console.warn(
            '[AuditLog] Stored event without additional_metadata because the remote schema is outdated.'
          );
          return;
        }
      }

      // No relanzamos: el audit log nunca debe interrumpir el flujo de auth
      console.error('[AuditLog] Failed to write audit event:', error.message, {
        eventType: entry.eventType,
        userId: entry.userId,
      });
    }
  } catch (err) {
    console.error('[AuditLog] Unexpected error writing audit event:', err);
  }
}

/**
 * Extrae la IP del cliente de la request de Express.
 * Considera proxies (X-Forwarded-For) para ambientes con load balancer.
 */
export function extractIp(req: Pick<Request, 'ip' | 'headers'>): string | null {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const first = Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0];
    if (first) {
      return first.trim();
    }
  }
  return req.ip ?? null;
}

/**
 * Log específico para age verification
 */
export async function logAgeVerification(
  supabase: SupabaseClient,
  entry: Omit<AuditLogEntry, 'eventType'> & { age?: number; birthDate?: string }
): Promise<void> {
  await auditLog(supabase, {
    ...entry,
    eventType: 'age_verification',
    additionalMetadata: {
      ...entry.additionalMetadata,
      age: entry.age,
      birthDate: entry.birthDate,
    },
  });
}

/**
 * Log específico para parental consent
 */
export async function logParentalConsent(
  supabase: SupabaseClient,
  entry: Omit<AuditLogEntry, 'eventType'> & { consentType?: string; parentId?: string }
): Promise<void> {
  await auditLog(supabase, {
    ...entry,
    eventType: 'parental_consent',
    additionalMetadata: {
      ...entry.additionalMetadata,
      consentType: entry.consentType,
      parentId: entry.parentId,
    },
  });
}

/**
 * Log específico para cambio de storage mode
 */
export async function logStorageModeChange(
  supabase: SupabaseClient,
  entry: Omit<AuditLogEntry, 'eventType'> & {
    deviceId: string;
    oldMode?: string;
    newMode: string;
  }
): Promise<void> {
  await auditLog(supabase, {
    ...entry,
    eventType: 'storage_mode_changed',
    additionalMetadata: {
      ...entry.additionalMetadata,
      deviceId: entry.deviceId,
      oldMode: entry.oldMode,
      newMode: entry.newMode,
    },
  });
}

/**
 * Log específico para heartbeat de device
 */
export async function logDeviceHeartbeat(
  supabase: SupabaseClient,
  entry: Omit<AuditLogEntry, 'eventType'> & {
    deviceId: string;
    status: string;
    batteryLevel?: number;
  }
): Promise<void> {
  await auditLog(supabase, {
    ...entry,
    eventType: 'device_heartbeat_received',
    additionalMetadata: {
      ...entry.additionalMetadata,
      deviceId: entry.deviceId,
      status: entry.status,
      batteryLevel: entry.batteryLevel,
    },
  });
}

/**
 * Log específico para registro de device
 */
export async function logDeviceRegistration(
  supabase: SupabaseClient,
  entry: Omit<AuditLogEntry, 'eventType'> & {
    deviceId: string;
    deviceType: string;
    storageMode: string;
  }
): Promise<void> {
  await auditLog(supabase, {
    ...entry,
    eventType: entry.success ? 'device_registration_success' : 'device_registration_failure',
    additionalMetadata: {
      ...entry.additionalMetadata,
      deviceId: entry.deviceId,
      deviceType: entry.deviceType,
      storageMode: entry.storageMode,
    },
  });
}

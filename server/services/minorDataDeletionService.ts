/**
 * Minor Data Deletion Service - COPPA/GDPR Compliance
 *
 * Purpose:
 * - Handle deletion requests for minor data (COPPA/GDPR)
 * - Implement soft delete with audit trail
 * - Support parent/legal guardian deletion requests
 * - Manage retention policies for minor data
 * - Coordinate with existing deletion service
 *
 * Requirements: P0 - COPPA/GDPR Data Protection for Minors
 */

import { createClient } from '@supabase/supabase-js';
import { auditLog, extractIp } from './auditLogger.js';
import type { AuditLogEntry } from './auditLogger.js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Deletion request types for minors
 */
export type MinorDeletionRequester =
  'user' | 'parent' | 'legal_guardian' | 'admin' | 'legal_authority';

/**
 * Deletion reason categories
 */
export type DeletionReason =
  | 'parent_request'
  | 'user_request'
  | 'legal_requirement'
  | 'compliance_violation'
  | 'age_threshold_reached'
  | 'other';

/**
 * Minor data deletion request
 */
export interface MinorDeletionRequest {
  userId: string;
  requestedBy: MinorDeletionRequester;
  requesterEmail?: string;
  requesterRelation?: string; // For parent/guardian: "father", "mother", "legal_guardian", etc.
  reason: DeletionReason;
  reasonDetails?: string;
  legalReference?: string; // For legal_authority requests
  immediate?: boolean; // Skip grace period for legal requirements
}

/**
 * Minor data deletion result
 */
export interface MinorDeletionResult {
  success: boolean;
  deletionId?: string;
  softDeletedAt?: string;
  scheduledPermanentDeletion?: string;
  gracePeriodEndsAt?: string | null;
  error?: string;
  complianceNotes?: string;
}

/**
 * Retention policy for minor data
 */
export interface RetentionPolicy {
  policy: 'standard' | 'minor_extended' | 'parent_controlled' | 'legal_hold';
  retentionUntil?: string;
  reason?: string;
}

/**
 * Request deletion of minor data
 */
export async function requestMinorDataDeletion(
  request: MinorDeletionRequest,
  ipAddress?: string,
  userAgent?: string
): Promise<MinorDeletionResult> {
  try {
    // Verify user exists and is a minor
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, email, display_name, is_minor, birth_date, soft_deleted')
      .eq('id', request.userId)
      .single();

    if (profileError || !profile) {
      return {
        success: false,
        error: 'User not found',
      };
    }

    if (!profile.is_minor) {
      return {
        success: false,
        error: 'User is not a minor. Use standard deletion endpoint.',
        complianceNotes: 'This endpoint is specifically for COPPA/GDPR minor data protection',
      };
    }

    if (profile.soft_deleted) {
      return {
        success: false,
        error: 'User data already marked for deletion',
      };
    }

    // Determine grace period based on requester type
    const gracePeriodDays = request.immediate
      ? 0
      : request.requestedBy === 'legal_authority'
        ? 0
        : request.requestedBy === 'parent'
          ? 7
          : 30; // Standard GDPR grace period

    // Call database function to request deletion.
    // grace_period_days_param alinea data_retention_until de la DB con el
    // grace period que el service calcula (0 immediate/legal, 7 parent, 30 resto).
    const { data, error } = await supabase.rpc('request_minor_data_deletion', {
      user_id_param: request.userId,
      requested_by_param: request.requestedBy,
      reason_param: `${request.reason}: ${request.reasonDetails || ''}`,
      grace_period_days_param: gracePeriodDays,
    });

    if (error) {
      console.error('[MinorDataDeletion] ❌ Failed to request deletion:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    // rpc RETURNS TABLE → supabase entrega array de filas; aceptar también
    // escalar/objeto único por compatibilidad con versiones previas de la RPC.
    const result: any = Array.isArray(data) ? data[0] : data;
    const gracePeriodEndsAt =
      gracePeriodDays > 0
        ? new Date(Date.now() + gracePeriodDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

    // Log deletion request
    const auditEntry: AuditLogEntry = {
      userId: request.userId,
      eventType: 'minor_data_deletion_requested',
      ipAddress: ipAddress || 'system',
      userAgent: userAgent || null,
      success: true,
      additionalMetadata: {
        requestedBy: request.requestedBy,
        requesterEmail: request.requesterEmail,
        requesterRelation: request.requesterRelation,
        reason: request.reason,
        reasonDetails: request.reasonDetails,
        legalReference: request.legalReference,
        gracePeriodDays,
        isImmediate: request.immediate,
        compliance: 'COPPA/GDPR - Minor data deletion request',
        minorAge: profile.birth_date
          ? new Date().getFullYear() - new Date(profile.birth_date).getFullYear()
          : null,
      },
    };
    await auditLog(supabase, auditEntry);

    console.log(
      `[MinorDataDeletion] ✅ Deletion requested for minor ${request.userId} by ${request.requestedBy}`
    );

    return {
      success: true,
      deletionId: request.userId,
      softDeletedAt: result?.soft_deleted_at,
      scheduledPermanentDeletion: gracePeriodEndsAt ?? undefined,
      // Preserve null explicitly: null = no grace period (immediate), undefined = not applicable
      gracePeriodEndsAt,
      complianceNotes: `Minor data marked for deletion. ${gracePeriodDays > 0 ? `Grace period: ${gracePeriodDays} days.` : 'Immediate deletion processed.'}`,
    };
  } catch (error: any) {
    console.error('[MinorDataDeletion] ❌ Error requesting deletion:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Get minor data deletion status
 */
export async function getMinorDeletionStatus(userId: string): Promise<{
  success: boolean;
  status?: {
    isMinor: boolean;
    softDeleted: boolean;
    softDeletedAt?: string;
    deletionRequestedBy?: string;
    deletionReason?: string;
    retentionPolicy?: string;
    retentionUntil?: string;
    canCancel?: boolean;
  };
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(
        'is_minor, soft_deleted, soft_deleted_at, deletion_requested_by, deletion_reason, data_retention_policy, data_retention_until'
      )
      .eq('id', userId)
      .single();

    if (error || !data) {
      return {
        success: false,
        error: 'User not found',
      };
    }

    // Determine if deletion can be cancelled (within grace period)
    const canCancel =
      data.soft_deleted &&
      data.soft_deleted_at &&
      new Date(data.soft_deleted_at) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    return {
      success: true,
      status: {
        isMinor: data.is_minor,
        softDeleted: data.soft_deleted,
        softDeletedAt: data.soft_deleted_at,
        deletionRequestedBy: data.deletion_requested_by,
        deletionReason: data.deletion_reason,
        retentionPolicy: data.data_retention_policy,
        retentionUntil: data.data_retention_until,
        canCancel,
      },
    };
  } catch (error: any) {
    console.error('[MinorDataDeletion] ❌ Error getting deletion status:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Cancel minor data deletion (during grace period)
 */
export async function cancelMinorDeletion(
  userId: string,
  cancelledBy: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('soft_deleted, soft_deleted_at')
      .eq('id', userId)
      .single();

    if (error || !profile) {
      return {
        success: false,
        error: 'User not found',
      };
    }

    if (!profile.soft_deleted) {
      return {
        success: false,
        error: 'No active deletion request to cancel',
      };
    }

    // Check if within grace period (7 days)
    if (profile.soft_deleted_at) {
      const deletionDate = new Date(profile.soft_deleted_at);
      const gracePeriodEnd = new Date(deletionDate.getTime() + 7 * 24 * 60 * 60 * 1000);

      if (new Date() > gracePeriodEnd) {
        return {
          success: false,
          error: 'Grace period has expired. Deletion cannot be cancelled.',
        };
      }
    }

    // Cancel deletion
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        soft_deleted: false,
        soft_deleted_at: null,
        deletion_requested_by: null,
        deletion_reason: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (updateError) {
      return {
        success: false,
        error: updateError.message,
      };
    }

    // Log cancellation
    await auditLog(supabase, {
      userId,
      eventType: 'minor_data_deletion_cancelled',
      ipAddress: 'system',
      userAgent: null,
      success: true,
      additionalMetadata: {
        cancelledBy,
        reason,
        compliance: 'COPPA/GDPR - Minor data deletion cancelled during grace period',
      },
    } satisfies AuditLogEntry);

    console.log(`[MinorDataDeletion] ✅ Deletion cancelled for minor ${userId}`);

    return { success: true };
  } catch (error: any) {
    console.error('[MinorDataDeletion] ❌ Error cancelling deletion:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Set retention policy for minor data
 */
export async function setMinorRetentionPolicy(
  userId: string,
  policy: RetentionPolicy
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('is_minor, birth_date')
      .eq('id', userId)
      .single();

    if (error || !profile) {
      return {
        success: false,
        error: 'User not found',
      };
    }

    if (!profile.is_minor) {
      return {
        success: false,
        error: 'User is not a minor',
      };
    }

    // Calculate retention until date if not provided
    let retentionUntil = policy.retentionUntil;
    if (!retentionUntil && profile.birth_date) {
      switch (policy.policy) {
        case 'minor_extended':
          // Retain until 18th birthday + 1 year
          retentionUntil = new Date(
            new Date(profile.birth_date).getTime() + 19 * 365 * 24 * 60 * 60 * 1000
          ).toISOString();
          break;
        case 'parent_controlled':
          // Retain until 18th birthday + 6 months
          retentionUntil = new Date(
            new Date(profile.birth_date).getTime() + 18.5 * 365 * 24 * 60 * 60 * 1000
          ).toISOString();
          break;
        case 'legal_hold':
          // No expiration
          retentionUntil = undefined;
          break;
        default:
          // Standard: 18th birthday
          retentionUntil = new Date(
            new Date(profile.birth_date).getTime() + 18 * 365 * 24 * 60 * 60 * 1000
          ).toISOString();
      }
    }

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        data_retention_policy: policy.policy,
        data_retention_until: retentionUntil,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (updateError) {
      return {
        success: false,
        error: updateError.message,
      };
    }

    // Log policy change
    await auditLog(supabase, {
      userId,
      eventType: 'minor_retention_policy_updated',
      ipAddress: 'system',
      userAgent: null,
      success: true,
      additionalMetadata: {
        policy: policy.policy,
        retentionUntil,
        reason: policy.reason,
        compliance: 'COPPA/GDPR - Minor data retention policy updated',
      },
    } satisfies AuditLogEntry);

    console.log(
      `[MinorDataDeletion] ✅ Retention policy updated for minor ${userId}: ${policy.policy}`
    );

    return { success: true };
  } catch (error: any) {
    console.error('[MinorDataDeletion] ❌ Error setting retention policy:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Get all minors with active retention policies
 */
export async function getMinorsWithRetentionPolicies(): Promise<{
  success: boolean;
  minors?: Array<{
    userId: string;
    email: string;
    displayName: string;
    birthDate: string;
    policy: string;
    retentionUntil: string;
    actionRequired: string;
  }>;
  error?: string;
}> {
  try {
    const { data, error } = await supabase.rpc('check_retention_policies');

    if (error) {
      return {
        success: false,
        error: error.message,
      };
    }

    // Enrich with user details
    const enrichedMinors = await Promise.all(
      (data || []).map(async (item: any) => {
        const { data: profile } = await supabase
          .from('profiles')
          .select('email, display_name, birth_date')
          .eq('id', item.user_id)
          .single();

        return {
          userId: item.user_id,
          email: profile?.email || 'unknown',
          displayName: profile?.display_name || 'Unknown',
          birthDate: profile?.birth_date || null,
          policy: item.policy,
          retentionUntil: item.retention_until,
          actionRequired: item.action_required,
        };
      })
    );

    return {
      success: true,
      minors: enrichedMinors,
    };
  } catch (error: any) {
    console.error('[MinorDataDeletion] ❌ Error getting minors with retention policies:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Process permanent deletion for minors past retention period
 */
export async function processPermanentMinorDeletions(): Promise<{
  success: boolean;
  processedCount: number;
  error?: string;
}> {
  try {
    const { data: minors, error } = await supabase
      .from('profiles')
      .select('id')
      .eq('is_minor', true)
      .eq('soft_deleted', true)
      .lt('data_retention_until', new Date().toISOString());

    if (error) {
      return {
        success: false,
        processedCount: 0,
        error: error.message,
      };
    }

    let processedCount = 0;

    for (const minor of minors || []) {
      const { error: deleteError } = await supabase.rpc('permanent_minor_data_deletion', {
        user_id_param: minor.id,
      });

      if (!deleteError) {
        processedCount++;
        console.log(`[MinorDataDeletion] ✅ Permanently deleted data for minor ${minor.id}`);
      } else {
        console.error(`[MinorDataDeletion] ❌ Failed to delete minor ${minor.id}:`, deleteError);
      }
    }

    return {
      success: true,
      processedCount,
    };
  } catch (error: any) {
    console.error('[MinorDataDeletion] ❌ Error processing permanent deletions:', error);
    return {
      success: false,
      processedCount: 0,
      error: error.message,
    };
  }
}

export default {
  requestMinorDataDeletion,
  getMinorDeletionStatus,
  cancelMinorDeletion,
  setMinorRetentionPolicy,
  getMinorsWithRetentionPolicies,
  processPermanentMinorDeletions,
};

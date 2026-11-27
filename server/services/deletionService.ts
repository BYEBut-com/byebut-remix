/**
 * Deletion Service - GDPR Art. 17
 *
 * Purpose:
 * - Handle deletion requests with grace period (7 days default)
 * - Retry logic with exponential backoff
 * - Admin escalation after 3 failures
 *
 * Requirements: P0 - GDPR Art. 17 (Right to Erasure)
 */

import { createClient } from '@supabase/supabase-js';
import { sendDeletionNotification, sendDeletionCancellationEmail } from './emailService.js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

export interface CreateDeletionRequestOptions {
  userId: string;
  requestedBy?: 'user' | 'admin' | 'system' | 'legal';
  gracePeriodDays?: number;
  adminNotes?: string;
}

export interface DeletionRequestResult {
  success: boolean;
  requestId?: string;
  gracePeriodEndsAt?: string;
  error?: string;
}

/**
 * Create deletion request
 */
export async function createDeletionRequest(
  options: CreateDeletionRequestOptions
): Promise<DeletionRequestResult> {
  try {
    const { userId, requestedBy = 'user', gracePeriodDays = 7, adminNotes } = options;

    // Check if active deletion request already exists
    const { data: existing } = await supabase
      .from('deletion_requests')
      .select('id')
      .eq('user_id', userId)
      .in('status', ['pending', 'pending_deletion', 'processing'])
      .single();

    if (existing) {
      return {
        success: false,
        error: `Active deletion request already exists for user ${userId}`,
      };
    }

    // Call database function to create deletion request
    const { data, error } = await supabase.rpc('create_deletion_request', {
      user_id_param: userId,
      requested_by_param: requestedBy,
      grace_period_days_param: gracePeriodDays,
      admin_notes_param: adminNotes,
    });

    if (error) {
      console.error('[Deletion] ❌ Failed to create deletion request:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    // La RPC devuelve TABLE(...) → supabase entrega un array de filas.
    // Aceptar tanto fila única como escalar por compatibilidad con prod.
    const requestId = Array.isArray(data) ? data[0]?.id : data;
    if (!requestId) {
      return {
        success: false,
        error: 'create_deletion_request returned no request id',
      };
    }
    const gracePeriodEndsAt = new Date(
      Date.now() + gracePeriodDays * 24 * 60 * 60 * 1000
    ).toISOString();

    console.log(
      `[Deletion] ✅ Created deletion request: ${requestId} (grace period: ${gracePeriodDays} days)`
    );

    // Send notification email
    try {
      // Get user email
      const { data: userData } = await supabase.auth.admin.getUserById(userId);
      if (userData?.user?.email) {
        await sendDeletionNotification(
          userData.user.email,
          requestedBy,
          new Date(gracePeriodEndsAt)
        );
      }
    } catch (emailError) {
      console.error('[Deletion] ⚠️ Failed to send notification email:', emailError);
      // Don't fail the deletion request if email fails
    }

    return {
      success: true,
      requestId,
      gracePeriodEndsAt,
    };
  } catch (error: any) {
    console.error('[Deletion] ❌ Error creating deletion request:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Cancel deletion request (during grace period)
 */
export async function cancelDeletionRequest(
  requestId: string,
  cancelledBy: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Call database function to cancel deletion request
    const { data, error } = await supabase.rpc('cancel_deletion_request', {
      request_id_param: requestId,
      cancelled_by_param: cancelledBy,
      cancellation_reason_param: reason,
    });

    if (error) {
      console.error('[Deletion] ❌ Failed to cancel deletion request:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    console.log(`[Deletion] ✅ Cancelled deletion request: ${requestId}`);

    // Send notification email
    try {
      // Get user email from deletion request
      const { data: deletionRequest } = await supabase
        .from('deletion_requests')
        .select('user_id')
        .eq('id', requestId)
        .single();

      if (deletionRequest?.user_id) {
        const { data: userData } = await supabase.auth.admin.getUserById(deletionRequest.user_id);
        if (userData?.user?.email) {
          await sendDeletionCancellationEmail(userData.user.email, reason);
        }
      }
    } catch (emailError) {
      console.error('[Deletion] ⚠️ Failed to send cancellation email:', emailError);
      // Don't fail the cancellation if email fails
    }

    return {
      success: true,
    };
  } catch (error: any) {
    console.error('[Deletion] ❌ Error cancelling deletion request:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Get deletion request status
 */
export async function getDeletionRequestStatus(requestId: string): Promise<{
  success: boolean;
  status?: string;
  gracePeriodEndsAt?: string;
  canCancel?: boolean;
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('deletion_requests')
      .select('status, grace_period_ends_at, requested_at')
      .eq('id', requestId)
      .single();

    if (error || !data) {
      return {
        success: false,
        error: 'Deletion request not found',
      };
    }

    const canCancel = ['pending', 'pending_deletion'].includes(data.status);

    return {
      success: true,
      status: data.status,
      gracePeriodEndsAt: data.grace_period_ends_at,
      canCancel,
    };
  } catch (error: any) {
    console.error('[Deletion] ❌ Error getting deletion request status:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Process pending deletions (called by cron job)
 */
export async function processPendingDeletions(): Promise<{
  success: boolean;
  processedCount: number;
  failedCount: number;
  details: any[];
}> {
  try {
    // Call database function to process deletions
    const { data, error } = await supabase.rpc('process_pending_deletions');

    if (error) {
      console.error('[Deletion] ❌ Failed to process pending deletions:', error);
      return {
        success: false,
        processedCount: 0,
        failedCount: 0,
        details: [],
      };
    }

    const result = data[0];

    console.log(
      `[Deletion] ✅ Processed ${result.processed_count} deletions, ${result.failed_count} failed`
    );

    return {
      success: true,
      processedCount: result.processed_count,
      failedCount: result.failed_count,
      details: result.details,
    };
  } catch (error: any) {
    console.error('[Deletion] ❌ Error processing pending deletions:', error);
    return {
      success: false,
      processedCount: 0,
      failedCount: 0,
      details: [],
    };
  }
}

/**
 * Get failed deletion requests (for admin escalation)
 */
export async function getFailedDeletionRequests(): Promise<{
  success: boolean;
  requests: any[];
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('deletion_requests')
      .select('*')
      .eq('status', 'failed')
      .order('requested_at', { ascending: true });

    if (error) {
      console.error('[Deletion] ❌ Failed to get failed deletion requests:', error);
      return {
        success: false,
        requests: [],
        error: error.message,
      };
    }

    return {
      success: true,
      requests: data || [],
    };
  } catch (error: any) {
    console.error('[Deletion] ❌ Error getting failed deletion requests:', error);
    return {
      success: false,
      requests: [],
      error: error.message,
    };
  }
}

/**
 * Manually retry failed deletion request (admin action)
 */
export async function retryDeletionRequest(
  requestId: string,
  adminId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Reset status to pending_deletion and clear error
    const { error } = await supabase
      .from('deletion_requests')
      .update({
        status: 'pending_deletion',
        last_error: null,
        next_retry_at: new Date().toISOString(),
        admin_notes: `Manually retried by admin ${adminId} at ${new Date().toISOString()}`,
      })
      .eq('id', requestId);

    if (error) {
      console.error('[Deletion] ❌ Failed to retry deletion request:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    console.log(`[Deletion] ✅ Manually retried deletion request: ${requestId}`);

    // Trigger processing
    await processPendingDeletions();

    return {
      success: true,
    };
  } catch (error: any) {
    console.error('[Deletion] ❌ Error retrying deletion request:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

export default {
  createDeletionRequest,
  cancelDeletionRequest,
  getDeletionRequestStatus,
  processPendingDeletions,
  getFailedDeletionRequests,
  retryDeletionRequest,
};

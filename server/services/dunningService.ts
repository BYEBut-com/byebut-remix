/**
 * Dunning Service - Payment Failure Recovery System
 *
 * Purpose:
 * - Automatically retry failed payments using smart escalation
 * - Track dunning state and retry attempts
 * - Send notifications for payment failures
 * - Provide admin tools for managing at-risk subscriptions
 *
 * Requirements: CRITICAL - Revenue recovery and churn reduction
 *
 * Retry Strategy:
 * - Day 1: First retry (24h after failure)
 * - Day 3: Second retry (72h after failure)
 * - Day 7: Final retry (168h after failure)
 * - After Day 7: Mark subscription as cancelled/dunning_expired
 */

import { supabaseAdmin } from './supabaseClient.js';
import { sendEmail } from './emailService.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface DunningState {
  subscriptionId: string;
  userId: string;
  status: 'active' | 'past_due' | 'dunning_in_progress' | 'dunning_expired' | 'cancelled';
  currentPeriodEnd: string;
  lastPaymentDate?: string;
  lastPaymentAmount?: number;
  failedPaymentCount: number;
  lastFailureDate?: string;
  nextRetryDate?: string;
  retrySchedule: DunningRetryAttempt[];
  metadata?: Record<string, unknown>;
}

export interface DunningRetryAttempt {
  attemptNumber: number;
  scheduledDate: string;
  attemptedDate?: string;
  status: 'pending' | 'attempted' | 'success' | 'failed';
  failureReason?: string;
  paymentMethod?: string;
}

export interface DunningConfig {
  maxRetryAttempts: number;
  retryScheduleDays: number[]; // [1, 3, 7] = retry on day 1, 3, 7
  gracePeriodDays: number;
  autoRetryEnabled: boolean;
}

export interface PaymentFailureEvent {
  subscriptionId: string;
  userId: string;
  paymentId: string;
  failureReason: string;
  paymentMethod: string;
  amount: number;
  currency: string;
  externalReference: string;
}

// ─── Configuration ───────────────────────────────────────────────────────────

const DEFAULT_DUNNING_CONFIG: DunningConfig = {
  maxRetryAttempts: 3,
  retryScheduleDays: [1, 3, 7],
  gracePeriodDays: 7,
  autoRetryEnabled: true,
};

export function getDunningConfig(): DunningConfig {
  return DEFAULT_DUNNING_CONFIG;
}

// ─── Dunning State Management ─────────────────────────────────────────────────

/**
 * Initialize dunning state for a subscription after first payment failure
 */
export async function initializeDunningState(
  event: PaymentFailureEvent
): Promise<DunningState | null> {
  try {
    const config = getDunningConfig();
    const now = new Date();

    // Calculate retry schedule
    const retrySchedule: DunningRetryAttempt[] = config.retryScheduleDays.map((day, index) => ({
      attemptNumber: index + 1,
      scheduledDate: new Date(now.getTime() + day * 24 * 60 * 60 * 1000).toISOString(),
      status: 'pending',
    }));

    // Create or update dunning state
    const { data, error } = await supabaseAdmin
      .from('dunning_states')
      .upsert({
        subscription_id: event.subscriptionId,
        user_id: event.userId,
        status: 'dunning_in_progress',
        failed_payment_count: 1,
        last_failure_date: now.toISOString(),
        next_retry_date: retrySchedule[0]?.scheduledDate ?? now.toISOString(),
        retry_schedule: retrySchedule,
        metadata: {
          first_failure_reason: event.failureReason,
          first_failure_payment_id: event.paymentId,
          first_failure_amount: event.amount,
          first_failure_currency: event.currency,
        },
        updated_at: now.toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('[Dunning] Error initializing dunning state:', error);
      return null;
    }

    console.log(`[Dunning] ✅ Initialized dunning state for subscription ${event.subscriptionId}`);

    // Send immediate notification to user
    await sendEmail({
      to: event.userId,
      subject: 'Payment Failed - First Attempt',
      textContent: `Your payment of ${event.amount} failed. We will retry automatically.`,
      htmlContent: `<p>Your payment of <strong>${event.amount}</strong> failed. We will retry automatically.</p>`,
    });

    return mapDbToDunningState(data);
  } catch (error) {
    console.error('[Dunning] Error in initializeDunningState:', error);
    return null;
  }
}

/**
 * Update dunning state after a retry attempt
 */
export async function updateDunningAfterRetry(
  subscriptionId: string,
  attemptNumber: number,
  success: boolean,
  failureReason?: string
): Promise<DunningState | null> {
  try {
    const { data: currentState, error: fetchError } = await supabaseAdmin
      .from('dunning_states')
      .select('*')
      .eq('subscription_id', subscriptionId)
      .single();

    if (fetchError || !currentState) {
      console.error('[Dunning] Error fetching current dunning state:', fetchError);
      return null;
    }

    const retrySchedule = currentState.retry_schedule as DunningRetryAttempt[];
    const updatedSchedule = retrySchedule.map((attempt) =>
      attempt.attemptNumber === attemptNumber
        ? {
            ...attempt,
            attemptedDate: new Date().toISOString(),
            status: success ? 'success' : 'failed',
            failureReason,
          }
        : attempt
    );

    let newStatus = currentState.status;
    let nextRetryDate = currentState.next_retry_date;

    if (success) {
      // Payment successful - reset dunning state
      newStatus = 'active';
      nextRetryDate = null;

      const { error: updateError } = await supabaseAdmin
        .from('dunning_states')
        .update({
          status: 'active',
          failed_payment_count: 0,
          next_retry_date: null,
          retry_schedule: [],
          updated_at: new Date().toISOString(),
        })
        .eq('subscription_id', subscriptionId);

      if (updateError) {
        console.error('[Dunning] Error resetting dunning state:', updateError);
        return null;
      }

      console.log(`[Dunning] ✅ Payment recovered for subscription ${subscriptionId}`);
      return mapDbToDunningState({ ...currentState, status: 'active', next_retry_date: null });
    } else {
      // Payment failed - check if more retries available
      const nextAttempt = updatedSchedule.find((a) => a.status === 'pending');

      if (!nextAttempt) {
        // No more retries - mark as expired
        newStatus = 'dunning_expired';
        nextRetryDate = null;

        const { error: updateError } = await supabaseAdmin
          .from('dunning_states')
          .update({
            status: 'dunning_expired',
            next_retry_date: null,
            retry_schedule: updatedSchedule,
            updated_at: new Date().toISOString(),
          })
          .eq('subscription_id', subscriptionId);

        if (updateError) {
          console.error('[Dunning] Error updating dunning state to expired:', updateError);
          return null;
        }

        console.log(`[Dunning] ❌ Dunning expired for subscription ${subscriptionId}`);

        // Send final notification
        const userId = currentState.user_id;
        await sendEmail({
          to: userId,
          subject: 'Subscription Cancelled - Payment Failed',
          textContent: `Your subscription has been cancelled due to repeated payment failures.`,
          htmlContent: `<p>Your subscription has been cancelled due to repeated payment failures.</p>`,
        });

        return mapDbToDunningState({
          ...currentState,
          status: 'dunning_expired',
          next_retry_date: null,
        });
      } else {
        // Schedule next retry
        nextRetryDate = nextAttempt.scheduledDate;

        const { error: updateError } = await supabaseAdmin
          .from('dunning_states')
          .update({
            failed_payment_count: currentState.failed_payment_count + 1,
            next_retry_date: nextRetryDate,
            retry_schedule: updatedSchedule,
            updated_at: new Date().toISOString(),
          })
          .eq('subscription_id', subscriptionId);

        if (updateError) {
          console.error('[Dunning] Error updating dunning state:', updateError);
          return null;
        }

        console.log(
          `[Dunning] 🔄 Next retry scheduled for subscription ${subscriptionId} at ${nextRetryDate}`
        );

        // Send retry notification
        const userId = currentState.user_id;
        await sendEmail({
          to: userId,
          subject: 'Payment Retry Scheduled',
          textContent: `Your payment will be retried on ${nextRetryDate}.`,
          htmlContent: `<p>Your payment will be retried on <strong>${nextRetryDate}</strong>.</p>`,
        });

        return mapDbToDunningState({
          ...currentState,
          next_retry_date: nextRetryDate,
          retry_schedule: updatedSchedule,
          failed_payment_count: currentState.failed_payment_count + 1,
        });
      }
    }
  } catch (error) {
    console.error('[Dunning] Error in updateDunningAfterRetry:', error);
    return null;
  }
}

/**
 * Get dunning state for a subscription
 */
export async function getDunningState(subscriptionId: string): Promise<DunningState | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from('dunning_states')
      .select('*')
      .eq('subscription_id', subscriptionId)
      .single();

    if (error || !data) {
      return null;
    }

    return mapDbToDunningState(data);
  } catch (error) {
    console.error('[Dunning] Error in getDunningState:', error);
    return null;
  }
}

/**
 * Get all subscriptions in dunning (at-risk)
 */
export async function getAtRiskSubscriptions(): Promise<DunningState[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from('dunning_states')
      .select('*')
      .in('status', ['dunning_in_progress', 'past_due'])
      .order('last_failure_date', { ascending: false });

    if (error) {
      console.error('[Dunning] Error fetching at-risk subscriptions:', error);
      return [];
    }

    return data.map(mapDbToDunningState);
  } catch (error) {
    console.error('[Dunning] Error in getAtRiskSubscriptions:', error);
    return [];
  }
}

/**
 * Get subscriptions due for retry
 */
export async function getSubscriptionsDueForRetry(): Promise<DunningState[]> {
  try {
    const now = new Date().toISOString();

    const { data, error } = await supabaseAdmin
      .from('dunning_states')
      .select('*')
      .eq('status', 'dunning_in_progress')
      .lte('next_retry_date', now)
      .order('next_retry_date', { ascending: true });

    if (error) {
      console.error('[Dunning] Error fetching subscriptions due for retry:', error);
      return [];
    }

    return data.map(mapDbToDunningState);
  } catch (error) {
    console.error('[Dunning] Error in getSubscriptionsDueForRetry:', error);
    return [];
  }
}

/**
 * Manually trigger retry for a subscription (admin action)
 */
export async function manualRetrySubscription(
  subscriptionId: string,
  adminId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const dunningState = await getDunningState(subscriptionId);

    if (!dunningState) {
      return {
        success: false,
        error: 'Dunning state not found for subscription',
      };
    }

    if (dunningState.status !== 'dunning_in_progress' && dunningState.status !== 'past_due') {
      return {
        success: false,
        error: `Subscription is in ${dunningState.status} state, cannot retry`,
      };
    }

    // Find next pending attempt
    const nextAttempt = dunningState.retrySchedule.find((a) => a.status === 'pending');

    if (!nextAttempt) {
      return {
        success: false,
        error: 'No pending retry attempts available',
      };
    }

    // Log admin action
    await supabaseAdmin.from('admin_audit_log').insert({
      admin_id: adminId,
      action: 'manual_dunning_retry',
      target_type: 'subscription',
      target_id: subscriptionId,
      metadata: {
        attemptNumber: nextAttempt.attemptNumber,
        scheduledDate: nextAttempt.scheduledDate,
      },
      created_at: new Date().toISOString(),
    });

    // Trigger the retry (this would typically call the payment processor)
    // For now, we'll update the schedule to mark as attempted
    await updateDunningAfterRetry(
      subscriptionId,
      nextAttempt.attemptNumber,
      false, // Will be updated when payment result comes in
      'Manual retry triggered by admin'
    );

    return { success: true };
  } catch (error: any) {
    console.error('[Dunning] Error in manualRetrySubscription:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Cancel dunning process and mark subscription as cancelled
 */
export async function cancelDunningProcess(
  subscriptionId: string,
  reason: string,
  adminId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabaseAdmin
      .from('dunning_states')
      .update({
        status: 'cancelled',
        next_retry_date: null,
        metadata: {
          cancellation_reason: reason,
          cancelled_by: adminId || 'system',
          cancelled_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('subscription_id', subscriptionId);

    if (error) {
      console.error('[Dunning] Error cancelling dunning process:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    // Also cancel the subscription
    await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId);

    console.log(`[Dunning] Cancelled dunning process for subscription ${subscriptionId}`);
    return { success: true };
  } catch (error: any) {
    console.error('[Dunning] Error in cancelDunningProcess:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

// ─── Helper Functions ─────────────────────────────────────────────────────────

function mapDbToDunningState(dbRecord: any): DunningState {
  return {
    subscriptionId: dbRecord.subscription_id,
    userId: dbRecord.user_id,
    status: dbRecord.status,
    currentPeriodEnd: dbRecord.current_period_end || new Date().toISOString(),
    lastPaymentDate: dbRecord.last_payment_date,
    lastPaymentAmount: dbRecord.last_payment_amount,
    failedPaymentCount: dbRecord.failed_payment_count || 0,
    lastFailureDate: dbRecord.last_failure_date,
    nextRetryDate: dbRecord.next_retry_date,
    retrySchedule: dbRecord.retry_schedule || [],
    metadata: dbRecord.metadata,
  };
}

/**
 * Process all subscriptions due for retry (cron job)
 */
export async function processScheduledRetries(): Promise<{
  processed: number;
  successful: number;
  failed: number;
}> {
  const dueSubscriptions = await getSubscriptionsDueForRetry();

  let processed = 0;
  let successful = 0;
  let failed = 0;

  for (const subscription of dueSubscriptions) {
    processed++;

    try {
      // Find next pending attempt
      const nextAttempt = subscription.retrySchedule.find((a) => a.status === 'pending');

      if (!nextAttempt) {
        console.warn(
          `[Dunning] No pending attempt for subscription ${subscription.subscriptionId}`
        );
        continue;
      }

      // Reintento real: se reconcilia el estado del preapproval en Mercado
      // Pago. Nunca se marca exito sin confirmacion del proveedor.
      console.log(
        `[Dunning] Processing retry ${nextAttempt.attemptNumber} for subscription ${subscription.subscriptionId}`
      );

      const retryResult = await attemptRealPaymentRetry(subscription);

      await updateDunningAfterRetry(
        subscription.subscriptionId,
        nextAttempt.attemptNumber,
        retryResult.success,
        retryResult.success ? undefined : retryResult.reason
      );

      if (retryResult.success) {
        successful++;
      } else {
        failed++;
      }
    } catch (error) {
      console.error(
        `[Dunning] Error processing retry for subscription ${subscription.subscriptionId}:`,
        error
      );
      failed++;
    }
  }

  console.log(
    `[Dunning] Processed ${processed} retries: ${successful} successful, ${failed} failed`
  );

  return { processed, successful, failed };
}

/**
 * Attempt a real payment retry by reconciling the Mercado Pago preapproval
 * status. Returns success ONLY when MP confirms the subscription is
 * `authorized`. Never fabricates a successful charge.
 */
async function attemptRealPaymentRetry(
  subscription: DunningState
): Promise<{ success: boolean; reason?: string }> {
  const mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  const isSimulation =
    process.env.FORCE_SIMULATION_MODE === 'true' || !mpAccessToken;

  if (isSimulation) {
    console.warn(
      `[Dunning] Retry for subscription ${subscription.subscriptionId} skipped: Mercado Pago no esta configurado (modo simulacion).`
    );
    return { success: false, reason: 'payment_provider_not_configured' };
  }

  // Resolver el preapproval_id real desde la tabla subscriptions.
  const { data: subRow, error: subError } = await supabaseAdmin
    .from('subscriptions')
    .select('mp_preapproval_id')
    .eq('id', subscription.subscriptionId)
    .maybeSingle();

  if (subError) {
    console.error('[Dunning] Error fetching subscription for retry:', subError);
    return { success: false, reason: 'subscription_lookup_failed' };
  }

  const preapprovalId = subRow?.mp_preapproval_id as string | undefined;
  if (!preapprovalId) {
    console.warn(
      `[Dunning] Subscription ${subscription.subscriptionId} has no mp_preapproval_id — cannot reconcile with Mercado Pago.`
    );
    return { success: false, reason: 'no_mp_preapproval_id' };
  }

  try {
    const resp = await fetch(
      `https://api.mercadopago.com/preapproval/${encodeURIComponent(preapprovalId)}`,
      {
        headers: { Authorization: `Bearer ${mpAccessToken}` },
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      console.error(
        `[Dunning] MP preapproval lookup failed for ${preapprovalId}: ${resp.status} ${text}`
      );
      return { success: false, reason: `mp_api_error_${resp.status}` };
    }

    const preapproval = (await resp.json()) as { status?: string };
    const mpStatus = preapproval.status;

    console.log(
      `[Dunning] MP preapproval ${preapprovalId} status: ${mpStatus} (subscription ${subscription.subscriptionId})`
    );

    // Solo `authorized` cuenta como pago recuperado. Cualquier otro estado
    // (paused, cancelled, pending) es un reintento fallido real.
    if (mpStatus === 'authorized') {
      return { success: true };
    }
    return { success: false, reason: `mp_status_${mpStatus ?? 'unknown'}` };
  } catch (err) {
    console.error('[Dunning] MP API request failed:', err);
    return { success: false, reason: 'mp_request_failed' };
  }
}

export default {
  initializeDunningState,
  updateDunningAfterRetry,
  getDunningState,
  getAtRiskSubscriptions,
  getSubscriptionsDueForRetry,
  manualRetrySubscription,
  cancelDunningProcess,
  processScheduledRetries,
  getDunningConfig,
};

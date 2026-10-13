/**
 * Webhook Payment Processor
 *
 * Helper functions to process webhook events and update payment state
 * Used by payments.ts webhook handler
 */

import { supabaseAdmin } from './supabaseClient.js';
import { stateEngine, PaymentState } from './paymentStateEngine.js';
import { logger } from './logger.js';

/**
 * Map Mercado Pago payment status to local payment state
 */
export function mapMpStatusToState(mpStatus: string): PaymentState {
  const statusMap: Record<string, PaymentState> = {
    pending: 'PENDING',
    approved: 'APPROVED',
    authorized: 'PENDING', // MP authorized but not settled
    in_process: 'PENDING', // Still processing
    rejected: 'REJECTED',
    cancelled: 'CANCELLED',
    refunded: 'REFUNDED',
    charged_back: 'REJECTED', // Treat chargebacks as rejected
  };

  return statusMap[mpStatus?.toLowerCase() || ''] || 'PENDING';
}

/**
 * Update billing_ledger from webhook
 */
export async function updateBillingLedgerFromWebhook({
  paymentId,
  mpStatus,
  webhookEventId,
  externalReference,
  payerEmail,
  amount,
  currency,
}: {
  paymentId: string;
  mpStatus: string;
  webhookEventId: string;
  externalReference?: string;
  payerEmail?: string;
  amount?: number;
  currency?: string;
}): Promise<void> {
  try {
    // Try to find existing payment
    const { data: existing, error: findError } = await supabaseAdmin
      .from('billing_ledger')
      .select('id')
      .eq('provider_reference_id', paymentId)
      .single();

    if (findError && findError.code !== 'PGRST116') {
      throw findError;
    }

    if (existing) {
      // Update existing
      const { error: updateError } = await supabaseAdmin
        .from('billing_ledger')
        .update({
          webhook_event_id: webhookEventId,
          webhook_attempt_count: await getWebhookAttemptCount(paymentId) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('provider_reference_id', paymentId);

      if (updateError) throw updateError;
    } else {
      // Create new entry
      const { error: insertError } = await supabaseAdmin.from('billing_ledger').insert({
        provider: 'mercadopago',
        provider_reference_id: paymentId,
        external_reference: externalReference || null,
        user_id: null, // Will be set later if needed
        status: mapMpStatusToState(mpStatus),
        amount: amount || 0,
        currency: currency || 'ARS',
        webhook_event_id: webhookEventId,
        webhook_attempt_count: 1,
        metadata: {
          payer_email: payerEmail,
          webhook_triggered: true,
          first_webhook_at: new Date().toISOString(),
        },
      });

      if (insertError) throw insertError;
    }

    logger.debug('[WebhookPaymentProcessor] billing_ledger updated', {
      paymentId,
      webhookEventId,
      mpStatus,
    });
  } catch (error) {
    logger.error('[WebhookPaymentProcessor] Error updating billing_ledger', {
      paymentId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * Activate subscription if eligible
 */
export async function activateSubscriptionIfEligible({
  externalReference,
  paymentId,
}: {
  externalReference?: string;
  paymentId: string;
}): Promise<void> {
  if (!externalReference) {
    logger.debug('[WebhookPaymentProcessor] No externalReference, skipping subscription activation');
    return;
  }

  try {
    // Check eligibility
    const { data: subscription, error: findError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, status, user_id')
      .eq('external_reference', externalReference)
      .single();

    if (findError && findError.code !== 'PGRST116') {
      throw findError;
    }

    if (!subscription) {
      logger.warn(
        '[WebhookPaymentProcessor] Subscription not found for externalReference',
        {
          externalReference,
          paymentId,
        }
      );
      return;
    }

    // Check criteria for eligibility
    if (subscription.status === 'active') {
      logger.info(
        '[WebhookPaymentProcessor] Subscription already active, skipping',
        {
          externalReference,
          subscriptionId: subscription.id,
        }
      );
      return;
    }

    if (!subscription.user_id) {
      logger.warn(
        '[WebhookPaymentProcessor] Subscription missing user_id, cannot activate',
        {
          externalReference,
          subscriptionId: subscription.id,
        }
      );
      return;
    }

    // Check for recent refund (within 5 minutes)
    const { data: refunds, error: refundError } = await supabaseAdmin
      .from('refund_log')
      .select('id')
      .eq('payment_id', paymentId)
      .gt('refunded_at', new Date(Date.now() - 5 * 60 * 1000).toISOString())
      .limit(1);

    if (refundError && refundError.code !== 'PGRST116') {
      throw refundError;
    }

    if (refunds && refunds.length > 0) {
      logger.warn(
        '[WebhookPaymentProcessor] Recent refund found, not activating subscription',
        {
          externalReference,
          paymentId,
        }
      );
      return;
    }

    // All checks passed, activate subscription
    const { error: activateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'active',
        activated_at: new Date().toISOString(),
        current_period_ends_at: calculatePeriodEndDate(subscription),
      })
      .eq('id', subscription.id);

    if (activateError) throw activateError;

    logger.info('[WebhookPaymentProcessor] Subscription activated', {
      externalReference,
      subscriptionId: subscription.id,
      paymentId,
    });
  } catch (error) {
    logger.error('[WebhookPaymentProcessor] Error activating subscription', {
      externalReference,
      paymentId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    // Don't throw - subscription activation failure should not block webhook processing
  }
}

/**
 * Get webhook attempt count for a payment
 */
async function getWebhookAttemptCount(paymentId: string): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from('billing_ledger')
      .select('webhook_attempt_count')
      .eq('provider_reference_id', paymentId)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw error;
    }

    return data?.webhook_attempt_count || 0;
  } catch (error) {
    logger.debug('[WebhookPaymentProcessor] Error fetching webhook attempt count', {
      paymentId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return 0;
  }
}

/**
 * Calculate period end date for subscription
 */
function calculatePeriodEndDate(subscription: any): string {
  const now = new Date();
  let endDate = new Date(now);

  // Assume 30 days for monthly, 365 for annual
  const isAnnual = subscription.billing_cycle === 'annual' || subscription.plan_type === 'annual';
  endDate.setDate(endDate.getDate() + (isAnnual ? 365 : 30));

  return endDate.toISOString();
}

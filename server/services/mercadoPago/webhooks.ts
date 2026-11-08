/**
 * Mercado Pago Webhooks Module
 *
 * CRITICAL SECURITY MODULE: Handles all webhook processing and signature verification.
 * This is the most security-sensitive module in the Mercado Pago integration.
 *
 * Enhanced security features:
 * - Timing-safe hash comparison to prevent timing attacks
 * - Timestamp validation to prevent replay attacks (5-minute window)
 * - Fail-closed in production (no bypass without secret)
 * - Comprehensive logging for security auditing
 */

import crypto from 'crypto';
import { Payment, MerchantOrder } from 'mercadopago';
import { supabaseAdmin } from '../supabaseClient.js';
import { webhookIdempotency } from '../webhookIdempotency.js';
import { initializeDunningState } from '../dunningService.js';
import { determinePlanType, calculateMaxDevices, mapPaymentStatus } from './mappers.js';
import type { WebhookEvent, WebhookProcessingResult, PaymentRecord } from './types.js';
import { recordBillingLedgerEntry } from '../revenueService.js';
import {
  CCA_EXTERNAL_REF_PREFIX,
  fulfillPurchase as fulfillCcaPurchase,
  revokeLicenseForPayment as revokeCcaLicense,
  handleCcaPaymentStatus,
} from '../codeCloneArmyLicenseService.js';

// ─── Security Configuration ─────────────────────────────────────────────────────

const TIMESTAMP_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes
const isProduction = process.env.NODE_ENV === 'production';

// ─── Webhook Signature Verification (ENHANCED SECURITY) ───────────────────────

/**
 * Verify Mercado Pago webhook signature with enhanced security.
 *
 * Security improvements:
 * - Uses timingSafeEqual() to prevent timing attacks
 * - Validates timestamp to prevent replay attacks
 * - Fail-closed in production (no bypass without secret)
 * - Detailed logging for security auditing
 *
 * @param params - Signature verification parameters
 * @returns Validation result with reason
 */
export function verifyWebhookSignature(params: {
  xSignatureHeader?: string;
  xRequestIdHeader?: string;
  dataId?: string;
  secret?: string;
}): { isValid: boolean; reason?: string } {
  const secret = params.secret || process.env.MERCADOPAGO_WEBHOOK_SECRET || '';

  // FAIL-CLOSED in production: reject if no secret configured
  if (!secret) {
    if (isProduction) {
      console.error(
        '[MercadoPago] ❌ SECURITY: MERCADOPAGO_WEBHOOK_SECRET not configured in production. Rejecting webhook.'
      );
      return { isValid: false, reason: 'PRODUCTION_REQUIRES_SECRET' };
    }

    console.warn(
      '[MercadoPago] ⚠️  MERCADOPAGO_WEBHOOK_SECRET not configured. Webhook signature validation bypassed for development only.'
    );
    return { isValid: true, reason: 'DEV_NO_SECRET_CONFIGURED' };
  }

  const signatureHeader = params.xSignatureHeader;
  if (!signatureHeader) {
    console.error('[MercadoPago] ❌ SECURITY: Missing x-signature header');
    return { isValid: false, reason: 'MISSING_X_SIGNATURE_HEADER' };
  }

  let ts = '';
  let v1 = '';

  const parts = signatureHeader.split(',');
  for (const part of parts) {
    const [key, val] = part.split('=').map((s) => s.trim());
    if (key === 'ts' && val) ts = val;
    if (key === 'v1' && val) v1 = val;
  }

  if (!ts || !v1) {
    console.error('[MercadoPago] ❌ SECURITY: Invalid signature header format');
    return { isValid: false, reason: 'INVALID_SIGNATURE_HEADER_FORMAT' };
  }

  // TIMESTAMP VALIDATION: Prevent replay attacks
  const timestamp = parseInt(ts, 10);
  const now = Date.now();

  if (isNaN(timestamp)) {
    console.error('[MercadoPago] ❌ SECURITY: Invalid timestamp format');
    return { isValid: false, reason: 'INVALID_TIMESTAMP_FORMAT' };
  }

  const timestampMs = timestamp < 100_000_000_000 ? timestamp * 1000 : timestamp;
  const timestampAge = Math.abs(now - timestampMs);
  if (timestampAge > TIMESTAMP_MAX_AGE_MS) {
    console.error(
      `[MercadoPago] ❌ SECURITY: Timestamp too old (${timestampAge}ms > ${TIMESTAMP_MAX_AGE_MS}ms). Possible replay attack.`
    );
    return { isValid: false, reason: 'TIMESTAMP_TOO_OLD' };
  }

  const requestId = params.xRequestIdHeader || '';
  const dataId = params.dataId || '';

  // Create manifest with canonical ordering
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const computedHash = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  // TIMING-SAFE COMPARISON: Prevent timing attacks
  try {
    const computedBuffer = Buffer.from(computedHash.toLowerCase(), 'hex');
    const receivedBuffer = Buffer.from(v1.toLowerCase(), 'hex');

    // Use timingSafeEqual for constant-time comparison
    if (computedBuffer.length !== receivedBuffer.length) {
      console.error('[MercadoPago] ❌ SECURITY: Hash length mismatch');
      return { isValid: false, reason: 'HASH_LENGTH_MISMATCH' };
    }

    const isValid = crypto.timingSafeEqual(computedBuffer, receivedBuffer);

    if (!isValid) {
      console.error('[MercadoPago] ❌ SECURITY: Signature mismatch - possible forgery attempt');
      // Log security event for auditing
      logSecurityEvent('SIGNATURE_MISMATCH', {
        manifest,
        computedHash: computedHash.toLowerCase(),
        receivedHash: v1.toLowerCase(),
        timestamp,
        timestampAge,
        requestId,
        dataId,
      });
    } else {
      console.log('[MercadoPago] ✅ Webhook signature validated successfully');
    }

    return {
      isValid,
      reason: isValid ? 'VALID' : 'SIGNATURE_MISMATCH',
    };
  } catch (error) {
    console.error('[MercadoPago] ❌ SECURITY: Error during signature comparison:', error);
    return { isValid: false, reason: 'SIGNATURE_COMPARISON_ERROR' };
  }
}

/**
 * Log security events for auditing
 */
async function logSecurityEvent(eventType: string, details: Record<string, any>): Promise<void> {
  try {
    await supabaseAdmin.from('security_events').insert({
      event_type: eventType,
      service: 'mercadopago_webhooks',
      details,
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[MercadoPago] Error logging security event:', error);
    // Don't throw - logging failure shouldn't break security validation
  }
}

// ─── Webhook Processing ───────────────────────────────────────────────────────

/**
 * Process incoming Mercado Pago webhook notification with Redis-backed idempotency.
 * Automatically provisions / updates the `subscriptions` table in Supabase
 * when payment is approved or preapproval status changes.
 */
export async function processWebhook(event: WebhookEvent): Promise<WebhookProcessingResult> {
  console.log(
    `[MercadoPago] Processing webhook: ${event.topic}/${event.action} - ${event.resource}`
  );

  // Use Redis-backed idempotency service
  return await webhookIdempotency.processWithIdempotency(
    event.id,
    event.topic,
    event.resource,
    async () => {
      let result: WebhookProcessingResult;
      switch (event.topic) {
        case 'payment': {
          result = await handlePaymentEvent(event);
          break;
        }
        case 'preapproval': {
          result = await handlePreapprovalEvent(event);
          break;
        }
        case 'preapproval_plan': {
          result = await handlePreapprovalPlanEvent(event);
          break;
        }
        case 'merchant_order': {
          result = await handleMerchantOrderEvent(event);
          break;
        }
        case 'automatic-payments': {
          result = await handleCardUpdaterEvent(event);
          break;
        }
        default:
          result = { handled: false, action: 'unhandled_topic' };
      }

      if (!result.handled && result.error) {
        throw new Error(result.error);
      }

      return result;
    }
  );
}

// ─── Payment Event Handlers ───────────────────────────────────────────────────

/**
 * Handle payment events from Mercado Pago
 */
async function handlePaymentEvent(event: WebhookEvent): Promise<WebhookProcessingResult> {
  const paymentId = event.resource.split('/').pop();
  if (!paymentId) {
    return { handled: false, action: 'invalid_payment_resource' };
  }

  try {
    const payment = await paymentClient.get({ id: paymentId });

    const record: PaymentRecord = {
      id: payment.id?.toString() || paymentId,
      status: mapPaymentStatus(payment.status || 'pending'),
      externalReference: payment.external_reference || '',
      transactionAmount: payment.transaction_amount || 0,
      currency: payment.currency_id || 'ARS',
      payerEmail: payment.payer?.email || '',
      paymentMethod: payment.payment_method_id || 'unknown',
      processedAt: new Date().toISOString(),
    };

    console.log(
      `[MercadoPago] Payment ${record.id} status: ${record.status}, ref: ${record.externalReference}`
    );

    // Log payment event to activity log
    await logPaymentEvent(record, event);

    // Code Clone Army one-time license purchases
    if (record.externalReference?.startsWith(CCA_EXTERNAL_REF_PREFIX)) {
      try {
        if (record.status === 'approved') {
          await fulfillCcaPurchase({
            externalReference: record.externalReference,
            paymentId: record.id,
            payerEmail: record.payerEmail,
            amount: record.transactionAmount,
            currency: record.currency,
          });
        } else if (record.status === 'refunded') {
          await revokeCcaLicense(record.id, 'Payment refunded');
          await handleCcaPaymentStatus(record.externalReference, record.status, record.id);
        } else {
          await handleCcaPaymentStatus(record.externalReference, record.status, record.id);
        }
      } catch (ccaError) {
        if (ccaError instanceof Error && ccaError.message.includes('purchase not found')) {
          console.warn(
            `[MercadoPago] CCA purchase not found for ref: ${record.externalReference} — acknowledging`
          );
        } else {
          throw ccaError;
        }
      }
      return { handled: true, action: 'cca_payment_processed', payment: record };
    }

    // Handle different payment statuses
    switch (record.status) {
      case 'approved':
        await handleApprovedPayment(record);
        break;
      case 'rejected':
        await handleRejectedPayment(record);
        break;
      case 'refunded':
        await handleRefundedPayment(record);
        break;
      case 'cancelled':
        await handleCancelledPayment(record);
        break;
      case 'pending':
        await handlePendingPayment(record);
        break;
    }

    return { handled: true, action: 'payment_processed', payment: record };
  } catch (error) {
    console.error('[MercadoPago] Error fetching payment:', error);
    return {
      handled: false,
      action: 'payment_fetch_error',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Handle approved payment - activate subscription
 */
async function handleApprovedPayment(record: PaymentRecord): Promise<void> {
  if (!record.externalReference) {
    console.warn('[MercadoPago] Approved payment has no external reference');
    return;
  }

  // Check if subscription already exists
  const { data: existingSub } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('external_reference', record.externalReference)
    .maybeSingle();

  // Extract or resolve user_id from externalReference or existing subscription
  let userId: string | null = null;
  const userMatch =
    record.externalReference.match(/user_([a-f0-9-]+)/i) ||
    record.externalReference.match(
      /^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i
    );
  if (userMatch?.[1]) {
    userId = userMatch[1];
  } else if (existingSub?.user_id) {
    userId = existingSub.user_id;
  } else if (record.payerEmail) {
    try {
      const { data: userProfile } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('email', record.payerEmail)
        .maybeSingle();
      if (userProfile?.id) {
        userId = userProfile.id;
      }
    } catch {
      // Ignore if profiles table is not available
    }
  }

  // Determine plan type from amount or external reference
  const planType = determinePlanType(record.transactionAmount, record.externalReference);
  const maxDevices = calculateMaxDevices(planType);

  // Calculate subscription period (1 month)
  const currentPeriodEndsAt = new Date();
  currentPeriodEndsAt.setMonth(currentPeriodEndsAt.getMonth() + 1);

  // Upsert subscription
  const subscriptionPayload: Record<string, any> = {
    external_reference: record.externalReference,
    mp_payment_id: record.id,
    status: 'active',
    plan_type: planType,
    amount: record.transactionAmount,
    currency: record.currency,
    payer_email: record.payerEmail,
    payment_method: record.paymentMethod,
    activated_at: record.processedAt,
    current_period_ends_at: currentPeriodEndsAt.toISOString(),
    max_devices: maxDevices,
    updated_at: record.processedAt,
  };
  if (userId) {
    subscriptionPayload.user_id = userId;
  }

  await recordBillingLedgerEntry({
    provider: 'mercadopago',
    customer_id: userId ?? record.payerEmail ?? record.externalReference,
    provider_reference_id: record.id,
    subscription_id: existingSub?.id ?? undefined,
    amount_usd: Number(record.transactionAmount || 0),
    currency: record.currency || 'USD',
    billing_cycle: record.transactionAmount > 100 ? 'annual' : 'monthly',
    status: 'approved',
    is_recurring: true,
    is_refunded: false,
    period_start: record.processedAt ?? new Date().toISOString(),
    period_end: currentPeriodEndsAt.toISOString(),
    approved_at: record.processedAt ?? new Date().toISOString(),
    created_at: new Date().toISOString(),
  });

  if (existingSub && existingSub.status === 'active') {
    console.log(`[MercadoPago] Subscription already active for ref: ${record.externalReference}`);
    return;
  }

  const { error: upsertErr } = await supabaseAdmin
    .from('subscriptions')
    .upsert(subscriptionPayload, { onConflict: 'external_reference' });

  if (upsertErr) {
    console.error('[MercadoPago] Error provisioning subscription:', upsertErr.message);
    throw new Error(`Subscription provisioning failed: ${upsertErr.message}`);
  } else {
    console.log(
      `[MercadoPago] ✅ Subscription activated for ref: ${record.externalReference}, plan: ${planType}, userId: ${userId || 'unassigned'}`
    );

    // Audit trail logging
    try {
      await supabaseAdmin.from('audit_log').insert({
        user_id: userId,
        event_type: 'subscription_activated',
        event_timestamp: new Date().toISOString(),
        actor_type: 'payment_webhook',
        resource_type: 'subscription',
        action: 'activated',
        additional_metadata: {
          external_reference: record.externalReference,
          payment_id: record.id,
          plan_type: planType,
          amount: record.transactionAmount,
          currency: record.currency,
        },
      });
    } catch (auditErr) {
      console.warn('[MercadoPago] Audit log write failed:', auditErr);
    }
  }
}

/**
 * Handle rejected payment
 */
async function handleRejectedPayment(record: PaymentRecord): Promise<void> {
  if (!record.externalReference) return;

  try {
    // Get subscription details
    const { data: subscription, error: subError } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('external_reference', record.externalReference)
      .single();

    if (subError || !subscription) {
      console.warn(
        '[MercadoPago] Subscription not found for rejected payment:',
        record.externalReference
      );
    }

    await recordBillingLedgerEntry({
      provider: 'mercadopago',
      customer_id: subscription?.user_id ?? record.payerEmail ?? record.externalReference,
      provider_reference_id: record.id,
      subscription_id: subscription?.id ?? undefined,
      amount_usd: Number(record.transactionAmount || 0),
      currency: record.currency || 'USD',
      billing_cycle: record.transactionAmount > 100 ? 'annual' : 'monthly',
      status: 'rejected',
      is_recurring: true,
      is_refunded: false,
      period_start: record.processedAt ?? new Date().toISOString(),
      period_end: null,
      approved_at: null,
      created_at: new Date().toISOString(),
    });

    if (subError || !subscription) {
      return;
    }

    // Update subscription status to past_due instead of cancelled
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'past_due',
        updated_at: new Date().toISOString(),
      })
      .eq('external_reference', record.externalReference);

    if (updateError) {
      console.warn('[MercadoPago] Error updating subscription to past_due:', updateError.message);
      throw new Error(`Subscription dunning status update failed: ${updateError.message}`);
    }

    console.log(
      `[MercadoPago] Payment rejected for ref: ${record.externalReference}, status set to past_due`
    );

    // Initialize dunning process
    await initializeDunningState({
      subscriptionId: subscription.id,
      userId: subscription.user_id,
      paymentId: record.id,
      failureReason: 'Payment rejected by MercadoPago',
      paymentMethod: record.paymentMethod,
      amount: record.transactionAmount,
      currency: record.currency,
      externalReference: record.externalReference,
    });
  } catch (error) {
    console.error('[MercadoPago] Error in handleRejectedPayment:', error);
    throw error;
  }
}

/**
 * Handle refunded payment
 */
async function handleRefundedPayment(record: PaymentRecord): Promise<void> {
  if (!record.externalReference) return;

  await recordPaymentLedgerStatus(record, 'refunded', true);

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({
      status: 'cancelled',
      updated_at: new Date().toISOString(),
    })
    .eq('external_reference', record.externalReference);

  if (error) {
    console.warn('[MercadoPago] Error updating refunded payment status:', error.message);
  } else {
    console.log(`[MercadoPago] Payment refunded for ref: ${record.externalReference}`);
  }
}

/**
 * Handle cancelled payment
 */
async function handleCancelledPayment(record: PaymentRecord): Promise<void> {
  if (!record.externalReference) return;

  await recordPaymentLedgerStatus(record, 'cancelled', false);

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({
      status: 'cancelled',
      updated_at: new Date().toISOString(),
    })
    .eq('external_reference', record.externalReference);

  if (error) {
    console.warn('[MercadoPago] Error updating cancelled payment status:', error.message);
  } else {
    console.log(`[MercadoPago] Payment cancelled for ref: ${record.externalReference}`);
  }
}

async function recordPaymentLedgerStatus(
  record: PaymentRecord,
  status: 'refunded' | 'cancelled',
  isRefunded: boolean
): Promise<void> {
  const { data: subscription } = await supabaseAdmin
    .from('subscriptions')
    .select('id, user_id')
    .eq('external_reference', record.externalReference)
    .maybeSingle();

  await recordBillingLedgerEntry({
    provider: 'mercadopago',
    customer_id: subscription?.user_id ?? record.payerEmail ?? record.externalReference,
    provider_reference_id: record.id,
    subscription_id: subscription?.id ?? undefined,
    amount_usd: Number(record.transactionAmount || 0),
    currency: record.currency || 'USD',
    billing_cycle: record.transactionAmount > 100 ? 'annual' : 'monthly',
    status,
    is_recurring: true,
    is_refunded: isRefunded,
    period_start: record.processedAt ?? new Date().toISOString(),
    period_end: null,
    approved_at: null,
    created_at: new Date().toISOString(),
  });
}

/**
 * Handle pending payment
 */
async function handlePendingPayment(record: PaymentRecord): Promise<void> {
  if (!record.externalReference) return;

  const { error } = await supabaseAdmin.from('subscriptions').upsert(
    {
      external_reference: record.externalReference,
      mp_payment_id: record.id,
      status: 'pending',
      amount: record.transactionAmount,
      currency: record.currency,
      payer_email: record.payerEmail,
      payment_method: record.paymentMethod,
      updated_at: record.processedAt,
    },
    { onConflict: 'external_reference' }
  );

  if (error) {
    console.warn('[MercadoPago] Error updating pending payment status:', error.message);
  } else {
    console.log(`[MercadoPago] Payment pending for ref: ${record.externalReference}`);
  }
}

// ─── Preapproval Event Handlers ───────────────────────────────────────────────

/**
 * Handle preapproval events (subscription status changes)
 */
async function handlePreapprovalEvent(event: WebhookEvent): Promise<WebhookProcessingResult> {
  const preapprovalId = event.resource.split('/').pop();
  if (!preapprovalId) {
    return { handled: false, action: 'invalid_preapproval_resource' };
  }

  try {
    // Update subscription status based on preapproval
    const { data, error } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'active',
        updated_at: new Date().toISOString(),
      })
      .eq('mp_preapproval_id', preapprovalId)
      .select()
      .single();

    if (error) {
      console.warn('[MercadoPago] Preapproval update warning:', error.message);
      return { handled: true, action: 'preapproval_update_warning', error: error.message };
    }

    console.log(`[MercadoPago] ✅ Subscription activated via preapproval: ${preapprovalId}`);

    return {
      handled: true,
      action: 'preapproval_updated',
      subscription: data,
    };
  } catch (error) {
    console.error('[MercadoPago] Error handling preapproval:', error);
    return {
      handled: false,
      action: 'preapproval_error',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Handle preapproval plan events
 */
async function handlePreapprovalPlanEvent(event: WebhookEvent): Promise<WebhookProcessingResult> {
  console.log(`[MercadoPago] Preapproval plan event: ${event.action}`);
  // Log and acknowledge, but don't take action yet
  return { handled: true, action: 'preapproval_plan_logged' };
}

// ─── Card Updater Event Handlers ─────────────────────────────────────────────

/**
 * Handle Card Updater events (automatic card updates for recurring payments)
 * Enhanced with logging, card history, and user notifications
 */
async function handleCardUpdaterEvent(event: WebhookEvent): Promise<WebhookProcessingResult> {
  try {
    console.log('[MercadoPago] Card Updater event received:', {
      action: event.action,
      customerId: event.data?.customer_id,
      newCardId: event.data?.new_card_id,
      oldCardId: event.data?.old_card_id,
      topic: event.topic,
      resource: event.resource,
    });

    // Handle different card updater actions
    if (event.action === 'card.updated') {
      return await handleCardUpdated(event);
    } else if (event.action === 'card.expiring') {
      return await handleCardExpiring(event);
    } else if (event.action === 'card.expired') {
      return await handleCardExpired(event);
    } else {
      console.warn('[MercadoPago] Unsupported card action:', event.action);
      return { handled: false, action: 'unsupported_card_action' };
    }
  } catch (error) {
    console.error('[MercadoPago] Error handling Card Updater event:', error);
    return {
      handled: false,
      action: 'card_updater_error',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Handle card.updated action
 */
async function handleCardUpdated(event: WebhookEvent): Promise<WebhookProcessingResult> {
  const { customer_id, new_card_id, old_card_id } = event.data || {};

  if (!customer_id) {
    console.warn('[MercadoPago] Card Updater event missing customer_id');
    return { handled: false, action: 'missing_customer_id' };
  }

  // Find subscription by customer_id
  const { data: subscription, error: subError } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .or(`mp_preapproval_id.eq.${customer_id},payer_email.eq.${customer_id}`)
    .single();

  if (subError || !subscription) {
    console.warn('[MercadoPago] No subscription found for customer:', customer_id);
    return { handled: false, action: 'subscription_not_found' };
  }

  // Log card update in card history
  await logCardUpdate({
    subscription_id: subscription.id,
    user_id: subscription.user_id,
    customer_id,
    old_card_id: old_card_id?.toString(),
    new_card_id: new_card_id?.toString(),
    update_type: 'automatic',
    update_reason: 'Card Updater automatic update',
  });

  // Update subscription with new card information
  const { error: updateError } = await supabaseAdmin
    .from('subscriptions')
    .update({
      mp_payment_id: new_card_id?.toString(),
      old_card_id: old_card_id?.toString(),
      card_last_updated: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', subscription.id);

  if (updateError) {
    console.error('[MercadoPago] Error updating subscription with new card:', updateError);
    return { handled: false, action: 'card_update_failed', error: updateError.message };
  }

  console.log(`[MercadoPago] ✅ Card updated successfully for subscription ${subscription.id}`);
  console.log(`[MercadoPago] Old card: ${old_card_id} -> New card: ${new_card_id}`);

  // Optionally send notification to user about card update
  await sendCardUpdateNotification(subscription.user_id, subscription.payer_email, {
    oldCardId: String(old_card_id),
    newCardId: String(new_card_id),
    updateDate: new Date().toISOString(),
  });

  return {
    handled: true,
    action: 'card_updated',
    subscription: {
      id: subscription.id,
      userId: subscription.user_id,
      status: subscription.status,
      planType: subscription.plan_type,
      externalReference: subscription.external_reference,
      oldCardId: old_card_id,
      newCardId: new_card_id,
    },
  };
}

/**
 * Handle card.expiring action
 */
async function handleCardExpiring(event: WebhookEvent): Promise<WebhookProcessingResult> {
  const { customer_id } = event.data || {};

  if (!customer_id) {
    console.warn('[MercadoPago] Card expiring event missing required fields');
    return { handled: false, action: 'missing_card_fields' };
  }

  // Find subscription
  const { data: subscription, error: subError } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .or(`mp_preapproval_id.eq.${customer_id},payer_email.eq.${customer_id}`)
    .single();

  if (subError || !subscription) {
    console.warn('[MercadoPago] No subscription found for expiring card customer:', customer_id);
    return { handled: false, action: 'subscription_not_found' };
  }

  // Log card expiring warning
  await logCardUpdate({
    subscription_id: subscription.id,
    user_id: subscription.user_id,
    customer_id,
    old_card_id: undefined,
    new_card_id: undefined,
    update_type: 'expiring_warning',
    update_reason: 'Card expiring soon - Card Updater warning',
  });

  // Update subscription with card expiring flag
  await supabaseAdmin
    .from('subscriptions')
    .update({
      card_expiring: true,
      card_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days from now
      updated_at: new Date().toISOString(),
    })
    .eq('id', subscription.id);

  console.log(`[MercadoPago] ⚠️ Card expiring warning for subscription ${subscription.id}`);

  // Send notification to user about expiring card
  await sendCardExpiringNotification(subscription.user_id, subscription.payer_email, {
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });

  return {
    handled: true,
    action: 'card_expiring_warning',
    subscription: {
      id: subscription.id,
      userId: subscription.user_id,
      status: subscription.status,
      planType: subscription.plan_type,
      externalReference: subscription.external_reference,
    },
  };
}

/**
 * Handle card.expired action
 */
async function handleCardExpired(event: WebhookEvent): Promise<WebhookProcessingResult> {
  const { customer_id } = event.data || {};

  if (!customer_id) {
    console.warn('[MercadoPago] Card expired event missing required fields');
    return { handled: false, action: 'missing_card_fields' };
  }

  // Find subscription
  const { data: subscription, error: subError } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .or(`mp_preapproval_id.eq.${customer_id},payer_email.eq.${customer_id}`)
    .single();

  if (subError || !subscription) {
    console.warn('[MercadoPago] No subscription found for expired card customer:', customer_id);
    return { handled: false, action: 'subscription_not_found' };
  }

  // Log card expired
  await logCardUpdate({
    subscription_id: subscription.id,
    user_id: subscription.user_id,
    customer_id,
    old_card_id: undefined,
    new_card_id: undefined,
    update_type: 'expired',
    update_reason: 'Card expired - payment may fail',
  });

  // Update subscription with card expired flag and trigger dunning
  await supabaseAdmin
    .from('subscriptions')
    .update({
      card_expired: true,
      card_expired_at: new Date().toISOString(),
      status: 'past_due', // Move to past_due status
      updated_at: new Date().toISOString(),
    })
    .eq('id', subscription.id);

  // Initialize dunning state for this subscription
  await initializeDunningState({
    subscriptionId: subscription.id,
    userId: subscription.user_id,
    paymentId: subscription.id,
    amount: 0,
    currency: 'USD',
    failureReason: 'card_expired',
    paymentMethod: 'card',
    externalReference: subscription.external_reference,
  });

  console.log(
    `[MercadoPago] ❌ Card expired for subscription ${subscription.id}, dunning initiated`
  );

  // Send urgent notification to user about expired card
  await sendCardExpiredNotification(subscription.user_id, subscription.payer_email, {
    expiredAt: new Date().toISOString(),
  });

  return {
    handled: true,
    action: 'card_expired_dunning_initiated',
    subscription: {
      id: subscription.id,
      userId: subscription.user_id,
      status: subscription.status,
      planType: subscription.plan_type,
      externalReference: subscription.external_reference,
    },
  };
}

// ─── Merchant Order Event Handlers ─────────────────────────────────────────────

/**
 * Handle merchant order events (from Orders API)
 */
async function handleMerchantOrderEvent(event: WebhookEvent): Promise<WebhookProcessingResult> {
  try {
    const orderId = event.resource.split('/').pop();
    if (!orderId) {
      return { handled: false, action: 'invalid_order_resource' };
    }

    console.log('[MercadoPago] Processing merchant order:', orderId);

    // Get order details using merchant order ID
    const order = await merchantOrderClient.get({ merchantOrderId: orderId });

    if (!order) {
      return { handled: false, action: 'order_not_found' };
    }

    // Log order event
    await supabaseAdmin.from('payment_events').insert({
      event_id: event.id,
      payment_id: orderId,
      external_reference: order.preference_id || order.id || '',
      status: order.status || 'unknown',
      topic: event.topic,
      action: event.action,
      received_at: event.receivedAt,
      processed_at: new Date().toISOString(),
    });

    console.log('[MercadoPago] Merchant order processed:', {
      orderId,
      status: order.status,
    });

    return {
      handled: true,
      action: 'merchant_order_processed',
      order: {
        id: orderId,
        status: order.status,
      },
    };
  } catch (error) {
    console.error('[MercadoPago] Error handling merchant order:', error);
    return {
      handled: false,
      action: 'merchant_order_error',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// ─── Logging and Notification Functions ───────────────────────────────────────

/**
 * Log payment event to activity log for audit trail
 */
async function logPaymentEvent(record: PaymentRecord, event: WebhookEvent): Promise<void> {
  try {
    await supabaseAdmin.from('payment_events').insert({
      event_id: event.id,
      payment_id: record.id,
      external_reference: record.externalReference,
      status: record.status,
      amount: record.transactionAmount,
      currency: record.currency,
      topic: event.topic,
      action: event.action,
      received_at: event.receivedAt,
      processed_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[MercadoPago] Error logging payment event:', error);
    // Don't throw - logging failure shouldn't break payment processing
  }
}

/**
 * Log card update in card history table
 */
async function logCardUpdate(params: {
  subscription_id: string;
  user_id: string;
  customer_id: string;
  old_card_id?: string;
  new_card_id?: string;
  update_type: 'automatic' | 'manual' | 'expiring_warning' | 'expired';
  update_reason: string;
}) {
  try {
    await supabaseAdmin.from('card_update_history').insert({
      subscription_id: params.subscription_id,
      user_id: params.user_id,
      customer_id: params.customer_id,
      old_card_id: params.old_card_id,
      new_card_id: params.new_card_id,
      update_type: params.update_type,
      update_reason: params.update_reason,
      updated_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[MercadoPago] Error logging card update:', error);
  }
}

/**
 * Send notification to user about card update
 */
async function sendCardUpdateNotification(
  userId: string,
  email: string,
  cardInfo: {
    oldCardId?: string;
    newCardId?: string;
    updateDate: string;
  }
) {
  try {
    // Create notification in database
    await supabaseAdmin.from('notifications').insert({
      user_id: userId,
      type: 'card_updated',
      title: 'Tarjeta actualizada automáticamente',
      message: `Tu tarjeta de pago ha sido actualizada exitosamente. Nuevo final: ****${cardInfo.newCardId?.slice(-4)}`,
      metadata: {
        email,
        oldCardId: cardInfo.oldCardId,
        newCardId: cardInfo.newCardId,
        updateDate: cardInfo.updateDate,
      },
      created_at: new Date().toISOString(),
      read: false,
    });

    console.log(`[MercadoPago] Card update notification sent to user ${userId}`);
  } catch (error) {
    console.error('[MercadoPago] Error sending card update notification:', error);
  }
}

/**
 * Send notification about expiring card
 */
async function sendCardExpiringNotification(
  userId: string,
  email: string,
  cardInfo: {
    cardId?: string;
    expiresAt: string;
  }
) {
  try {
    await supabaseAdmin.from('notifications').insert({
      user_id: userId,
      type: 'card_expiring',
      title: 'Tu tarjeta está por expirar',
      message: `Tu tarjeta de pago (****${cardInfo.cardId?.slice(-4)}) expirará pronto. Por favor actualízala para evitar interrupciones en tu suscripción.`,
      metadata: {
        email,
        cardId: cardInfo.cardId,
        expiresAt: cardInfo.expiresAt,
      },
      created_at: new Date().toISOString(),
      read: false,
    });

    console.log(`[MercadoPago] Card expiring notification sent to user ${userId}`);
  } catch (error) {
    console.error('[MercadoPago] Error sending card expiring notification:', error);
  }
}

/**
 * Send urgent notification about expired card
 */
async function sendCardExpiredNotification(
  userId: string,
  email: string,
  cardInfo: {
    cardId?: string;
    expiredAt: string;
  }
) {
  try {
    await supabaseAdmin.from('notifications').insert({
      user_id: userId,
      type: 'card_expired',
      title: 'Acción requerida: Tarjeta expirada',
      message: `Tu tarjeta de pago ha expirado. Por favor actualízala inmediatamente para reactivar tu suscripción y evitar interrupciones del servicio.`,
      metadata: {
        email,
        cardId: cardInfo.cardId,
        expiredAt: cardInfo.expiredAt,
        priority: 'urgent',
      },
      created_at: new Date().toISOString(),
      read: false,
    });

    console.log(`[MercadoPago] Card expired notification sent to user ${userId}`);
  } catch (error) {
    console.error('[MercadoPago] Error sending card expired notification:', error);
  }
}

// ─── Client Instances (needed for webhook processing) ────────────────────────

// These will be imported from the main client module in production
// For now, we'll create placeholder instances that should be replaced
let paymentClient: Payment;
let merchantOrderClient: MerchantOrder;

/**
 * Initialize webhook module with required client instances
 * This should be called during application startup
 */
export function initializeWebhookModule(clients: {
  paymentClient: Payment;
  merchantOrderClient: MerchantOrder;
}): void {
  paymentClient = clients.paymentClient;
  merchantOrderClient = clients.merchantOrderClient;
  console.log('[MercadoPago] Webhook module initialized with client instances');
}

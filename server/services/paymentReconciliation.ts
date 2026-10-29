/**
 * Payment Reconciliation Service - Daily cron job for payment sync
 *
 * Handles:
 * 1. Expired payments (PENDING > 24h)
 * 2. Huérfano payments (in Supabase but NOT in Mercado Pago)
 * 3. Synced payments (in Mercado Pago but NOT in Supabase)
 *
 * Runs daily at 3:00 AM UTC (configurable)
 */

import { supabaseAdmin } from './supabaseClient.js';
import { stateEngine } from './paymentStateEngine.js';
import { logWebhookEvent } from './webhookEventLogger.js';
import { logger } from './logger.js';
import { getPaymentById, searchPayments } from './mercadoPago.js';

export interface ReconciliationResult {
  expired_payments_found: number;
  huerfanos_found: number;
  synced_from_provider: number;
  errors: Array<{ payment_id?: string; reason: string }>;
  timestamp: Date;
}

const RECONCILIATION_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
const MAX_RECORDS_PER_QUERY = 1000;
const PENDING_EXPIRY_HOURS = 24;

/**
 * Run daily reconciliation job
 */
export async function runDailyReconciliation(): Promise<ReconciliationResult> {
  const startTime = Date.now();

  const result: ReconciliationResult = {
    expired_payments_found: 0,
    huerfanos_found: 0,
    synced_from_provider: 0,
    errors: [],
    timestamp: new Date(),
  };

  try {
    logger.info('[Reconciliation] ⏱️  Starting daily payment reconciliation');

    // 1. Handle expired payments
    const expiredResult = await handleExpiredPayments();
    result.expired_payments_found = expiredResult.count;
    result.errors.push(...expiredResult.errors);

    // 2. Handle huérfano payments
    const huerfanoResult = await handleHuerfanoPayments();
    result.huerfanos_found = huerfanoResult.count;
    result.errors.push(...huerfanoResult.errors);

    // 3. Sync from provider
    const syncResult = await syncPaymentsFromProvider();
    result.synced_from_provider = syncResult.count;
    result.errors.push(...syncResult.errors);

    const duration = Date.now() - startTime;

    logger.info('[Reconciliation] ✅ Completed', {
      expired: result.expired_payments_found,
      huerfanos: result.huerfanos_found,
      synced: result.synced_from_provider,
      errors: result.errors.length,
      durationMs: duration,
    });

    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error('[Reconciliation] ❌ Fatal error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      durationMs: duration,
    });

    throw error;
  }
}

/**
 * Handle expired payments (PENDING > 24h)
 */
async function handleExpiredPayments(): Promise<{
  count: number;
  errors: ReconciliationResult['errors'];
}> {
  const errors: ReconciliationResult['errors'] = [];
  let count = 0;

  try {
    // Calculate cutoff time
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - PENDING_EXPIRY_HOURS);

    // Query pending payments older than 24h
    const { data, error } = await supabaseAdmin
      .from('billing_ledger')
      .select('id, provider_reference_id')
      .eq('status', 'PENDING')
      .lt('created_at', cutoffTime.toISOString())
      .limit(MAX_RECORDS_PER_QUERY);

    if (error) throw error;

    if (!data || data.length === 0) {
      logger.debug('[Reconciliation] No expired payments found');
      return { count: 0, errors };
    }

    logger.info('[Reconciliation] Found expired payments', {
      count: data.length,
    });

    // Process each expired payment
    for (const record of data) {
      try {
        const transition = await stateEngine.executeTransition(
          record.provider_reference_id,
          'PENDING',
          'EXPIRED',
          'cron:expiry',
          {
            ledger_id: record.id,
            cutoff_time: cutoffTime.toISOString(),
          }
        );

        if (transition.success) {
          count++;

          // Log to webhook_events for audit
          await logWebhookEvent({
            webhook_event_id: `cron-expiry-${record.id}-${Date.now()}`,
            provider: 'mercadopago',
            topic: 'payment',
            resource_id: record.provider_reference_id,
            action: 'reconciliation.expired',
            raw_body: { ledger_id: record.id },
            source: 'reconciliation',
            signature_valid: true,
            timestamp_valid: true,
            received_at: new Date(),
          });
        } else {
          errors.push({
            payment_id: record.provider_reference_id,
            reason: transition.reason || 'Unknown reason',
          });
        }
      } catch (error) {
        errors.push({
          payment_id: record.provider_reference_id,
          reason: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  } catch (error) {
    logger.error('[Reconciliation:Expired] Error processing expired payments', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }

  return { count, errors };
}

/**
 * Handle huérfano payments (in Supabase but NOT in Mercado Pago)
 */
async function handleHuerfanoPayments(): Promise<{
  count: number;
  errors: ReconciliationResult['errors'];
}> {
  const errors: ReconciliationResult['errors'] = [];
  let count = 0;

  try {
    // Query payments NOT in terminal states
    const { data, error } = await supabaseAdmin
      .from('billing_ledger')
      .select('id, provider_reference_id, status')
      .not('status', 'in', '(EXPIRED,REJECTED,CANCELLED,REFUNDED,MISSING_AT_PROVIDER)')
      .eq('provider', 'mercadopago')
      .limit(MAX_RECORDS_PER_QUERY);

    if (error) throw error;

    if (!data || data.length === 0) {
      logger.debug('[Reconciliation] No potential huérfano payments found');
      return { count: 0, errors };
    }

    logger.info('[Reconciliation] Checking for huérfano payments', {
      total: data.length,
    });

    // For each payment, check if it exists in Mercado Pago
    for (const record of data) {
      try {
        const payment = await getPaymentById(record.provider_reference_id);

        if (!payment) {
          // Payment not found in MP → mark as MISSING_AT_PROVIDER
          const transition = await stateEngine.executeTransition(
            record.provider_reference_id,
            record.status,
            'MISSING_AT_PROVIDER',
            'cron:huerfano-detection',
            { ledger_id: record.id }
          );

          if (transition.success) {
            count++;

            // Log alert for ops
            logger.warn('[Reconciliation:Huerfano] Payment missing at provider', {
              payment_id: record.provider_reference_id,
              local_status: record.status,
              action: 'Manual investigation required',
            });

            // Log to webhook_events for audit
            await logWebhookEvent({
              webhook_event_id: `cron-huerfano-${record.id}-${Date.now()}`,
              provider: 'mercadopago',
              topic: 'payment',
              resource_id: record.provider_reference_id,
              action: 'reconciliation.huerfano',
              raw_body: { ledger_id: record.id },
              source: 'reconciliation',
              signature_valid: false,
              timestamp_valid: true,
              received_at: new Date(),
            });
          }
        }
      } catch (error) {
        // API errors are not necessarily errors (network, timeout, etc.)
        logger.debug('[Reconciliation:Huerfano] Error checking payment at provider', {
          payment_id: record.provider_reference_id,
          error: error instanceof Error ? error.message : 'Unknown error',
        });

        errors.push({
          payment_id: record.provider_reference_id,
          reason: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  } catch (error) {
    logger.error('[Reconciliation:Huerfano] Error processing huérfano payments', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }

  return { count, errors };
}

/**
 * Sync payments from Mercado Pago that don't exist in Supabase
 */
async function syncPaymentsFromProvider(): Promise<{
  count: number;
  errors: ReconciliationResult['errors'];
}> {
  const errors: ReconciliationResult['errors'] = [];
  let count = 0;

  try {
    // Query recent payments from MP (last 24h)
    const endDate = new Date();
    const beginDate = new Date();
    beginDate.setHours(beginDate.getHours() - 24);

    logger.debug('[Reconciliation:Sync] Querying Mercado Pago for recent payments', {
      begin_date: beginDate.toISOString(),
      end_date: endDate.toISOString(),
    });

    const result = await searchPayments({
      beginDate: beginDate.toISOString(),
      endDate: endDate.toISOString(),
    });

    if (!result.results || result.results.length === 0) {
      logger.debug('[Reconciliation] No payments found in Mercado Pago');
      return { count: 0, errors };
    }

    logger.info('[Reconciliation] Found payments in Mercado Pago', {
      total: result.results.length,
    });

    // Check each payment against Supabase
    for (const mpPayment of result.results) {
      if (mpPayment.id === undefined || mpPayment.id === null) {
        errors.push({ reason: 'Mercado Pago returned a payment without an id' });
        continue;
      }
      const paymentId = mpPayment.id.toString();

      try {
        // Check if payment exists in billing_ledger
        const { data: existing, error: checkError } = await supabaseAdmin
          .from('billing_ledger')
          .select('id')
          .eq('provider_reference_id', paymentId)
          .single();

        if (checkError && checkError.code !== 'PGRST116') {
          throw checkError;
        }

        if (existing) {
          // Payment already in Supabase, skip
          logger.debug('[Reconciliation:Sync] Payment already exists', { paymentId });
          continue;
        }

        // Payment NOT in Supabase → create entry with SYNCED_FROM_PROVIDER status
        const { error: insertError } = await supabaseAdmin.from('billing_ledger').insert({
          provider: 'mercadopago',
          provider_reference_id: paymentId,
          external_reference: mpPayment.external_reference || null,
          user_id: null, // Will be unknown
          status: 'SYNCED_FROM_PROVIDER', // Mark as synced but needs review
          amount: mpPayment.transaction_amount || 0,
          currency: mpPayment.currency_id || 'ARS',
          metadata: {
            synced_from_provider: true,
            sync_date: new Date().toISOString(),
            mp_status: mpPayment.status,
          },
        });

        if (insertError) {
          throw insertError;
        }

        count++;

        // Log alert for ops
        logger.warn('[Reconciliation:Sync] Payment synced from provider', {
          payment_id: paymentId,
          mp_status: mpPayment.status,
          amount: mpPayment.transaction_amount,
          action: 'Payment reconciled. User assignment required.',
        });

        // Log to webhook_events for audit
        await logWebhookEvent({
          webhook_event_id: `cron-sync-${paymentId}-${Date.now()}`,
          provider: 'mercadopago',
          topic: 'payment',
          resource_id: paymentId,
          action: 'reconciliation.synced',
          raw_body: mpPayment,
          source: 'reconciliation',
          signature_valid: true,
          timestamp_valid: true,
          received_at: new Date(),
        });
      } catch (error) {
        errors.push({
          payment_id: paymentId,
          reason: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  } catch (error) {
    logger.error('[Reconciliation:Sync] Error syncing payments from provider', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }

  return { count, errors };
}

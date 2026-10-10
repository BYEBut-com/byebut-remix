/**
 * Revenue Service - Pure Functions for MRR and Revenue Calculation
 *
 * Implements pure, deterministic functions for:
 * - MRR (Monthly Recurring Revenue) calculation
 * - MRR decline detection and alerting
 * - Revenue event recording
 *
 * All functions are pure (no side effects) and testable via property-based testing.
 *
 * Requirements: 11.1, 11.2, 11.3, 11.4
 * Properties Implemented: P25, P26, P27
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

export const BillingLedgerStatusSchema = z.enum([
  'pending',
  'approved',
  'paid',
  'active',
  'rejected',
  'refunded',
  'cancelled',
  'expired',
]);

export type BillingLedgerStatus = z.infer<typeof BillingLedgerStatusSchema>;

export const BillingLedgerEntrySchema = z.object({
  provider: z.enum(['mercadopago', 'stripe', 'manual']).default('mercadopago'),
  customer_id: z.string().min(1),
  provider_reference_id: z.string().min(1),
  provider_event_id: z.string().min(1).optional(),
  provider_event_type: z.string().min(1).optional(),
  provider_subscription_id: z.string().min(1).nullable().optional(),
  subscription_id: z.string().uuid().nullable().optional(),
  amount_native: z.number().nonnegative().optional(),
  amount_usd: z.number().nonnegative().nullable().optional(),
  currency: z.string().default('USD'),
  billing_cycle: z.enum(['monthly', 'quarterly', 'annual', 'one_time']).nullable().optional(),
  status: BillingLedgerStatusSchema.default('pending'),
  is_recurring: z.boolean().default(false),
  is_refunded: z.boolean().default(false),
  period_start: z.string().datetime().nullable().optional(),
  period_end: z.string().datetime().nullable().optional(),
  approved_at: z.string().datetime().nullable().optional(),
  created_at: z.string().datetime().optional(),
});

export type BillingLedgerEntry = z.infer<typeof BillingLedgerEntrySchema>;

/**
 * Schema for Revenue Sources (§11 Revenue Service in design)
 * Updated for Multi-Model Billing (2026-10-09)
 */
export const RevenueSourceSchema = z.enum([
  // Legacy sources
  'subscription_family',
  'subscription_enterprise',
  'subscription_school',
  'nft_sale',
  'nft_marketplace_fee',
  'b2b_data_package',
  'carbon_credit',
  'white_label_license',
  'public_api_usage',
  // New multi-model streams
  'performance_casino',
  'performance_government',
  'performance_retail',
  'esg_certification',
  'data_analytics',
  'data_benchmarking',
  'data_insights',
  'data_api',
  'consulting_implementation',
  'consulting_optimization',
  'consulting_esg',
  'consulting_training',
]);

export type RevenueSource = z.infer<typeof RevenueSourceSchema>;

/**
 * Schema for Revenue Events
 * Requirement: 11.1 - Revenue Service SHALL consolidate metrics of ingreso
 */
export const RevenueEventSchema = z.object({
  source: RevenueSourceSchema,
  amount_usd: z.number().nonnegative(),
  amount_bye: z.number().nonnegative().optional(),
  currency: z.string().default('USD'),
  event_type: z.string(),
  reference_id: z.string(),
  created_at: z.string().datetime(),
});

export type RevenueEvent = z.infer<typeof RevenueEventSchema>;

/**
 * Schema for Subscription with monthly amount (used in calculateMRR)
 */
export const ActiveSubscriptionSchema = z.object({
  monthly_amount_usd: z.number().nonnegative(),
});

export type ActiveSubscription = z.infer<typeof ActiveSubscriptionSchema>;

/**
 * PURE FUNCTION: Calculate MRR from active subscriptions
 *
 * Property 25 (Requirement 11.2):
 * `calculateMRR([...subs])` == suma aritmética exacta de todos los `monthly_amount_usd`
 * ARR = MRR * 12
 *
 * @param activeSubscriptions Array of subscriptions with monthly_amount_usd
 * @returns MRR in USD, always >= 0
 *
 * Invariant: MRR is never negative. Each subscription contribution is >= 0.
 * Deterministic: Same input always produces same output.
 * No side effects: Pure calculation.
 */
export function calculateMRR(activeSubscriptions: ActiveSubscription[]): number {
  if (!Array.isArray(activeSubscriptions)) {
    throw new Error('calculateMRR: activeSubscriptions must be an array');
  }

  // Sum all monthly amounts, ensure each is >= 0
  const mrr = activeSubscriptions.reduce((sum, subscription) => {
    const amount = subscription.monthly_amount_usd;

    // Validate each subscription has valid amount
    if (typeof amount !== 'number' || amount < 0) {
      throw new Error(`calculateMRR: subscription has invalid monthly_amount_usd: ${amount}`);
    }

    return sum + amount;
  }, 0);

  // Round to 2 decimal places to avoid floating point errors
  return Math.round(mrr * 100) / 100;
}

const BILLING_CYCLE_MONTHS: Record<string, number> = {
  monthly: 1,
  quarterly: 3,
  annual: 12,
  one_time: 1,
};

export function calculateMRRFromBillingLedger(ledgerEntries: BillingLedgerEntry[]): number {
  if (!Array.isArray(ledgerEntries)) {
    throw new Error('calculateMRRFromBillingLedger: ledgerEntries must be an array');
  }

  let mrr = 0;

  for (const entry of ledgerEntries) {
    const validatedEntry = BillingLedgerEntrySchema.parse(entry);

    const isApprovedRecurring =
      validatedEntry.is_recurring &&
      !validatedEntry.is_refunded &&
      (validatedEntry.status === 'approved' ||
        validatedEntry.status === 'active' ||
        validatedEntry.status === 'paid');

    if (!isApprovedRecurring) {
      continue;
    }

    if (validatedEntry.currency.toUpperCase() !== 'USD') {
      throw new Error('calculateMRRFromBillingLedger: currency must be converted to USD');
    }

    if (validatedEntry.amount_usd == null || !validatedEntry.billing_cycle) {
      throw new Error('calculateMRRFromBillingLedger: verified USD amount and billing cycle required');
    }

    const months = BILLING_CYCLE_MONTHS[validatedEntry.billing_cycle];
    if (months === undefined) {
      throw new Error('calculateMRRFromBillingLedger: unsupported billing cycle');
    }

    const monthlyEquivalent = validatedEntry.amount_usd / months;
    mrr += monthlyEquivalent;
  }

  return Math.round(mrr * 100) / 100;
}

/**
 * PURE FUNCTION: Calculate ARR from MRR
 *
 * @param mrr Monthly Recurring Revenue
 * @returns Annual Recurring Revenue (MRR * 12)
 */
export function calculateARR(mrr: number): number {
  if (typeof mrr !== 'number' || mrr < 0) {
    throw new Error('calculateARR: mrr must be a non-negative number');
  }
  return Math.round(mrr * 12 * 100) / 100;
}

/**
 * PURE FUNCTION: Check if MRR has declined beyond threshold
 *
 * Property 26 (Requirement 11.3):
 * `checkMRRDeclineAlert(prev, curr)` retorna `true` si y solo si `curr < prev * 0.9`
 * `false` cuando `prev <= 0` (no hay baseline anterior)
 *
 * Requirement 11.3: WHEN el MRR decrece más del 10% respecto al mes anterior,
 * THE Revenue Service SHALL generar una alerta automática.
 *
 * @param mrrPrev Previous month MRR
 * @param mrrCurr Current month MRR
 * @param thresholdPercentage Decline threshold (default 10, meaning 10% decline triggers alert)
 * @returns true if decline detected, false otherwise
 *
 * Invariant: Returns false if previous MRR <= 0 (cannot calculate meaningful decline)
 * Deterministic: Same input always produces same output.
 * No side effects: Pure calculation.
 */
export function checkMRRDeclineAlert(
  mrrPrev: number,
  mrrCurr: number,
  thresholdPercentage: number = 10
): boolean {
  // Validate inputs
  if (typeof mrrPrev !== 'number' || typeof mrrCurr !== 'number') {
    throw new Error('checkMRRDeclineAlert: mrrPrev and mrrCurr must be numbers');
  }

  if (mrrPrev < 0 || mrrCurr < 0) {
    throw new Error('checkMRRDeclineAlert: MRR values must be non-negative');
  }

  if (thresholdPercentage <= 0 || thresholdPercentage > 100) {
    throw new Error('checkMRRDeclineAlert: thresholdPercentage must be in (0, 100]');
  }

  // No baseline or both are zero: no meaningful decline
  if (mrrPrev <= 0) {
    return false;
  }

  // Calculate decline threshold (e.g., 10% decline = threshold of 0.9)
  const declineThreshold = 1 - thresholdPercentage / 100;
  const alertThreshold = mrrPrev * declineThreshold;

  // Alert if current MRR falls below threshold
  return mrrCurr < alertThreshold;
}

/**
 * Record a revenue event in the revenue_events table
 *
 * Property 27 (Requirement 11.1):
 * Para cualquier evento de ingreso válido, `recordRevenueEvent` inserta exactamente 1
 * registro con todos los campos requeridos
 *
 * Requirement 11.1: THE Revenue Service SHALL consolidate metrics of ingreso
 * in revenue_events table
 *
 * @param event Revenue event to record (without created_at)
 * @throws Error if insertion fails
 */
export async function recordRevenueEvent(event: Omit<RevenueEvent, 'created_at'>): Promise<void> {
  // Validate event schema
  const validatedEvent = RevenueEventSchema.parse({
    ...event,
    created_at: new Date().toISOString(),
  });

  // Insert into Supabase
  const { error } = await supabaseAdmin.from('revenue_events').insert(validatedEvent);

  if (error) {
    logger.error('[RevenueService] Failed to record revenue event', {
      error: error.message,
      event: validatedEvent,
    });
    throw new Error(`revenue_events insert failed: ${error.message}`);
  }

  logger.info('[RevenueService] Revenue event recorded', {
    source: validatedEvent.source,
    amount_usd: validatedEvent.amount_usd,
  });
}

export async function recordBillingLedgerEntry(entry: BillingLedgerEntry): Promise<void> {
  const validatedEntry = BillingLedgerEntrySchema.parse(entry);
  const currency = validatedEntry.currency.toUpperCase();
  const amountNative = validatedEntry.amount_native ?? validatedEntry.amount_usd;
  if (amountNative == null) {
    throw new Error('billing ledger entry requires a native transaction amount');
  }

  const amountUsd = currency === 'USD' ? (validatedEntry.amount_usd ?? amountNative) : null;
  if (currency === 'USD' && amountUsd !== amountNative) {
    throw new Error('USD ledger amount must equal the provider transaction amount');
  }

  const eventTime = validatedEntry.created_at ?? new Date().toISOString();
  const providerEventId = validatedEntry.provider_event_id ??
    `${validatedEntry.provider_reference_id}:${validatedEntry.status}:${eventTime}`;

  const { error: eventError } = await supabaseAdmin
    .from('billing_provider_events')
    .upsert(
      {
        provider: validatedEntry.provider,
        provider_event_id: providerEventId,
        provider_reference_id: validatedEntry.provider_reference_id,
        provider_subscription_id: validatedEntry.provider_subscription_id ?? null,
        event_type: validatedEntry.provider_event_type ?? `payment.${validatedEntry.status}`,
        status: validatedEntry.status,
        amount_native: amountNative,
        currency,
        occurred_at: eventTime,
      },
      { onConflict: 'provider,provider_event_id', ignoreDuplicates: true }
    );

  if (eventError) {
    logger.error('[RevenueService] Failed to record provider billing event', {
      error: eventError.message,
      provider: validatedEntry.provider,
      provider_event_id: providerEventId,
    });
    throw new Error(`billing_provider_events insert failed: ${eventError.message}`);
  }

  const { error } = await supabaseAdmin
    .from('billing_ledger')
    .upsert(
      {
        provider: validatedEntry.provider,
        customer_id: validatedEntry.customer_id,
        provider_reference_id: validatedEntry.provider_reference_id,
        provider_subscription_id: validatedEntry.provider_subscription_id ?? null,
        subscription_id: validatedEntry.subscription_id ?? null,
        amount_native: amountNative,
        amount_usd: amountUsd,
        currency,
        billing_cycle: validatedEntry.billing_cycle ?? null,
        status: validatedEntry.status,
        is_recurring: validatedEntry.is_recurring,
        is_refunded: validatedEntry.is_refunded,
        period_start: validatedEntry.period_start ?? null,
        period_end: validatedEntry.period_end ?? null,
        approved_at: validatedEntry.approved_at ?? validatedEntry.created_at ?? null,
        created_at: eventTime,
      },
      { onConflict: 'provider,provider_reference_id' }
    );

  if (error) {
    logger.error('[RevenueService] Failed to record billing ledger entry', {
      error: error.message,
      entry: validatedEntry,
    });
    throw new Error(`billing_ledger insert failed: ${error.message}`);
  }

  logger.info('[RevenueService] Billing ledger recorded', {
    provider: validatedEntry.provider,
    provider_reference_id: validatedEntry.provider_reference_id,
    status: validatedEntry.status,
    amount_usd: validatedEntry.amount_usd,
  });
}

/**
 * Current schema does not identify active billing cycles or reliably link
 * approved payments and refunds. Do not infer revenue from recent events.
 */
export async function generateRevenueMetricsReport(): Promise<
  | {
      data_status: 'unavailable';
      reason_code:
        | 'BILLING_AND_PAYMENT_LEDGER_INCOMPLETE'
        | 'BILLING_CURRENCY_CONVERSION_UNVERIFIED'
        | 'BILLING_INTERVAL_UNVERIFIED';
      currency: 'USD';
      revenue_collected_usd: null;
      mrr_usd: null;
      arr_usd: null;
      churn_rate: null;
      arpu_by_segment: null;
      calculated_at: string;
    }
  | {
      data_status: 'ready';
      reason_code: 'BILLING_LEDGER_VERIFIED';
      currency: 'USD';
      revenue_collected_usd: number;
      mrr_usd: number;
      arr_usd: number;
      churn_rate: number | null;
      arpu_by_segment: Record<string, number> | null;
      calculated_at: string;
    }
> {
  try {
    const { data, error } = await supabaseAdmin
      .from('billing_ledger')
      .select('*')
      .in('status', ['approved', 'paid', 'active'])
      .eq('is_refunded', false)
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
      return {
        data_status: 'unavailable',
        reason_code: 'BILLING_AND_PAYMENT_LEDGER_INCOMPLETE',
        currency: 'USD',
        revenue_collected_usd: null,
        mrr_usd: null,
        arr_usd: null,
        churn_rate: null,
        arpu_by_segment: null,
        calculated_at: new Date().toISOString(),
      };
    }

    if (data.some((row) => String(row.currency ?? 'USD').toUpperCase() !== 'USD')) {
      logger.warn('[RevenueService] Billing report withheld due to unconverted currencies');
      return {
        data_status: 'unavailable',
        reason_code: 'BILLING_CURRENCY_CONVERSION_UNVERIFIED',
        currency: 'USD',
        revenue_collected_usd: null,
        mrr_usd: null,
        arr_usd: null,
        churn_rate: null,
        arpu_by_segment: null,
        calculated_at: new Date().toISOString(),
      };
    }

    if (
      data.some(
        (row) =>
          row.is_recurring &&
          (row.status === 'approved' || row.status === 'paid' || row.status === 'active') &&
          !row.billing_cycle
      )
    ) {
      logger.warn('[RevenueService] Billing report withheld due to unverified billing intervals');
      return {
        data_status: 'unavailable',
        reason_code: 'BILLING_INTERVAL_UNVERIFIED',
        currency: 'USD',
        revenue_collected_usd: null,
        mrr_usd: null,
        arr_usd: null,
        churn_rate: null,
        arpu_by_segment: null,
        calculated_at: new Date().toISOString(),
      };
    }

    const ledgerEntries = data.map((row) => ({
      provider: row.provider ?? 'mercadopago',
      customer_id: row.customer_id ?? row.user_id ?? 'unknown',
      provider_reference_id: row.provider_reference_id ?? String(row.id ?? 'unknown'),
      subscription_id: row.subscription_id ?? null,
      amount_native: Number(row.amount_native ?? row.amount_usd ?? 0),
      amount_usd: row.amount_usd == null ? null : Number(row.amount_usd),
      currency: row.currency ?? 'USD',
      billing_cycle: row.billing_cycle ?? null,
      status: row.status ?? 'approved',
      is_recurring: row.is_recurring ?? false,
      is_refunded: row.is_refunded ?? false,
      period_start: row.period_start ?? null,
      period_end: row.period_end ?? null,
      approved_at: row.approved_at ?? row.created_at ?? null,
      created_at: row.created_at ?? new Date().toISOString(),
    })) as BillingLedgerEntry[];

    const revenueCollectedUsd = ledgerEntries.reduce(
      (sum, entry) => sum + (entry.amount_usd ?? 0),
      0
    );
    const mrrUsd = calculateMRRFromBillingLedger(ledgerEntries);
    const arrUsd = calculateARR(mrrUsd);

    return {
      data_status: 'ready',
      reason_code: 'BILLING_LEDGER_VERIFIED',
      currency: 'USD',
      revenue_collected_usd: Math.round(revenueCollectedUsd * 100) / 100,
      mrr_usd: Number(mrrUsd.toFixed(2)),
      arr_usd: Number(arrUsd.toFixed(2)),
      churn_rate: null,
      arpu_by_segment: null,
      calculated_at: new Date().toISOString(),
    };
  } catch (error) {
    logger.warn('[RevenueService] Billing ledger unavailable for metrics', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return {
      data_status: 'unavailable',
      reason_code: 'BILLING_AND_PAYMENT_LEDGER_INCOMPLETE',
      currency: 'USD',
      revenue_collected_usd: null,
      mrr_usd: null,
      arr_usd: null,
      churn_rate: null,
      arpu_by_segment: null,
      calculated_at: new Date().toISOString(),
    };
  }
}

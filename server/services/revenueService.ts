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

/**
 * Schema for Revenue Sources (§11 Revenue Service in design)
 */
export const RevenueSourceSchema = z.enum([
  'subscription_family',
  'subscription_enterprise',
  'subscription_school',
  'nft_sale',
  'nft_marketplace_fee',
  'b2b_data_package',
  'carbon_credit',
  'white_label_license',
  'public_api_usage',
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
      throw new Error(
        `calculateMRR: subscription has invalid monthly_amount_usd: ${amount}`
      );
    }

    return sum + amount;
  }, 0);

  // Round to 2 decimal places to avoid floating point errors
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
export async function recordRevenueEvent(
  event: Omit<RevenueEvent, 'created_at'>
): Promise<void> {
  // Validate event schema
  const validatedEvent = RevenueEventSchema.parse({
    ...event,
    created_at: new Date().toISOString(),
  });

  // Insert into Supabase
  const { error } = await supabaseAdmin
    .from('revenue_events')
    .insert(validatedEvent);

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

/**
 * Generate Monthly Recurring Revenue report
 * 
 * Requirement 11.2: THE Revenue Service SHALL calculate y exponer MRR, ARR,
 * churn rate y ARPU per segment
 * 
 * @returns Object with MRR, ARR and other metrics
 */
export async function generateMRRReport(): Promise<{
  mrr_usd: number;
  arr_usd: number;
  calculated_at: string;
}> {
  try {
    // Query active subscriptions from subscription_events
    const { data: subscriptionData, error: subscriptionError } = await supabaseAdmin
      .from('revenue_events')
      .select('amount_usd')
      .eq('source', 'subscription_family')
      .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());

    if (subscriptionError) {
      throw new Error(`Failed to query revenue_events: ${subscriptionError.message}`);
    }

    // Calculate MRR from subscriptions
    const monthlyAmounts = (subscriptionData || []).map(row => ({
      monthly_amount_usd: row.amount_usd,
    }));

    const mrr = calculateMRR(monthlyAmounts);
    const arr = calculateARR(mrr);

    return {
      mrr_usd: mrr,
      arr_usd: arr,
      calculated_at: new Date().toISOString(),
    };
  } catch (error) {
    logger.error('[RevenueService] Failed to generate MRR report', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

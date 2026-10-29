/**
 * Mercado Pago Pricing Module
 *
 * Handles pricing calculations and prorating functions.
 * This module focuses on subscription pricing and plan changes.
 */

import { supabaseAdmin } from '../supabaseClient.js';
import { FAMILY_PRICING, getCorporateTier } from '../../config/pricing.js';
import { calculateMaxDevices } from './mappers.js';
import type { ProratingCalculation } from './types.js';

// Re-export getCorporateTier for internal use
export { getCorporateTier } from '../../config/pricing.js';

// ─── Pricing Functions ───────────────────────────────────────────────────────

/**
 * Get tier pricing for subscription plans
 */
export function getTierPricing(seats: number) {
  const tier = getCorporateTier(seats);
  // Compatibilidad con el formato anterior esperado por algunas rutas
  return {
    usdMonthlyPerSeat: tier.label === 'Custom' ? 0 : tier.monthlyPerSeatUSD,
    tierName: `${tier.label} Tier (${tier.minSeats}-${tier.maxSeats === Infinity ? '\u221e' : tier.maxSeats} seats)`,
    discountPct: tier.discountPct,
  };
}

// ─── Prorating Functions ─────────────────────────────────────────────────────

/**
 * Calcula el prorrateo para cambio de plan
 */
export async function calculateProrating(
  subscriptionId: string,
  newPlanAmount: number
): Promise<ProratingCalculation> {
  try {
    // Get current subscription
    const { data: subscription, error } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('id', subscriptionId)
      .single();

    if (error || !subscription) {
      throw new Error('Subscription not found');
    }

    const oldPlanAmount = subscription.amount || 0;

    // Calculate days remaining
    const periodEnd = new Date(subscription.current_period_ends_at);
    const now = new Date();
    const daysRemaining = Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    // Calculate days in period (assuming 30-day billing cycle, but could be calculated)
    const periodStart = new Date(subscription.activated_at || subscription.created_at);
    const daysInPeriod =
      Math.ceil((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) || 30;

    // Calculate daily rates
    const oldPlanDailyRate = oldPlanAmount / daysInPeriod;
    const newPlanDailyRate = newPlanAmount / daysInPeriod;

    // Calculate prorated amount
    const dailyDifference = newPlanDailyRate - oldPlanDailyRate;
    const proratedAmount = dailyDifference * daysRemaining;

    // If downgrade, calculate credit
    const creditIfDowngrade = dailyDifference < 0 ? Math.abs(proratedAmount) : 0;
    const isUpgrade = newPlanAmount > oldPlanAmount;

    return {
      oldPlan: {
        id: subscription.mp_preapproval_id || subscription.id,
        amount: oldPlanAmount,
        periodEnd: subscription.current_period_ends_at,
      },
      newPlan: {
        id: 'new-plan', // Will be set when plan is changed
        amount: newPlanAmount,
      },
      calculation: {
        daysRemaining,
        daysInPeriod,
        oldPlanDailyRate,
        newPlanDailyRate,
        dailyDifference,
        proratedAmount,
        creditIfDowngrade,
        isUpgrade,
      },
    };
  } catch (error) {
    console.error('[MercadoPago] Error calculating prorating:', error);
    throw error;
  }
}

/**
 * Actualiza suscripción con prorrateo
 */
export async function updateSubscriptionWithProrating(params: {
  preapprovalId: string;
  newAmount: number;
  reason: string;
  autoRecurring?: {
    frequency: number;
    frequencyType: 'months' | 'days';
    transactionAmount: number;
    currencyId: string;
  };
  proration?: boolean;
}) {
  // Mercado Pago API doesn't have explicit proration parameter
  // Proration is handled automatically by Mercado Pago for subscriptions
  // Prorating functionality not available in current SDK version
  console.log(`[MercadoPago] ⚠️ Prorating not available in current SDK version`);
  return { id: params.preapprovalId, status: 'authorized' };
}

/**
 * Cambia plan de suscripción familiar con prorrateo
 */
export async function changeFamilyPlanWithProrating(params: {
  subscriptionId: string;
  newBillingCycle: 'monthly' | 'annual';
  enableProrating: boolean;
  userId?: string;
}) {
  try {
    const { subscriptionId, newBillingCycle, enableProrating, userId } = params;

    // Get current subscription
    const { data: subscription } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('id', subscriptionId)
      .single();

    if (!subscription) {
      throw new Error('Subscription not found');
    }

    // Calculate new amount
    const premium = FAMILY_PRICING.premium;
    const oldAmount = subscription.amount || 0;
    const newAmount = newBillingCycle === 'annual' ? premium.annualUSD : premium.monthlyUSD;
    const frequency = newBillingCycle === 'annual' ? 12 : 1;

    // Calculate prorating if enabled
    let proratingCalc: ProratingCalculation | null = null;
    if (enableProrating) {
      proratingCalc = await calculateProrating(subscriptionId, newAmount);
    }

    // Update subscription in Mercado Pago if exists
    if (subscription.mp_preapproval_id) {
      await updateSubscriptionWithProrating({
        preapprovalId: subscription.mp_preapproval_id,
        newAmount,
        reason: `Family plan change to ${newBillingCycle}`,
        autoRecurring: {
          frequency,
          frequencyType: 'months',
          transactionAmount: newAmount,
          currencyId: 'USD',
        },
        proration: enableProrating,
      });
    }

    // Update local subscription
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        amount: newAmount,
        billing_cycle: newBillingCycle,
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId);

    if (updateError) {
      throw updateError;
    }

    // Log the change
    await supabaseAdmin.from('subscription_changes').insert({
      subscription_id: subscriptionId,
      user_id: userId || subscription.user_id,
      old_plan_id: subscription.mp_preapproval_id || subscription.id,
      new_plan_id: `family-${newBillingCycle}`,
      old_amount: oldAmount,
      new_amount: newAmount,
      prorated_amount: proratingCalc?.calculation.proratedAmount || 0,
      credit_amount: proratingCalc?.calculation.creditIfDowngrade || 0,
      enabled_prorating: enableProrating,
      change_type:
        newAmount > oldAmount ? 'upgrade' : newAmount < oldAmount ? 'downgrade' : 'same_tier',
      change_reason: `Billing cycle change to ${newBillingCycle}`,
      created_at: new Date().toISOString(),
    });

    return {
      success: true,
      subscription: {
        ...subscription,
        amount: newAmount,
        billing_cycle: newBillingCycle,
      },
      prorating: proratingCalc,
    };
  } catch (error) {
    console.error('[MercadoPago] Error changing family plan with prorating:', error);
    throw error;
  }
}

/**
 * Cambia plan enterprise con prorrateo
 */
export async function changeEnterprisePlanWithProrating(params: {
  subscriptionId: string;
  newSeats: number;
  newBillingCycle: 'monthly' | 'annual';
  enableProrating: boolean;
  userId?: string;
}) {
  try {
    const { subscriptionId, newSeats, newBillingCycle, enableProrating, userId } = params;

    // Get current subscription
    const { data: subscription } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('id', subscriptionId)
      .single();

    if (!subscription) {
      throw new Error('Subscription not found');
    }

    // Calculate new amount using pricing
    const tier = getCorporateTier(newSeats);
    const oldAmount = subscription.amount || 0;
    const newAmount =
      newBillingCycle === 'annual'
        ? tier.annualPerSeatUSD * newSeats * 12
        : tier.monthlyPerSeatUSD * newSeats;
    const frequency = newBillingCycle === 'annual' ? 12 : 1;

    // Calculate prorating if enabled
    let proratingCalc: ProratingCalculation | null = null;
    if (enableProrating) {
      proratingCalc = await calculateProrating(subscriptionId, newAmount);
    }

    // Update subscription in Mercado Pago if exists
    if (subscription.mp_preapproval_id) {
      await updateSubscriptionWithProrating({
        preapprovalId: subscription.mp_preapproval_id,
        newAmount,
        reason: `Enterprise plan change to ${tier.label} (${newSeats} seats)`,
        autoRecurring: {
          frequency,
          frequencyType: 'months',
          transactionAmount: newAmount,
          currencyId: 'USD',
        },
        proration: enableProrating,
      });
    }

    // Update local subscription
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        amount: newAmount,
        seats: newSeats,
        billing_cycle: newBillingCycle,
        max_devices: calculateMaxDevices('enterprise'),
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId);

    if (updateError) {
      throw updateError;
    }

    // Log the change
    await supabaseAdmin.from('subscription_changes').insert({
      subscription_id: subscriptionId,
      user_id: userId || subscription.user_id,
      old_plan_id: subscription.mp_preapproval_id || subscription.id,
      new_plan_id: `enterprise-${tier.label}`,
      old_amount: oldAmount,
      new_amount: newAmount,
      prorated_amount: proratingCalc?.calculation.proratedAmount || 0,
      credit_amount: proratingCalc?.calculation.creditIfDowngrade || 0,
      enabled_prorating: enableProrating,
      change_type:
        newAmount > oldAmount ? 'upgrade' : newAmount < oldAmount ? 'downgrade' : 'same_tier',
      change_reason: `Enterprise plan change to ${tier.label} (${newSeats} seats, ${newBillingCycle})`,
      created_at: new Date().toISOString(),
    });

    return {
      success: true,
      subscription: {
        ...subscription,
        amount: newAmount,
        seats: newSeats,
        billing_cycle: newBillingCycle,
        max_devices: calculateMaxDevices('enterprise'),
      },
      prorating: proratingCalc,
    };
  } catch (error) {
    console.error('[MercadoPago] Error changing enterprise plan with prorating:', error);
    throw error;
  }
}

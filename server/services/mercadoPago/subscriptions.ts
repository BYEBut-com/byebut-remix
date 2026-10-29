/**
 * Mercado Pago Subscriptions Module
 *
 * Handles all subscription creation and management functions.
 * This module focuses on creating and managing Mercado Pago subscriptions.
 */

import { PreApprovalPlan } from 'mercadopago';
import { supabaseAdmin } from '../supabaseClient.js';
import { FAMILY_PRICING, getFamilyPlanPrice } from '../../config/pricing.js';
import { calculateMaxDevices } from './mappers.js';
import { getTierPricing, getCorporateTier } from './pricing.js';
import type {
  SubscriptionPlanRequest,
  SubscriptionPlanResponse,
  ProratingCalculation,
} from './types.js';

// ─── Client Instances (will be initialized from main module) ─────────────────────

let preapprovalPlan: PreApprovalPlan;
let mpAccessToken: string;
let FORCE_SIMULATION: boolean;

/**
 * Initialize subscriptions module with required dependencies
 */
export function initializeSubscriptionsModule(deps: {
  preapprovalPlan: PreApprovalPlan;
  mpAccessToken: string;
  FORCE_SIMULATION: boolean;
}): void {
  preapprovalPlan = deps.preapprovalPlan;
  mpAccessToken = deps.mpAccessToken;
  FORCE_SIMULATION = deps.FORCE_SIMULATION;
  console.log('[MercadoPago] Subscriptions module initialized');
}

// ─── Subscription Creation Functions ───────────────────────────────────────────

/**
 * Create a recurring subscription (preapproval plan) in Mercado Pago
 */
export async function createSubscriptionPlan(
  req: SubscriptionPlanRequest
): Promise<SubscriptionPlanResponse> {
  // Validate configuration first
  if (!mpAccessToken) {
    const errorMsg =
      '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured. ' +
      'Subscription plans cannot be created without payment provider configuration. ' +
      'Contact your system administrator.';
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  if (FORCE_SIMULATION) {
    // Simulation mode (only for tests)
    console.log('[MercadoPago] Simulation mode - creating fake subscription plan');
    return {
      id: `sim-${Date.now()}`,
      preapprovalPlanId: `MP-PLAN-SIM-${Math.floor(100000 + Math.random() * 900000)}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-${Date.now()}`,
      status: 'pending',
      reason: req.reason,
      externalReference: req.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  // Calculate tier pricing
  const tier = getTierPricing(req.seats);

  try {
    const body = {
      reason: req.reason,
      external_reference: req.externalReference,
      payer_email: req.payerEmail,
      auto_recurring: {
        frequency: req.billingCycle === 'annual' ? 12 : 1,
        frequency_type: 'months' as const,
        transaction_amount: req.totalAmount,
        currency_id: req.currency,
        billing_day: 1,
        free_trial: {
          frequency: 14,
          frequency_type: 'days' as const,
        },
      },
      // Redirect to dashboard with payment status query param
      // Success/failure/pending status is determined by webhook handler
      back_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard?payment_status=success`,
      status: 'active',
    };

    const result = await preapprovalPlan.create({ body });

    return {
      id: result.id || `mp-${Date.now()}`,
      preapprovalPlanId: result.id || `MP-PLAN-${Date.now()}`,
      initPoint: result.init_point || '',
      status: result.status || 'pending',
      reason: result.reason || req.reason,
      externalReference: (result as any).external_reference || req.externalReference,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating subscription plan:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to create subscription plan');
  }
}

// ─── Family Premium Subscription ─────────────────────────────────────────────

/**
 * Crea una suscripción recurrente para el Plan Premium Familiar.
 * Precio y trial se leen de server/config/pricing.ts (fuente única de verdad).
 */
export async function createFamilySubscription(params: {
  payerEmail: string;
  billingCycle: 'monthly' | 'annual';
  currency?: string;
  externalReference: string;
}): Promise<SubscriptionPlanResponse> {
  if (!mpAccessToken) {
    const msg = '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured.';
    console.error(msg);
    throw new Error(msg);
  }

  const premium = FAMILY_PRICING.premium;
  const requestedCurrency = (params.currency || 'UYU').toUpperCase();
  const { amount: totalAmount, currency: selectedCurrency } = getFamilyPlanPrice(
    premium,
    params.billingCycle,
    requestedCurrency
  );
  const frequency = params.billingCycle === 'annual' ? 12 : 1;
  const planReason =
    selectedCurrency === 'UYU'
      ? (premium.mpPlanReasonUYU || 'Suscripción ByeBut Premium Familiar (Uruguay)')
      : premium.mpPlanReason;

  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - creating fake family subscription');
    return {
      id: `sim-fam-${Date.now()}`,
      preapprovalPlanId: `MP-FAM-SIM-${Math.floor(100000 + Math.random() * 900000)}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-FAM-${Date.now()}`,
      status: 'pending',
      reason: planReason,
      externalReference: params.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  try {
    const body = {
      reason: planReason,
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      auto_recurring: {
        frequency,
        frequency_type: 'months' as const,
        transaction_amount: totalAmount,
        currency_id: selectedCurrency,
        billing_day: 1,
        free_trial: {
          frequency: premium.trialDays,
          frequency_type: 'days' as const,
        },
      },
      // Redirect to dashboard with payment status query param
      // Success/failure/pending status is determined by webhook handler
      back_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard?payment_status=success`,
      status: 'active',
    };

    const result = await preapprovalPlan.create({ body });

    console.log(
      `[MercadoPago] ✅ Family subscription created: ${result.id} for ${params.payerEmail}`
    );

    return {
      id: result.id || `mp-fam-${Date.now()}`,
      preapprovalPlanId: result.id || `MP-FAM-${Date.now()}`,
      initPoint: result.init_point || '',
      status: result.status || 'pending',
      reason: planReason,
      externalReference: (result as any).external_reference || params.externalReference,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating family subscription:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create family subscription'
    );
  }
}

/**
 * Crea una suscripción familiar con card token (CRÍTICO para planes asociados)
 * Las suscripciones con plan asociado SIEMPRE requieren card_token_id y status 'authorized'
 */
export async function createFamilySubscriptionWithCardToken(params: {
  payerEmail: string;
  billingCycle: 'monthly' | 'annual';
  currency?: string;
  externalReference: string;
  cardTokenId: string;
}): Promise<SubscriptionPlanResponse> {
  if (!mpAccessToken) {
    const msg = '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured.';
    console.error(msg);
    throw new Error(msg);
  }

  if (!params.cardTokenId) {
    const msg =
      '[MercadoPago] ❌ VALIDATION ERROR: cardTokenId is required for family subscriptions with associated plan.';
    console.error(msg);
    throw new Error(msg);
  }

  const premium = FAMILY_PRICING.premium;
  const requestedCurrency = (params.currency || 'UYU').toUpperCase();
  const { amount: totalAmount, currency: selectedCurrency } = getFamilyPlanPrice(
    premium,
    params.billingCycle,
    requestedCurrency
  );
  const frequency = params.billingCycle === 'annual' ? 12 : 1;
  const planReason =
    selectedCurrency === 'UYU'
      ? (premium.mpPlanReasonUYU || 'Suscripción ByeBut Premium Familiar (Uruguay)')
      : premium.mpPlanReason;

  if (FORCE_SIMULATION) {
    console.log(
      '[MercadoPago] Simulation mode - creating fake family subscription with card token'
    );
    return {
      id: `sim-fam-${Date.now()}`,
      preapprovalPlanId: `MP-FAM-SIM-${Math.floor(100000 + Math.random() * 900000)}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-FAM-${Date.now()}`,
      status: 'authorized',
      reason: planReason,
      externalReference: params.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  try {
    const body = {
      reason: planReason,
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      card_token_id: params.cardTokenId, // OBLIGATORIO para planes asociados
      auto_recurring: {
        frequency,
        frequency_type: 'months' as const,
        transaction_amount: totalAmount,
        currency_id: selectedCurrency,
        billing_day: 1,
        free_trial: {
          frequency: premium.trialDays,
          frequency_type: 'days' as const,
        },
      },
      // Redirect to dashboard with payment status query param
      // Success/failure/pending status is determined by webhook handler
      back_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard?payment_status=success`,
      status: 'authorized', // OBLIGATORIO para planes asociados
    };

    const result = await preapprovalPlan.create({ body });

    console.log(
      `[MercadoPago] ✅ Family subscription with card token created: ${result.id} for ${params.payerEmail}`
    );

    // Log de card token usage
    await logCardTokenUsage(params.externalReference, params.cardTokenId, 'family_subscription');

    return {
      id: result.id || `mp-fam-${Date.now()}`,
      preapprovalPlanId: result.id || `MP-FAM-${Date.now()}`,
      initPoint: result.init_point || '',
      status: result.status || 'authorized',
      reason: premium.mpPlanReason,
      externalReference: (result as any).external_reference || params.externalReference,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating family subscription with card token:', error);
    throw new Error(
      error instanceof Error
        ? error.message
        : 'Failed to create family subscription with card token'
    );
  }
}

/**
 * Crea una suscripción enterprise con card token
 */
export async function createSubscriptionWithCardToken(params: {
  preapprovalPlanId: string;
  cardTokenId: string;
  payerEmail: string;
  externalReference: string;
  reason?: string;
}): Promise<SubscriptionPlanResponse> {
  if (!mpAccessToken) {
    const msg = '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured.';
    console.error(msg);
    throw new Error(msg);
  }

  if (!params.cardTokenId) {
    const msg =
      '[MercadoPago] ❌ VALIDATION ERROR: cardTokenId is required for subscriptions with card token.';
    console.error(msg);
    throw new Error(msg);
  }

  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - creating fake subscription with card token');
    return {
      id: `sim-${Date.now()}`,
      preapprovalPlanId: params.preapprovalPlanId,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-${Date.now()}`,
      status: 'authorized',
      reason: params.reason || 'ByeBut Subscription',
      externalReference: params.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  try {
    const body = {
      reason: params.reason || 'ByeBut Subscription',
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      card_token_id: params.cardTokenId, // OBLIGATORIO para pago autorizado
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months' as const,
        transaction_amount: 100, // Se ajustará según el plan
        currency_id: 'USD',
      },
      // Redirect to dashboard with payment status query param
      // Success/failure/pending status is determined by webhook handler
      back_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard?payment_status=success`,
      status: 'authorized', // OBLIGATORIO para pago autorizado
    };

    const result = await preapprovalPlan.create({ body });

    console.log(
      `[MercadoPago] ✅ Subscription with card token created: ${result.id} for ${params.payerEmail}`
    );

    // Log de card token usage
    await logCardTokenUsage(
      params.externalReference,
      params.cardTokenId,
      'enterprise_subscription'
    );

    return {
      id: result.id || `mp-${Date.now()}`,
      preapprovalPlanId: params.preapprovalPlanId,
      initPoint: result.init_point || '',
      status: result.status || 'authorized',
      reason: result.reason || params.reason || 'Subscription created',
      externalReference: (result as any).external_reference || params.externalReference,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating subscription with card token:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create subscription with card token'
    );
  }
}

/**
 * Valida un card token antes de usarlo
 */
export async function validateCardToken(
  cardTokenId: string
): Promise<{ valid: boolean; error?: string }> {
  if (FORCE_SIMULATION) {
    return { valid: true };
  }

  try {
    // Mercado Pago no tiene un endpoint directo de validación de tokens
    // La validación se hace al intentar usar el token en una operación
    // Podemos hacer una validación básica de formato
    if (!cardTokenId || cardTokenId.length !== 32) {
      return { valid: false, error: 'Invalid card token format' };
    }

    if (!/^[a-f0-9]{32}$/.test(cardTokenId)) {
      return { valid: false, error: 'Card token must be 32 hexadecimal characters' };
    }

    return { valid: true };
  } catch (error) {
    console.error('[MercadoPago] Error validating card token:', error);
    return { valid: false, error: 'Failed to validate card token' };
  }
}

/**
 * Log de uso de card token para auditoría
 */
async function logCardTokenUsage(
  externalReference: string,
  cardTokenId: string,
  usageType: 'family_subscription' | 'enterprise_subscription' | 'payment'
) {
  try {
    await supabaseAdmin.from('card_token_log').insert({
      external_reference: externalReference,
      card_token_id: cardTokenId,
      usage_type: usageType,
      used_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[MercadoPago] Error logging card token usage:', error);
  }
}

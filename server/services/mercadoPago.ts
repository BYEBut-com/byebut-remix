/**
 * ByeBut Backend - Mercado Pago Service
 *
 * Integración con Mercado Pago API para:
 * - Suscripciones recurrentes (preapproval_plan)
 * - Pagos únicos (checkout preferences)
 * - Webhooks de notificación
 * - Facturación fiscal B2B/B2G
 * - Reconciliación de pagos y suscripciones
 */

import { MercadoPagoConfig, PreApprovalPlan, Preference, Payment, MerchantOrder } from 'mercadopago';
import crypto from 'crypto';
import type { AppSegmentType } from '../../src/types';
import { supabaseAdmin } from './supabaseClient.js';
import { webhookIdempotency } from './webhookIdempotency.js';
import { FAMILY_PRICING, getCorporateTier, calculateMaxDevices as calcMaxDevicesCfg } from '../config/pricing.js';
import { initializeDunningState, updateDunningAfterRetry } from './dunningService.js';

// ─── Config ─────────────────────────────────────────────────────────────────

const mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN || '';
const mpPublicKey = process.env.MERCADOPAGO_PUBLIC_KEY || '';

// PRODUCTION MODE CONTROL
// MERCADOPAGO_ACCESS_TOKEN required for production
// If not configured in production, fail loudly instead of silently simulating
const isProduction = process.env.NODE_ENV === 'production';
const FORCE_SIMULATION = process.env.FORCE_SIMULATION_MODE === 'true';
const PAYMENT_SIMULATION_MODE = FORCE_SIMULATION;

// Validate Mercado Pago configuration
if (!mpAccessToken && !FORCE_SIMULATION) {
  const errorMsg =
    '[MercadoPago] ❌ CRITICAL: MERCADOPAGO_ACCESS_TOKEN is not configured. ' +
    'Real payments cannot proceed without proper configuration. ' +
    'This is a required environment variable for production deployments.';
  console.error(errorMsg);
  if (isProduction) {
    throw new Error('MercadoPago: Missing MERCADOPAGO_ACCESS_TOKEN in production');
  }
}

// Advertir claramente el modo activo al inicio
if (FORCE_SIMULATION) {
  console.warn('[MercadoPago] ⚠️  SIMULATION MODE ACTIVE — payments will be simulated (testing only).');
} else if (mpAccessToken) {
  console.info('[MercadoPago] ✅ PRODUCTION MODE — real payments are enabled.');
}

const client = new MercadoPagoConfig({
  accessToken: mpAccessToken || 'SIMULATION_TOKEN_PLACEHOLDER',
  options: {
    timeout: 15000,
    // Idempotency key único por proceso para evitar colisiones entre reinicios
    idempotencyKey: `byebut-${process.pid}-${Date.now()}`,
  },
});


export function isProductionMode(): boolean {
  return !!mpAccessToken && !FORCE_SIMULATION;
}

export function isSimulationMode(): boolean {
  return FORCE_SIMULATION;
}

const preapprovalPlan = new PreApprovalPlan(client);
const preference = new Preference(client);
const paymentClient = new Payment(client);
const merchantOrderClient = new MerchantOrder(client);

// ─── Types ──────────────────────────────────────────────────────────────────

export interface SubscriptionPlanRequest {
  reason: string;
  externalReference: string;
  payerEmail: string;
  seats: number;
  amountPerSeat: number;
  totalAmount: number;
  currency: string;
  billingCycle: 'monthly' | 'annual';
  backUrl: string;
  clientName: string;
  segment: AppSegmentType;
  taxId: string;
}

export interface SubscriptionPlanResponse {
  id: string;
  preapprovalPlanId: string;
  initPoint: string;
  status: string;
  reason: string;
  externalReference: string;
  createdAt: string;
}

export interface WebhookEvent {
  id: string;
  topic: 'payment' | 'preapproval' | 'preapproval_plan' | 'merchant_order' | 'point_integration';
  resource: string;
  action: string;
  receivedAt: string;
}

export interface WebhookProcessingResult {
  handled: boolean;
  action: string;
  payment?: PaymentRecord;
  subscription?: SubscriptionRecord;
  idempotent?: boolean;
  error?: string;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  status: 'trial' | 'active' | 'cancelled' | 'expired' | 'pending';
  planType: 'free' | 'family' | 'enterprise';
  externalReference: string;
  mpPaymentId?: string;
  mpPreapprovalId?: string;
  amount?: number;
  currency?: string;
  activatedAt?: string;
  currentPeriodEndsAt?: string;
  maxDevices?: number;
}

export interface PaymentRecord {
  id: string;
  status: 'approved' | 'pending' | 'rejected' | 'cancelled' | 'refunded';
  externalReference: string;
  transactionAmount: number;
  currency: string;
  payerEmail: string;
  paymentMethod: string;
  processedAt: string;
}

// ─── Tier Pricing ───────────────────────────────────────────────────────────

export function getTierPricing(seats: number) {
  const tier = getCorporateTier(seats);
  // Compatibilidad con el formato anterior esperado por algunas rutas
  return {
    usdMonthlyPerSeat: tier.label === 'Custom' ? 0 : tier.monthlyPerSeatUSD,
    tierName: `${tier.label} Tier (${tier.minSeats}-${tier.maxSeats === Infinity ? '\u221e' : tier.maxSeats} seats)`,
    discountPct: tier.discountPct,
  };
}

// ─── Subscription Preapproval Plan ──────────────────────────────────────────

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
      back_url: 'https://byebut.com/success', // Usar una URL válida para producción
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
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create subscription plan'
    );
  }
}

// ─── Family Premium Subscription ───────────────────────────────────────────────────────────────

/**
 * Crea una suscripción recurrente para el Plan Premium Familiar.
 * Precio y trial se leen de server/config/pricing.ts (fuente única de verdad).
 */
export async function createFamilySubscription(params: {
  payerEmail: string;
  billingCycle: 'monthly' | 'annual';
  currency: string;
  externalReference: string;
}): Promise<SubscriptionPlanResponse> {
  if (!mpAccessToken) {
    const msg = '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured.';
    console.error(msg);
    throw new Error(msg);
  }

  const premium = FAMILY_PRICING.premium;
  const totalAmount = params.billingCycle === 'annual' ? premium.annualUSD : premium.monthlyUSD;
  const frequency  = params.billingCycle === 'annual' ? 12 : 1;

  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - creating fake family subscription');
    return {
      id: `sim-fam-${Date.now()}`,
      preapprovalPlanId: `MP-FAM-SIM-${Math.floor(100000 + Math.random() * 900000)}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-FAM-${Date.now()}`,
      status: 'pending',
      reason: premium.mpPlanReason,
      externalReference: params.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  try {
    const body = {
      reason: premium.mpPlanReason,
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      auto_recurring: {
        frequency,
        frequency_type: 'months' as const,
        transaction_amount: totalAmount,
        currency_id: params.currency || 'USD',
        billing_day: 1,
        free_trial: {
          frequency: premium.trialDays,
          frequency_type: 'days' as const,
        },
      },
      back_url: `${process.env.FRONTEND_URL || 'https://byebut.com'}/family/success`,
      status: 'active',
    };

    const result = await preapprovalPlan.create({ body });

    console.log(`[MercadoPago] ✅ Family subscription created: ${result.id} for ${params.payerEmail}`);

    return {
      id: result.id || `mp-fam-${Date.now()}`,
      preapprovalPlanId: result.id || `MP-FAM-${Date.now()}`,
      initPoint: result.init_point || '',
      status: result.status || 'pending',
      reason: premium.mpPlanReason,
      externalReference: (result as any).external_reference || params.externalReference,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating family subscription:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to create family subscription');
  }
}

// ─── Checkout Preference (one-time payment) ────────────────────────────────

/**
 * Create a one-time checkout preference for Mercado Pago
 */
export async function createCheckoutPreference(params: {
  items: Array<{ title: string; quantity: number; unitPrice: number; currencyId: string }>;
  payerEmail: string;
  externalReference: string;
  backUrls: { success: string; failure: string; pending: string };
  autoReturn: 'approved' | 'all';
}): Promise<{ id: string; initPoint: string; sandboxInitPoint: string }> {
  // Validate configuration first
  if (!mpAccessToken) {
    const errorMsg =
      '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured. ' +
      'Checkout preferences cannot be created without payment provider configuration. ' +
      'Contact your system administrator.';
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  if (FORCE_SIMULATION) {
    return {
      id: `sim-pref-${Date.now()}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-${Date.now()}`,
      sandboxInitPoint: '',
    };
  }

  try {
    const body = {
      items: params.items.map((item) => ({
        id: item.title,
        title: item.title,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        currency_id: item.currencyId,
      })),
      payer: { email: params.payerEmail },
      external_reference: params.externalReference,
      back_urls: params.backUrls,
      auto_return: params.autoReturn,
    };

    const result = await preference.create({ body });

    return {
      id: result.id || '',
      initPoint: result.init_point || '',
      sandboxInitPoint: result.sandbox_init_point || '',
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating preference:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create checkout preference'
    );
  }
}

// ─── Webhook Handler ────────────────────────────────────────────────────────

/**
 * Process incoming Mercado Pago webhook notification with Redis-backed idempotency.
 * Automatically provisions / updates the `subscriptions` table in Supabase
 * when payment is approved or preapproval status changes.
 */
export async function processWebhook(event: WebhookEvent): Promise<WebhookProcessingResult> {
  console.log(`[MercadoPago] Processing webhook: ${event.topic}/${event.action} - ${event.resource}`);

  // Use Redis-backed idempotency service
  return await webhookIdempotency.processWithIdempotency(
    event.id,
    event.topic,
    event.resource,
    async () => {
      // Actual webhook processing logic
      switch (event.topic) {
        case 'payment': {
          return await handlePaymentEvent(event);
        }
        case 'preapproval': {
          return await handlePreapprovalEvent(event);
        }
        case 'preapproval_plan': {
          return await handlePreapprovalPlanEvent(event);
        }
        case 'merchant_order': {
          return { handled: true, action: 'merchant_order_updated' };
        }
        default:
          return { handled: false, action: 'unhandled_topic' };
      }
    }
  );
}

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

    console.log(`[MercadoPago] Payment ${record.id} status: ${record.status}, ref: ${record.externalReference}`);

    // Log payment event to activity log
    await logPaymentEvent(record, event);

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
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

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
        updated_at: new Date().toISOString() 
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
      subscription: data
    };
  } catch (error) {
    console.error('[MercadoPago] Error handling preapproval:', error);
    return { 
      handled: false, 
      action: 'preapproval_error',
      error: error instanceof Error ? error.message : 'Unknown error'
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
    .single();

  if (existingSub && existingSub.status === 'active') {
    console.log(`[MercadoPago] Subscription already active for ref: ${record.externalReference}`);
    return;
  }

  // Determine plan type from amount or external reference
  const planType = determinePlanType(record.transactionAmount, record.externalReference);
  const maxDevices = calculateMaxDevices(planType);

  // Calculate subscription period
  const currentPeriodEndsAt = new Date();
  currentPeriodEndsAt.setMonth(currentPeriodEndsAt.getMonth() + 1); // 1 month subscription

  // Upsert subscription
  const { error: upsertErr } = await supabaseAdmin
    .from('subscriptions')
    .upsert(
      {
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
      },
      { onConflict: 'external_reference' }
    );

  if (upsertErr) {
    console.error('[MercadoPago] Error provisioning subscription:', upsertErr.message);
  } else {
    console.log(`[MercadoPago] ✅ Subscription activated for ref: ${record.externalReference}, plan: ${planType}`);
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
      console.warn('[MercadoPago] Subscription not found for rejected payment:', record.externalReference);
      return;
    }

    // Update subscription status to past_due instead of cancelled
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({ 
        status: 'past_due',
        updated_at: new Date().toISOString()
      })
      .eq('external_reference', record.externalReference);

    if (updateError) {
      console.warn('[MercadoPago] Error updating subscription to past_due:', updateError.message);
      return;
    }

    console.log(`[MercadoPago] Payment rejected for ref: ${record.externalReference}, status set to past_due`);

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
  }
}

/**
 * Handle refunded payment
 */
async function handleRefundedPayment(record: PaymentRecord): Promise<void> {
  if (!record.externalReference) return;

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({ 
      status: 'cancelled',
      updated_at: new Date().toISOString()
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

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({ 
      status: 'cancelled',
      updated_at: new Date().toISOString()
    })
    .eq('external_reference', record.externalReference);

  if (error) {
    console.warn('[MercadoPago] Error updating cancelled payment status:', error.message);
  } else {
    console.log(`[MercadoPago] Payment cancelled for ref: ${record.externalReference}`);
  }
}

/**
 * Handle pending payment
 */
async function handlePendingPayment(record: PaymentRecord): Promise<void> {
  if (!record.externalReference) return;

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .upsert(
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

/**
 * Log payment event to activity log for audit trail
 */
async function logPaymentEvent(record: PaymentRecord, event: WebhookEvent): Promise<void> {
  try {
    await supabaseAdmin
      .from('payment_events')
      .insert({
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
 * Determine plan type based on amount and reference
 */
function determinePlanType(amount: number, reference: string): 'free' | 'family' | 'enterprise' {
  // Extract plan type from reference if available
  if (reference.toLowerCase().includes('family')) return 'family';
  if (reference.toLowerCase().includes('enterprise')) return 'enterprise';
  
  // Fallback to amount-based logic
  if (amount > 100) return 'enterprise';
  if (amount > 20) return 'family';
  return 'free';
}

/**
 * Calculate max devices based on plan type
 */
function calculateMaxDevices(planType: 'free' | 'family' | 'enterprise' | 'school'): number {
  return calcMaxDevicesCfg(planType);
}


// ─── Helpers ────────────────────────────────────────────────────────────────

function mapPaymentStatus(status: string): PaymentRecord['status'] {
  switch (status) {
    case 'approved':
      return 'approved';
    case 'pending':
    case 'in_process':
      return 'pending';
    case 'rejected':
      return 'rejected';
    case 'cancelled':
      return 'cancelled';
    case 'refunded':
      return 'refunded';
    default:
      return 'pending';
  }
}

export function verifyWebhookSignature(params: {
  xSignatureHeader?: string;
  xRequestIdHeader?: string;
  dataId?: string;
  secret?: string;
}): { isValid: boolean; reason?: string } {
  const secret = params.secret || process.env.MERCADOPAGO_WEBHOOK_SECRET || '';
  if (!secret) {
    console.warn('[MercadoPago] MERCADOPAGO_WEBHOOK_SECRET is not configured. Webhook signature validation bypassed for dev.');
    return { isValid: true, reason: 'DEV_NO_SECRET_CONFIGURED' };
  }

  const signatureHeader = params.xSignatureHeader;
  if (!signatureHeader) {
    return { isValid: false, reason: 'MISSING_X_SIGNATURE_HEADER' };
  }

  let ts = '';
  let v1 = '';

  const parts = signatureHeader.split(',');
  for (const part of parts) {
    const [key, val] = part.split('=').map(s => s.trim());
    if (key === 'ts') ts = val;
    if (key === 'v1') v1 = val;
  }

  if (!ts || !v1) {
    return { isValid: false, reason: 'INVALID_SIGNATURE_HEADER_FORMAT' };
  }

  const requestId = params.xRequestIdHeader || '';
  const dataId = params.dataId || '';

  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const computedHash = crypto
    .createHmac('sha256', secret)
    .update(manifest)
    .digest('hex');

  const isValid = computedHash.toLowerCase() === v1.toLowerCase();
  return {
    isValid,
    reason: isValid ? 'VALID' : 'SIGNATURE_MISMATCH',
  };
}

export function getPublicKey(): string {
  return mpPublicKey;
}

export function isConfigured(): boolean {
  return !!mpAccessToken && !PAYMENT_SIMULATION_MODE;
}

export default {
  createSubscriptionPlan,
  createFamilySubscription,
  createCheckoutPreference,
  processWebhook,
  verifyWebhookSignature,
  getTierPricing,
  getPublicKey,
  isConfigured,
};

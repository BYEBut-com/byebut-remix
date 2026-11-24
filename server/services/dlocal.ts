/**
 * ByeBut Backend - dLocal Payment Service
 *
 * Integración con dLocal API para pagos en Uruguay y LatAm:
 * - Checkout Redirect (pagos únicos)
 * - Suscripciones recurrentes
 * - Webhooks de notificación
 * - HMAC-SHA256 signature validation
 *
 * Soporta Uruguay: Visa, Mastercard, OCA, Lider, American Express, Abitab, Redpagos
 *
 * Performance optimization applied: Optimize maintainability
 */

import crypto from 'crypto';
import { supabaseAdmin } from './supabaseClient.js';
import { webhookIdempotency } from './webhookIdempotency.js';
import { stateEngine, PaymentState } from './paymentStateEngine.js';
import { logger } from './logger.js';

// Constants
const DLOCAL_HOST_ENV = 'DLOCAL_HOST';
const DLOCAL_X_LOGIN_ENV = 'DLOCAL_X_LOGIN';
const DLOCAL_TRANS_KEY_ENV = 'DLOCAL_TRANS_KEY';
const DLOCAL_SECRET_KEY_ENV = 'DLOCAL_SECRET_KEY';

// Default to sandbox for safety
const DLOCAL_HOST = process.env[DLOCAL_HOST_ENV] || 'https://sandbox.dlocal.com';
const DLOCAL_X_LOGIN = process.env[DLOCAL_X_LOGIN_ENV] || '';
const DLOCAL_TRANS_KEY = process.env[DLOCAL_TRANS_KEY_ENV] || '';
const DLOCAL_SECRET_KEY = process.env[DLOCAL_SECRET_KEY_ENV] || '';

const API_VERSION = '2.1';
const USER_AGENT = 'ByeBut/1.0';

// Payment statuses from dLocal
const DLOCAL_STATUS_MAP: Record<string, PaymentState> = {
  PAID: 'APPROVED',
  APPROVED: 'APPROVED',
  PENDING: 'PENDING',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
  REFUNDED: 'REFUNDED',
  CERTIFIED: 'APPROVED',
  EXPIRED: 'EXPIRED',
};

// ─── Configuration & Helpers ─────────────────────────────────────────────

/**
 * Check if dLocal is configured
 */
export function isDLocalConfigured(): boolean {
  return !!(DLOCAL_X_LOGIN && DLOCAL_TRANS_KEY && DLOCAL_SECRET_KEY);
}

/**
 * Check if running in production mode
 */
export function isProductionMode(): boolean {
  return DLOCAL_HOST.includes('api.dlocal.com');
}

/**
 * Get dLocal configuration
 */
export function getDLocalConfig() {
  return {
    configured: isDLocalConfigured(),
    productionMode: isProductionMode(),
    host: DLOCAL_HOST,
    country: 'UY',
    currency: 'USD',
    supportedPaymentMethods: [
      'CARD', // Visa, Mastercard, OCA, Lider, Amex
      'TICKET', // Abitab, Redpagos
    ],
  };
}

// ─── HMAC-SHA256 Signature Generation ───────────────────────────────────────

/**
 * Generate HMAC-SHA256 signature for dLocal API requests
 * Signature = HMAC-SHA256(secretKey, xLogin + xDate + requestBody)
 */
export function generateSignature(
  xLogin: string,
  xDate: string,
  requestBody: string,
  secretKey: string
): string {
  const message = xLogin + xDate + requestBody;
  const hmac = crypto.createHmac('sha256', secretKey);
  hmac.update(message, 'utf-8');
  const signature = hmac.digest('hex');
  return `V2-HMAC-SHA256, Signature: ${signature}`;
}

/**
 * Generate current timestamp in ISO8601 format with UTC timezone
 */
export function generateTimestamp(): string {
  return new Date().toISOString();
}

// ─── API Request Helpers ───────────────────────────────────────────────────

/**
 * Make authenticated request to dLocal API
 */
async function dLocalRequest<T>(
  endpoint: string,
  body: any,
  method: 'POST' | 'GET' = 'POST'
): Promise<T> {
  if (!isDLocalConfigured()) {
    throw new Error(
      'dLocal is not configured. Set DLOCAL_X_LOGIN, DLOCAL_TRANS_KEY, and DLOCAL_SECRET_KEY'
    );
  }

  const xDate = generateTimestamp();
  const requestBody = JSON.stringify(body);
  const signature = generateSignature(DLOCAL_X_LOGIN, xDate, requestBody, DLOCAL_SECRET_KEY);

  const headers: Record<string, string> = {
    'X-Date': xDate,
    'X-Login': DLOCAL_X_LOGIN,
    'X-Trans-Key': DLOCAL_TRANS_KEY,
    'Content-Type': 'application/json',
    'X-Version': API_VERSION,
    'User-Agent': USER_AGENT,
    Authorization: signature,
  };

  const url = `${DLOCAL_HOST}${endpoint}`;

  logger.debug('[dLocal] API Request', { method, url, endpoint });

  const response = await fetch(url, {
    method,
    headers,
    body: method === 'POST' ? requestBody : undefined,
  });

  if (!response.ok) {
    const errorText = await response.text();
    logger.error('[dLocal] API Request Failed', {
      status: response.status,
      statusText: response.statusText,
      error: errorText,
    });
    throw new Error(`dLocal API error: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  logger.debug('[dLocal] API Response', { endpoint, data });
  return data as T;
}

// ─── Payment Creation (Checkout Redirect) ───────────────────────────────────

/**
 * Create a payment using dLocal Checkout Redirect
 * Customer is redirected to dLocal's hosted checkout page
 */
export async function createPayment(params: {
  amount: number;
  currency: string;
  country: string;
  payer: {
    name: string;
    email: string;
    document?: string;
    address?: {
      state?: string;
      city?: string;
      zip_code?: string;
      street?: string;
      number?: string;
    };
  };
  orderId: string;
  notificationUrl: string;
  callbackUrl?: string;
  paymentMethodId?: string; // 'CARD' for cards, omit for 2-step checkout
  description?: string;
}): Promise<{
  id: string;
  amount: number;
  currency: string;
  status: string;
  redirectUrl: string;
  paymentMethodType?: string;
  countryCode: string;
  createdDate: string;
}> {
  const {
    amount,
    currency,
    country,
    payer,
    orderId,
    notificationUrl,
    callbackUrl,
    paymentMethodId,
    description,
  } = params;

  const requestBody: any = {
    amount,
    currency,
    country,
    order_id: orderId,
    notification_url: notificationUrl,
    payer: {
      name: payer.name,
      email: payer.email,
      ...(payer.document && { document: payer.document }),
      ...(payer.address && { address: payer.address }),
    },
    payment_method_flow: 'REDIRECT',
    ...(callbackUrl && { callback_url: callbackUrl }),
    ...(description && { description }),
  };

  // Optional: preselect payment method (1-step checkout)
  if (paymentMethodId) {
    requestBody.payment_method_id = paymentMethodId;
  }

  const response = await dLocalRequest<{
    id: string;
    amount: number;
    currency: string;
    payment_method_type?: string;
    payment_method_flow: string;
    country: string;
    created_date: string;
    status: string;
    status_detail: string;
    status_code: string;
    order_id: string;
    notification_url: string;
    redirect_url: string;
  }>('/payments', requestBody);

  return {
    id: response.id,
    amount: response.amount,
    currency: response.currency,
    status: response.status,
    redirectUrl: response.redirect_url,
    paymentMethodType: response.payment_method_type,
    countryCode: response.country,
    createdDate: response.created_date,
  };
}

/**
 * Get payment details by ID
 */
export async function getPayment(paymentId: string): Promise<any> {
  return dLocalRequest(`/payments/${paymentId}`, {});
}

// ─── Webhook Processing ─────────────────────────────────────────────────────

/**
 * Validate dLocal webhook signature
 * Signature is sent in Authorization header: V2-HMAC-SHA256, Signature: {signature}
 */
export function validateWebhookSignature(
  signatureHeader: string,
  paymentId: string,
  status: string,
  date: string
): boolean {
  try {
    // Extract signature from header
    const match = signatureHeader.match(/Signature:\s*(.+)/);
    if (!match) {
      logger.warn('[dLocal] Invalid signature header format');
      return false;
    }

    const receivedSignature = match[1]!.trim();

    // Reconstruct the message that was signed
    // dLocal signs: paymentId + status + date
    const message = paymentId + status + date;
    const hmac = crypto.createHmac('sha256', DLOCAL_SECRET_KEY);
    hmac.update(message, 'utf-8');
    const calculatedSignature = hmac.digest('hex');

    // timingSafeEqual: comparación en tiempo constante (anti timing-attack).
    const a = Buffer.from(receivedSignature, 'utf8');
    const b = Buffer.from(calculatedSignature, 'utf8');
    const isValid = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!isValid) {
      logger.warn('[dLocal] Signature validation failed', {
        received: receivedSignature,
        calculated: calculatedSignature,
      });
    }

    return isValid;
  } catch (error) {
    logger.error('[dLocal] Signature validation error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return false;
  }
}

/**
 * Process dLocal webhook notification
 * Updates billing_ledger and activates subscriptions if eligible
 */
export async function processWebhook(webhookData: any): Promise<{
  handled: boolean;
  error?: string;
}> {
  try {
    const { id, status, amount, currency, country, order_id, payer } = webhookData;

    logger.info('[dLocal] Processing webhook', {
      paymentId: id,
      status,
      orderId: order_id,
    });

    // Check idempotency - prevent duplicate processing
    const isDuplicate = await webhookIdempotency.checkProcessed(id, status, 'dlocal');
    if (isDuplicate) {
      logger.info('[dLocal] Webhook already processed, skipping', { paymentId: id });
      return { handled: true };
    }

    // Map dLocal status to PaymentState
    const paymentState = DLOCAL_STATUS_MAP[status] || 'PENDING';

    // Get current state from billing_ledger
    const currentState = await stateEngine.getCurrentState(id);

    // Execute state transition
    const transitionResult = await stateEngine.executeTransition(
      id,
      currentState,
      paymentState,
      'dlocal-webhook',
      {
        provider: 'dlocal',
        amount,
        currency,
        country,
        orderId: order_id,
        payerEmail: payer?.email,
        webhookReceivedAt: new Date().toISOString(),
      }
    );

    if (!transitionResult.success) {
      logger.warn('[dLocal] State transition failed', {
        paymentId: id,
        from: currentState,
        to: paymentState,
        reason: transitionResult.reason,
      });
      return { handled: false, error: transitionResult.reason };
    }

    // Update billing_ledger entry
    const { error: ledgerError } = await supabaseAdmin
      .from('billing_ledger')
      .upsert({
        provider: 'dlocal',
        provider_reference_id: id,
        external_reference: order_id,
        user_id: null, // Will be set later if needed
        status: paymentState,
        amount: amount || 0,
        currency: currency || 'USD',
        metadata: {
          payer_email: payer?.email,
          country,
          webhook_triggered: true,
          first_webhook_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('provider_reference_id', id);

    if (ledgerError) {
      logger.error('[dLocal] Error updating billing_ledger', {
        paymentId: id,
        error: ledgerError,
      });
      return { handled: false, error: 'billing_ledger_update_failed' };
    }

    // Activate subscription if eligible (for subscription payments)
    if (paymentState === 'APPROVED' && order_id) {
      await activateSubscriptionIfEligible({
        externalReference: order_id,
        paymentId: id,
      });
    }

    logger.info('[dLocal] Webhook processed successfully', {
      paymentId: id,
      status: paymentState,
    });

    return { handled: true };
  } catch (error) {
    logger.error('[dLocal] Webhook processing error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return {
      handled: false,
      error: error instanceof Error ? error.message : 'webhook_processing_error',
    };
  }
}

/**
 * Activate subscription if payment was approved
 */
async function activateSubscriptionIfEligible({
  externalReference,
  paymentId,
}: {
  externalReference: string;
  paymentId: string;
}): Promise<void> {
  try {
    const { data: subscription, error: findError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, status, user_id')
      .eq('external_reference', externalReference)
      .single();

    if (findError && findError.code !== 'PGRST116') {
      throw findError;
    }

    if (!subscription) {
      logger.debug('[dLocal] Subscription not found for externalReference', {
        externalReference,
        paymentId,
      });
      return;
    }

    if (subscription.status === 'active') {
      logger.info('[dLocal] Subscription already active, skipping', {
        externalReference,
        subscriptionId: subscription.id,
      });
      return;
    }

    if (!subscription.user_id) {
      logger.warn('[dLocal] Subscription missing user_id, cannot activate', {
        externalReference,
        subscriptionId: subscription.id,
      });
      return;
    }

    // Activate subscription
    const { error: activateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'active',
        activated_at: new Date().toISOString(),
        current_period_ends_at: calculatePeriodEndDate(subscription),
      })
      .eq('id', subscription.id);

    if (activateError) throw activateError;

    logger.info('[dLocal] Subscription activated', {
      externalReference,
      subscriptionId: subscription.id,
      paymentId,
    });
  } catch (error) {
    logger.error('[dLocal] Error activating subscription', {
      externalReference,
      paymentId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    // Don't throw - subscription activation failure should not block webhook processing
  }
}

/**
 * Calculate period end date for subscription
 */
function calculatePeriodEndDate(subscription: any): string {
  const now = new Date();
  const endDate = new Date(now);
  const isAnnual = subscription.billing_cycle === 'annual' || subscription.plan_type === 'annual';
  endDate.setDate(endDate.getDate() + (isAnnual ? 365 : 30));
  return endDate.toISOString();
}

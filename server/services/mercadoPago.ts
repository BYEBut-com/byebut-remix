/**
 * ByeBut Backend - Mercado Pago Service
 *
 * Integración con Mercado Pago API para:
 * - Suscripciones recurrentes (preapproval_plan)
 * - Pagos únicos (checkout preferences)
 * - Webhooks de notificación
 * - Facturación fiscal B2B/B2G
 * - Reconciliación de pagos y suscripciones
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import {
  MercadoPagoConfig,
  PreApproval,
  PreApprovalPlan,
  Preference,
  Payment,
  MerchantOrder,
  Order,
} from 'mercadopago';
import crypto from 'crypto';
import { supabaseAdmin } from './supabaseClient.js';
import { webhookIdempotency } from './webhookIdempotency.js';
import {
  FAMILY_PRICING,
  getCorporateTier,
  getFamilyPlanPrice,
  calculateMaxDevices as calcMaxDevicesCfg,
  DATA_PRICING,
  MEDIAFORGE_PRICING,
} from '../config/pricing.js';
import { initializeDunningState, updateDunningAfterRetry } from './dunningService.js';
import { recordBillingLedgerEntry } from './revenueService.js';
import { recordRevenueConversionEvent } from './revenueConversionService.js';
import {
  CCA_EXTERNAL_REF_PREFIX,
  fulfillPurchase as fulfillCcaPurchase,
  revokeLicenseForPayment as revokeCcaLicense,
  handleCcaPaymentStatus,
} from './codeCloneArmyLicenseService.js';
import {
  parseFcsubRef,
  parseFccredRef,
  getCreditPack,
  getOrProvisionCreditsKey,
  provisionFactCheckKey,
  reportBillingEvent,
  revokeFactCheckKeysForPlan,
} from './factcheckKeyService.js';
import { deliverCarbonOrder } from './carbonOrderDelivery.js';
import { nftMarketplaceService } from './nftMarketplaceService.js';
import { activateDataAnalyticsSubscription } from './dataAnalyticsService.js';
import {
  syncOrgMediaforgeCreditLimits,
  setOrgMediaforgePlan,
  clearOrgMediaforgePlan,
} from './mediaforgeEntitlements.js';

// Constants
const MERCADOPAGO_ACCESS_TOKEN_ENV = 'MERCADOPAGO_ACCESS_TOKEN';
const MERCADOPAGO_PUBLIC_KEY_ENV = 'MERCADOPAGO_PUBLIC_KEY';
const TOKEN_REFRESH_THRESHOLD_HOURS = 5;
const TIMESTAMP_MAX_AGE_MS = 5 * 60 * 1000;
const PRODUCTION_ENV = 'production';
const FORCE_SIMULATION_ENV = 'FORCE_SIMULATION_MODE';
const USE_DYNAMIC_TOKEN_ENV = 'USE_DYNAMIC_MERCADOPAGO_TOKEN';
const PRODUCTION_SIMULATION_ERROR =
  'MercadoPago: FORCE_SIMULATION_MODE must be disabled in production';

let mpAccessToken = process.env[MERCADOPAGO_ACCESS_TOKEN_ENV] || '';
let tokenExpirationTime: Date | null = null;
const mpPublicKey = process.env[MERCADOPAGO_PUBLIC_KEY_ENV] || '';

const isProduction = process.env.NODE_ENV === PRODUCTION_ENV;
const FORCE_SIMULATION = process.env[FORCE_SIMULATION_ENV] === 'true';
const PAYMENT_SIMULATION_MODE = FORCE_SIMULATION;

if (isProduction && FORCE_SIMULATION) {
  throw new Error(PRODUCTION_SIMULATION_ERROR);
}

const USE_DYNAMIC_TOKEN = process.env[USE_DYNAMIC_TOKEN_ENV] === 'true';

// ─── OAuth / Client Credentials Functions ────────────────────────────────────

/**
 * Get client credentials token from Mercado Pago
 * This token is used to access ByeBut's own resources (SaaS model)
 * Token expires in 6 hours
 */
export async function getClientCredentialsToken(): Promise<{
  accessToken: string;
  expiresIn: number;
  scope: string;
}> {
  const appId = process.env.MERCADOPAGO_APP_ID;
  const appSecret = process.env.MERCADOPAGO_APP_SECRET;

  if (!appId || !appSecret) {
    throw new Error(
      'MERCADOPAGO_APP_ID and MERCADOPAGO_APP_SECRET are required for client credentials flow'
    );
  }

  try {
    const response = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        client_id: appId,
        client_secret: appSecret,
        grant_type: 'client_credentials',
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to get client credentials token: ${error}`);
    }

    const data: any = await response.json();

    console.log('[OAuth] Client credentials token obtained successfully');

    return {
      accessToken: data.access_token,
      expiresIn: data.expires_in, // Typically 6 hours (21600 seconds)
      scope: data.scope,
    };
  } catch (error) {
    console.error('[OAuth] Error getting client credentials token:', error);
    throw error;
  }
}

/**
 * Ensure we have a valid access token
 * Checks if token is about to expire and refreshes if necessary
 */
export async function ensureValidAccessToken(): Promise<string> {
  // If simulation mode, return dummy token
  if (FORCE_SIMULATION) {
    return 'SIMULATION_TOKEN';
  }

  // If using environment variable (legacy mode), check if it exists
  if (!USE_DYNAMIC_TOKEN && mpAccessToken) {
    return mpAccessToken;
  }

  // Check if we need to refresh the token
  const now = new Date();
  const needsRefresh = !tokenExpirationTime || now >= tokenExpirationTime;

  if (needsRefresh) {
    console.log('[OAuth] Access token expired or missing, refreshing...');
    await refreshAccessToken();
  }

  return mpAccessToken;
}

/**
 * Refresh the access token automatically
 * This should be called before the token expires (every 5 hours)
 */
export async function refreshAccessToken(): Promise<void> {
  try {
    const tokenData = await getClientCredentialsToken();

    // Update the in-memory token
    mpAccessToken = tokenData.accessToken;

    // Set expiration time (5 hours from now to be safe)
    tokenExpirationTime = new Date(Date.now() + TOKEN_REFRESH_THRESHOLD_HOURS * 60 * 60 * 1000);

    // Store in database for persistence across restarts
    await storeAccessTokenInDatabase(tokenData);

    console.log('[OAuth] Access token refreshed successfully, expires at:', tokenExpirationTime);
  } catch (error) {
    console.error('[OAuth] Error refreshing access token:', error);
    throw error;
  }
}

/**
 * Store access token in database for persistence
 */
async function storeAccessTokenInDatabase(tokenData: {
  accessToken: string;
  expiresIn: number;
  scope: string;
}): Promise<void> {
  try {
    const expiresAt = new Date(Date.now() + tokenData.expiresIn * 1000);

    await supabaseAdmin.from('client_credentials_token').upsert(
      {
        id: 'current', // Single row for the current token
        access_token: tokenData.accessToken,
        expires_in: tokenData.expiresIn,
        scope: tokenData.scope,
        expires_at: expiresAt.toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'id',
      }
    );

    console.log('[OAuth] Access token stored in database');
  } catch (error) {
    console.error('[OAuth] Error storing access token in database:', error);
    // Don't throw here, continue with in-memory token
  }
}

/**
 * Load access token from database on startup
 */
export async function loadAccessTokenFromDatabase(): Promise<void> {
  try {
    const { data: tokenRecord, error } = await supabaseAdmin
      .from('client_credentials_token')
      .select('*')
      .eq('id', 'current')
      .single();

    if (error || !tokenRecord) {
      console.log('[OAuth] No token found in database, will refresh on first use');
      return;
    }

    const expiresAt = new Date(tokenRecord.expires_at);
    const now = new Date();

    // Check if token is still valid (with 1 hour buffer)
    if (expiresAt > new Date(now.getTime() + 60 * 60 * 1000)) {
      mpAccessToken = tokenRecord.access_token;
      tokenExpirationTime = new Date(
        now.getTime() + TOKEN_REFRESH_THRESHOLD_HOURS * 60 * 60 * 1000
      );
      console.log('[OAuth] Access token loaded from database, valid until:', expiresAt);
    } else {
      console.log('[OAuth] Token in database is expired, will refresh on first use');
    }
  } catch (error) {
    console.error('[OAuth] Error loading access token from database:', error);
  }
}

/**
 * Get current access token status
 */
export async function getAccessTokenStatus(): Promise<{
  valid: boolean;
  expiresAt: Date | null;
  usingDynamic: boolean;
}> {
  const now = new Date();
  const valid = tokenExpirationTime ? now < tokenExpirationTime : false;

  return {
    valid,
    expiresAt: tokenExpirationTime,
    usingDynamic: USE_DYNAMIC_TOKEN || mpAccessToken !== process.env.MERCADOPAGO_ACCESS_TOKEN,
  };
}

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
  console.warn(
    '[MercadoPago] ⚠️  SIMULATION MODE ACTIVE — payments will be simulated (testing only).'
  );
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

// ─── Payment Management Functions ──────────────────────────────────────────

/**
 * Obtiene un pago por su ID
 */
export async function getPaymentById(paymentId: string) {
  if (FORCE_SIMULATION) {
    return {
      id: paymentId,
      status: 'approved',
      transaction_amount: 100,
      currency_id: 'ARS',
      date_created: new Date().toISOString(),
      external_reference: 'SIM-REF',
    };
  }

  try {
    const payment = await paymentClient.get({ id: paymentId });
    return payment;
  } catch (error) {
    console.error('[MercadoPago] Error fetching payment:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to fetch payment');
  }
}

/**
 * Busca pagos con filtros avanzados
 */
export async function searchPayments(params: {
  externalReference?: string;
  status?: string;
  payerId?: string;
  paymentMethodId?: string;
  beginDate?: string;
  endDate?: string;
  range?: string;
  sort?: string;
  criteria?: string;
  limit?: number;
  offset?: number;
}) {
  if (FORCE_SIMULATION) {
    return {
      results: [
        {
          id: `sim-${Date.now()}`,
          status: params.status || 'approved',
          transaction_amount: 100,
          currency_id: 'ARS',
          date_created: new Date().toISOString(),
          external_reference: params.externalReference || 'SIM-REF',
          payment_method_id: params.paymentMethodId || 'visa',
        },
      ],
      paging: { total: 1, limit: params.limit || 50, offset: params.offset || 0 },
    };
  }

  try {
    const searchParams: any = {
      limit: params.limit || 50,
      offset: params.offset || 0,
    };

    if (params.externalReference) {
      searchParams.external_reference = params.externalReference;
    }

    if (params.status) {
      searchParams.status = params.status;
    }

    if (params.payerId) {
      searchParams['payer.id'] = params.payerId;
    }

    if (params.paymentMethodId) {
      searchParams.payment_method_id = params.paymentMethodId;
    }

    if (params.beginDate) {
      searchParams.begin_date = params.beginDate;
    }

    if (params.endDate) {
      searchParams.end_date = params.endDate;
    }

    if (params.range) {
      searchParams.range = params.range;
    }

    if (params.sort) {
      searchParams.sort = params.sort;
    }

    if (params.criteria) {
      searchParams.criteria = params.criteria;
    }

    const payments = await paymentClient.search(searchParams);

    return payments;
  } catch (error) {
    console.error('[MercadoPago] Error searching payments:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to search payments');
  }
}

/**
 * Busca pagos con paginación
 */
export async function searchPaymentsPaginated(params: {
  externalReference?: string;
  status?: string;
  payerId?: string;
  paymentMethodId?: string;
  beginDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}) {
  const pageSize = params.pageSize || 50;
  const offset = (params.page || 0) * pageSize;

  const payments = await searchPayments({
    externalReference: params.externalReference,
    status: params.status,
    payerId: params.payerId,
    paymentMethodId: params.paymentMethodId,
    beginDate: params.beginDate,
    endDate: params.endDate,
    limit: pageSize,
    offset,
  });
  const results = payments.results ?? [];

  return {
    results,
    pagination: {
      currentPage: params.page || 0,
      pageSize,
      total: payments.paging?.total || 0,
      totalPages: Math.ceil((payments.paging?.total || 0) / pageSize),
    },
  };
}

/**
 * Obtiene métricas de ingresos para un período
 */
export async function getRevenueMetrics(startDate: Date, endDate: Date) {
  const payments = await searchPayments({
    status: 'approved',
    beginDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    limit: 10000,
  });

  const results = payments.results ?? [];
  const totalRevenue = results.reduce((sum: number, payment: any) => {
    return sum + (payment.transaction_amount || 0);
  }, 0);

  const byMethod = results.reduce(
    (acc: Record<string, number>, payment: any) => {
      const method = payment.payment_method_id || 'unknown';
      acc[method] = (acc[method] || 0) + (payment.transaction_amount || 0);
      return acc;
    },
    {} as Record<string, number>
  );

  const totalPayments = payments.paging?.total || results.length;
  const averageTicket = totalPayments > 0 ? totalRevenue / totalPayments : 0;

  return {
    totalRevenue,
    totalPayments,
    averageTicket,
    byMethod,
    currency: results[0]?.currency_id || 'ARS',
  };
}

/**
 * Obtiene tasa de aprobación por método de pago
 */
export async function getApprovalRateByMethod(startDate: Date, endDate: Date) {
  const [approvedPayments, rejectedPayments] = await Promise.all([
    searchPayments({
      status: 'approved',
      beginDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      limit: 10000,
    }),
    searchPayments({
      status: 'rejected',
      beginDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      limit: 10000,
    }),
  ]);

  const byMethod: Record<string, { approved: number; rejected: number }> = {};
  const approvedResults = approvedPayments.results ?? [];
  const rejectedResults = rejectedPayments.results ?? [];

  approvedResults.forEach((payment: any) => {
    const method = payment.payment_method_id || 'unknown';
    if (!byMethod[method]) {
      byMethod[method] = { approved: 0, rejected: 0 };
    }
    byMethod[method].approved++;
  });

  rejectedResults.forEach((payment: any) => {
    const method = payment.payment_method_id || 'unknown';
    if (!byMethod[method]) {
      byMethod[method] = { approved: 0, rejected: 0 };
    }
    byMethod[method].rejected++;
  });

  const approvalRates = Object.entries(byMethod).map(([method, counts]) => {
    const total = counts.approved + counts.rejected;
    const approvalRate = total > 0 ? counts.approved / total : 0;

    return {
      method,
      approvalRate,
      total,
      approved: counts.approved,
      rejected: counts.rejected,
    };
  });

  return approvalRates;
}

/**
 * Obtiene pagos recientes (últimas 24 horas)
 */
export async function getRecentPayments(limit: number = 50) {
  return await searchPayments({
    beginDate: 'NOW-24HOURS',
    endDate: 'NOW',
    range: 'date_created',
    sort: 'date_created',
    criteria: 'desc',
    limit,
  });
}

/**
 * Obtiene pagos de una suscripción específica
 */
export async function getPaymentsBySubscription(externalReference: string) {
  const payments = await searchPayments({
    externalReference,
    status: 'approved',
    limit: 100,
  });
  const results = payments.results ?? [];

  // Ordenar por fecha de creación
  const sorted = results.sort(
    (a: any, b: any) =>
      new Date(b.date_created ?? 0).getTime() - new Date(a.date_created ?? 0).getTime()
  );

  return sorted;
}

/**
 * Obtiene pagos recurrentes
 */
export async function getRecurringPayments(days: number = 30) {
  return await searchPayments({
    status: 'approved',
    beginDate: `NOW-${days}DAYS`,
    endDate: 'NOW',
    limit: 1000,
  });
}

/**
 * Busca pagos por email de pagador
 */
export async function searchPaymentsByEmail(payerEmail: string) {
  const payments = await searchPayments({
    limit: 100,
  });
  const results = payments.results ?? [];

  // Filtrar por email en resultados
  const filtered = results.filter((payment: any) => payment.payer?.email === payerEmail);

  return filtered;
}

// ─── Refund and Cancellation Functions ───────────────────────────────────────

/**
 * Cancela un pago (solo para pagos pendientes o en proceso)
 */
export async function cancelPayment(paymentId: string) {
  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - cancelling payment:', paymentId);
    return {
      id: paymentId,
      status: 'cancelled',
      date_created: new Date().toISOString(),
    };
  }

  try {
    const payment = await paymentClient.cancel({
      id: paymentId,
    });

    console.log('[MercadoPago] Payment cancelled:', paymentId);
    return payment;
  } catch (error) {
    console.error('[MercadoPago] Error cancelling payment:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to cancel payment');
  }
}

/**
 * Reembolso total de un pago
 */
export async function refundPayment(paymentId: string) {
  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - refunding payment:', paymentId);
    return {
      id: paymentId,
      status: 'refunded',
      refund_amount: 100,
      date_created: new Date().toISOString(),
    };
  }

  try {
    // MP refunds API: POST /v1/payments/{id}/refunds — body vacío = reembolso
    // total. El SDK mercadopago@3.x no expone refunds; va por REST directo
    // con el mismo access token (ensureValidAccessToken maneja OAuth dinámico).
    const accessToken = await ensureValidAccessToken();
    const res = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}/refunds`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': `byebut-refund-${paymentId}`,
        },
        body: JSON.stringify({}),
      }
    );
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const detail =
        typeof data?.message === 'string' ? data.message : JSON.stringify(data).slice(0, 200);
      throw new Error(`MP refund ${res.status}: ${detail}`);
    }
    return data;
  } catch (error) {
    console.error('[MercadoPago] Error refunding payment:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to refund payment');
  }
}

/**
 * Reembolso parcial de un pago
 */
export async function partialRefundPayment(paymentId: string, amount: number, reason?: string) {
  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - partial refund:', paymentId, amount);
    return {
      id: paymentId,
      status: 'partially_refunded',
      refund_amount: amount,
      reason: reason || 'Partial refund',
      date_created: new Date().toISOString(),
    };
  }

  try {
    // Refund functionality not available in current SDK version
    throw new Error('Refund functionality not available in current SDK version');
  } catch (error) {
    console.error('[MercadoPago] Error processing partial refund:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to process partial refund');
  }
}

/**
 * Obtiene detalles de reembolso de un pago
 */
export async function getRefundDetails(paymentId: string) {
  try {
    const payment = await paymentClient.get({
      id: paymentId,
    });

    return {
      paymentId: payment.id,
      refundDetails: payment.refunds || [],
      totalRefunded: payment.transaction_amount_refunded || 0,
      originalAmount: payment.transaction_amount,
      remainingAmount:
        (payment.transaction_amount ?? 0) - (payment.transaction_amount_refunded || 0),
      currency: payment.currency_id,
    };
  } catch (error) {
    console.error('[MercadoPago] Error fetching refund details:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to fetch refund details');
  }
}

/**
 * Verifica si hay saldo disponible para reembolso
 */
export async function checkAvailableBalance(requiredAmount: number): Promise<boolean> {
  if (FORCE_SIMULATION) {
    return true; // Always have balance in simulation
  }

  try {
    const response = await fetch('https://api.mercadopago.com/v1/account/balance', {
      headers: {
        Authorization: `Bearer ${mpAccessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error('Failed to check balance');
    }

    const data: any = await response.json();
    const availableBalance = data.available_balance || 0;

    return availableBalance >= requiredAmount;
  } catch (error) {
    console.error('[MercadoPago] Error checking balance:', error);
    throw error;
  }
}

/**
 * Cancela pagos vencidos automáticamente (más de 30 días)
 */
export async function cancelExpiredPayments() {
  try {
    // Simplified version - use empty search to get recent payments
    // The Mercado Pago API types are complex, so we'll use a minimal approach
    // @ts-ignore - Mercado Pago types are not fully compatible
    const payments = await paymentClient.search({});

    let cancelledCount = 0;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    for (const payment of payments.results ?? []) {
      try {
        // Check if payment is older than 30 days and pending
        const paymentDate = new Date(payment.date_created ?? 0);
        if (payment.id && paymentDate < thirtyDaysAgo && payment.status === 'pending') {
          await cancelPayment(payment.id);
          cancelledCount++;
        }
      } catch (error) {
        console.error(`[MercadoPago] Error cancelling expired payment ${payment.id}:`, error);
      }
    }

    console.log(`[MercadoPago] Cancelled ${cancelledCount} expired payments`);
    return { cancelledCount };
  } catch (error) {
    console.error('[MercadoPago] Error cancelling expired payments:', error);
    throw error;
  }
}

export function isProductionMode(): boolean {
  return !!mpAccessToken && !FORCE_SIMULATION;
}

export function isSandboxMode(): boolean {
  return mpAccessToken.startsWith('TEST-') && !FORCE_SIMULATION;
}

export function isSimulationMode(): boolean {
  return FORCE_SIMULATION;
}

const preapprovalPlan = new PreApprovalPlan(client);
const preapproval = new PreApproval(client);
const preference = new Preference(client);
const paymentClient = new Payment(client);
const merchantOrderClient = new MerchantOrder(client);
const orderClient = new Order(client);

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
  segment: 'enterprise' | 'family' | 'individual';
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
  topic:
    | 'payment'
    | 'preapproval'
    | 'preapproval_plan'
    | 'merchant_order'
    | 'point_integration'
    | 'automatic-payments';
  resource: string;
  action: string;
  receivedAt: string;
  // Card Updater specific fields
  data?: {
    customer_id?: string;
    new_card_id?: number;
    old_card_id?: number;
  };
}

export interface WebhookProcessingResult {
  handled: boolean;
  action: string;
  payment?: PaymentRecord;
  subscription?: SubscriptionRecord;
  order?: any; // For Orders API merchant order events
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
  oldCardId?: number; // For Card Updater
  newCardId?: number; // For Card Updater
}

export interface PaymentRecord {
  id: string;
  status: 'approved' | 'pending' | 'rejected' | 'cancelled' | 'refunded';
  externalReference: string;
  transactionAmount: number;
  currency: string;
  payerEmail: string;
  paymentMethod: string;
  subscriptionId?: string;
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
      preapprovalPlanId: `MP-PLAN-SIM-${crypto.randomInt(100000, 1000000)}`,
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
      // Redirect URLs for different payment outcomes
      // Mercado Pago redirects user after payment completion
      back_urls: {
        success: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=success`,
        failure: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=failure`,
        pending: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=pending`,
      },
      notification_url:
        process.env.MERCADOPAGO_WEBHOOK_URL ||
        `${process.env.FRONTEND_URL || 'http://localhost:3100'}/api/mercado-pago/webhook`,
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

// ─── Family Premium Subscription ───────────────────────────────────────────────────────────────

/**
 * Crea una suscripción recurrente para el Plan Premium Familiar.
 * Precio y trial se leen de server/config/pricing.ts (fuente única de verdad).
 */
export async function createFamilySubscription(params: {
  userId: string;
  payerEmail: string;
  billingCycle: 'monthly' | 'annual';
  currency?: string;
  externalReference: string;
  /**
   * Días de free_trial a configurar en MP. Default: premium.trialDays.
   * Pasar 0 para NO incluir free_trial — obligatorio cuando el usuario ya
   * consumió el trial local de ByeBut (signup/checkout), porque el trial
   * local y el free_trial de MP son independientes y sumados regalan DOS
   * períodos gratis.
   */
  trialDays?: number;
  /** Plan familiar a cobrar. Default: 'family-premium' (compatibilidad). */
  planId?: 'family-basic' | 'family-premium';
}): Promise<SubscriptionPlanResponse> {
  if (!mpAccessToken) {
    const msg = '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured.';
    console.error(msg);
    throw new Error(msg);
  }

  const planConfig =
    params.planId === FAMILY_PRICING.basic.id ? FAMILY_PRICING.basic : FAMILY_PRICING.premium;
  const requestedCurrency = (params.currency || 'UYU').toUpperCase();
  const { amount: totalAmount, currency: selectedCurrency } = getFamilyPlanPrice(
    planConfig,
    params.billingCycle,
    requestedCurrency
  );
  const frequency = params.billingCycle === 'annual' ? 12 : 1;
  const planReason =
    selectedCurrency === 'UYU'
      ? planConfig.mpPlanReasonUYU || 'Suscripción ByeBut Familiar (Uruguay)'
      : planConfig.mpPlanReason;
  const trialDays = params.trialDays ?? planConfig.trialDays;

  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - creating fake family subscription');
    return {
      id: `sim-fam-${Date.now()}`,
      preapprovalPlanId: `MP-FAM-SIM-${crypto.randomInt(100000, 1000000)}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-FAM-${Date.now()}`,
      status: 'pending',
      reason: planReason,
      externalReference: params.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  try {
    await linkFamilySubscriptionToUser({
      userId: params.userId,
      payerEmail: params.payerEmail,
      externalReference: params.externalReference,
      billingCycle: params.billingCycle,
      amount: totalAmount,
      currency: selectedCurrency,
      planId: params.planId,
    });

    // NOTA external_reference: este body crea un preapproval_PLAN, no un
    // preapproval. El SDK de MP (PreApprovalPlanRequest) NO documenta
    // external_reference para planes — MP puede ignorarlo. Los campos
    // verificables del preapproval (la suscripción que el usuario crea al
    // aceptar en init_point) son `external_reference` y
    // `preapproval_plan_id`. La cadena local↔MP se verifica por:
    //   subscriptions.mercado_pago_id == preapproval.preapproval_plan_id
    // (ver handlePreapprovalEvent y findAuthorizedPreapprovalByEmail).
    // Se sigue enviando external_reference por compatibilidad, pero NO hay
    // que asumir que MP lo propague al preapproval.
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
        // free_trial solo si trialDays > 0 — omitirlo si el usuario ya
        // consumió el trial local (doble trial).
        ...(trialDays > 0
          ? { free_trial: { frequency: trialDays, frequency_type: 'days' as const } }
          : {}),
      },
      // Redirect URLs for different payment outcomes
      // Mercado Pago redirects user after payment completion
      back_urls: {
        success: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=success`,
        failure: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=failure`,
        pending: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=pending`,
      },
      notification_url:
        process.env.MERCADOPAGO_WEBHOOK_URL ||
        `${process.env.FRONTEND_URL || 'http://localhost:3100'}/api/mercado-pago/webhook`,
      status: 'active',
    };

    const result = await preapprovalPlan.create({ body });
    const { error: planLinkError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        mercado_pago_id: result.id || null,
        updated_at: new Date().toISOString(),
      })
      .eq('external_reference', params.externalReference);

    if (planLinkError) {
      throw new Error(`Could not persist Mercado Pago plan link: ${planLinkError.message}`);
    }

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

export async function linkFamilySubscriptionToUser(params: {
  userId: string;
  payerEmail: string;
  externalReference: string;
  billingCycle: 'monthly' | 'annual';
  amount: number;
  currency: string;
  /** Plan familiar contratado — define plan_type ('family' premium / 'family-monthly' basic). */
  planId?: 'family-basic' | 'family-premium';
}): Promise<void> {
  const { data: existing, error: lookupError } = await supabaseAdmin
    .from('subscriptions')
    .select('id')
    .eq('user_id', params.userId)
    .maybeSingle();

  if (lookupError) {
    throw new Error(`Could not load user subscription before checkout: ${lookupError.message}`);
  }

  const checkoutFields = {
    external_reference: params.externalReference,
    billing_cycle: params.billingCycle,
    payment_provider: 'mercadopago',
    payment_method: 'mercado-pago',
    amount: params.amount,
    currency: params.currency,
    payer_email: params.payerEmail,
    auto_renew: true,
    plan_type: params.planId === FAMILY_PRICING.basic.id ? 'family-monthly' : 'family',
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update(checkoutFields)
      .eq('id', existing.id);

    if (updateError) {
      throw new Error(`Could not link checkout to user subscription: ${updateError.message}`);
    }
    return;
  }

  const { error: insertError } = await supabaseAdmin.from('subscriptions').insert({
    ...checkoutFields,
    user_id: params.userId,
    status: 'pending',
  });

  if (insertError) {
    throw new Error(`Could not create user subscription for checkout: ${insertError.message}`);
  }
}

/**
 * Suscripción FactCheck API (pro/business) — preapproval plan mensual USD.
 * Precios SSOT: docs/FACTCHECK_API.md + landing /factcheck (pro $49, business $299).
 * external_reference formato: `fcsub_<plan>_<uuid>` para reconciliación webhook.
 */
export async function createFactCheckSubscription(params: {
  plan: 'pro' | 'business';
  payerEmail: string;
  externalReference: string;
  backUrl?: string;
}): Promise<SubscriptionPlanResponse> {
  if (!mpAccessToken) {
    const msg = '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured.';
    console.error(msg);
    throw new Error(msg);
  }

  const AMOUNTS = { pro: 49, business: 299 } as const;
  const totalAmount = AMOUNTS[params.plan];
  const planReason = `ByeBut FactCheck API — plan ${params.plan} (USD ${totalAmount}/mes)`;

  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - creating fake factcheck subscription');
    return {
      id: `sim-fc-${Date.now()}`,
      preapprovalPlanId: `MP-FC-SIM-${crypto.randomInt(100000, 1000000)}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-FC-${Date.now()}`,
      status: 'pending',
      reason: planReason,
      externalReference: params.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  const backUrl =
    params.backUrl ||
    `${process.env.FRONTEND_URL || 'https://byebut.com'}/factcheck?payment_status=`;

  try {
    const body = {
      reason: planReason,
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months' as const,
        transaction_amount: totalAmount,
        currency_id: 'USD',
        billing_day: 1,
      },
      back_urls: {
        success: `${backUrl}success`,
        failure: `${backUrl}failure`,
        pending: `${backUrl}pending`,
      },
      notification_url:
        process.env.MERCADOPAGO_WEBHOOK_URL ||
        `${process.env.FRONTEND_URL || 'https://byebut.com'}/api/mercado-pago/webhook`,
      status: 'active',
    };

    const result = await preapprovalPlan.create({ body });

    return {
      id: result.id || `mp-fc-${Date.now()}`,
      preapprovalPlanId: result.id || `MP-FC-${Date.now()}`,
      initPoint: result.init_point || '',
      status: result.status || 'pending',
      reason: planReason,
      externalReference: (result as any).external_reference || params.externalReference,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating factcheck subscription:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create factcheck subscription'
    );
  }
}

/**
 * Suscripción Motor de Tasación API — preapproval plan mensual USD.
 * Precio desde DATA_PRICING.apiAccess (SSOT, server/config/pricing).
 * external_reference formato: `tasub_<orgId>_<rand>` para reconciliación
 * webhook → activa la fila data_analytics_subscriptions (service_type 'api').
 */
export async function createDataApiSubscription(params: {
  payerEmail: string;
  externalReference: string;
  backUrl?: string;
}): Promise<SubscriptionPlanResponse> {
  if (!mpAccessToken) {
    const msg = '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured.';
    console.error(msg);
    throw new Error(msg);
  }

  const pricing = DATA_PRICING.apiAccess;
  const totalAmount = pricing?.monthlyFeeUSD ?? 200;
  const planReason = `ByeBut Motor de Tasación API — acceso API (USD ${totalAmount}/mes)`;

  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - creating fake data api subscription');
    return {
      id: `sim-tasub-${Date.now()}`,
      preapprovalPlanId: `MP-TASUB-SIM-${crypto.randomInt(100000, 1000000)}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-TASUB-${Date.now()}`,
      status: 'pending',
      reason: planReason,
      externalReference: params.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  const baseUrl = process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com';
  const backUrl = params.backUrl || `${baseUrl}/tasacion?payment_status=`;

  try {
    const body = {
      reason: planReason,
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months' as const,
        transaction_amount: totalAmount,
        currency_id: 'USD',
        billing_day: 1,
      },
      back_urls: {
        success: `${backUrl}success`,
        failure: `${backUrl}failure`,
        pending: `${backUrl}pending`,
      },
      notification_url:
        process.env.MERCADOPAGO_WEBHOOK_URL ||
        `${process.env.FRONTEND_URL || 'https://byebut.com'}/api/mercado-pago/webhook`,
      status: 'active',
    };

    const result = await preapprovalPlan.create({ body });

    return {
      id: result.id || `mp-tasub-${Date.now()}`,
      preapprovalPlanId: result.id || `MP-TASUB-${Date.now()}`,
      initPoint: result.init_point || '',
      status: result.status || 'pending',
      reason: planReason,
      externalReference: (result as any).external_reference || params.externalReference,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating data api subscription:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create data api subscription'
    );
  }
}

/**
 * Crea suscripción recurrente de un plan MediaForge standalone
 * (starter/pro/studio — MEDIAFORGE_PRICING). Mismo mecanismo que
 * createDataApiSubscription: preapproval_plan en MP + init_point.
 * El external_reference `mfsub_<orgId>_<plan>_<rand>` es el contrato con
 * el webhook (handlePreapprovalEvent rama mfsub_) y con
 * mediaforgeEntitlements (organizations.settings.mediaforge).
 */
export async function createMediaforgePlanSubscription(params: {
  payerEmail: string;
  plan: 'starter' | 'pro' | 'studio';
  externalReference: string;
  backUrl?: string;
}): Promise<SubscriptionPlanResponse> {
  if (!mpAccessToken) {
    const msg = '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured.';
    console.error(msg);
    throw new Error(msg);
  }

  const planCfg = MEDIAFORGE_PRICING.plans[params.plan];
  const totalAmount = planCfg?.monthlyUSD;
  if (typeof totalAmount !== 'number' || totalAmount <= 0) {
    throw new Error(`No MediaForge pricing for plan: ${params.plan}`);
  }
  const planReason = `ByeBut MediaForge API — plan ${planCfg.label} (USD ${totalAmount}/mes, ${planCfg.monthlyCredits ?? 'ilimitados'} créditos)`;

  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - creating fake mediaforge subscription');
    return {
      id: `sim-mfsub-${Date.now()}`,
      preapprovalPlanId: `MP-MFSUB-SIM-${crypto.randomInt(100000, 1000000)}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-MFSUB-${Date.now()}`,
      status: 'pending',
      reason: planReason,
      externalReference: params.externalReference,
      createdAt: new Date().toISOString(),
    };
  }

  const baseUrl = process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com';
  const backUrl = params.backUrl || `${baseUrl}/dashboard/api?payment_status=`;

  try {
    const body = {
      reason: planReason,
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months' as const,
        transaction_amount: totalAmount,
        currency_id: 'USD',
        billing_day: 1,
      },
      back_urls: {
        success: `${backUrl}success`,
        failure: `${backUrl}failure`,
        pending: `${backUrl}pending`,
      },
      notification_url:
        process.env.MERCADOPAGO_WEBHOOK_URL ||
        `${process.env.FRONTEND_URL || 'https://byebut.com'}/api/mercado-pago/webhook`,
      status: 'active',
    };

    const result = await preapprovalPlan.create({ body });

    return {
      id: result.id || `mp-mfsub-${Date.now()}`,
      preapprovalPlanId: result.id || `MP-MFSUB-${Date.now()}`,
      initPoint: result.init_point || '',
      status: result.status || 'pending',
      reason: planReason,
      externalReference: (result as any).external_reference || params.externalReference,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating mediaforge subscription:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create mediaforge subscription'
    );
  }
}

/**
 * Cancela una suscripción recurrente (preapproval) en Mercado Pago.
 * Usado por la baja self-serve de Tasación API. En simulación es no-op.
 */
export async function cancelPreapprovalSubscription(preapprovalId: string): Promise<void> {
  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - cancelling preapproval:', preapprovalId);
    return;
  }
  if (!mpAccessToken) {
    throw new Error('[MercadoPago] MERCADOPAGO_ACCESS_TOKEN not configured.');
  }
  await preapproval.update({
    id: preapprovalId,
    body: { status: 'cancelled' },
  });
  console.log(`[MercadoPago] Preapproval cancelled: ${preapprovalId}`);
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
  /**
   * Días de free_trial en MP. Default: premium.trialDays. Pasar 0 para
   * omitir free_trial cuando el usuario ya consumió el trial local
   * (ver createFamilySubscription).
   */
  trialDays?: number;
  /** Plan familiar a cobrar. Default: 'family-premium' (compatibilidad). */
  planId?: 'family-basic' | 'family-premium';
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

  const planConfig =
    params.planId === FAMILY_PRICING.basic.id ? FAMILY_PRICING.basic : FAMILY_PRICING.premium;
  const requestedCurrency = (params.currency || 'UYU').toUpperCase();
  const { amount: totalAmount, currency: selectedCurrency } = getFamilyPlanPrice(
    planConfig,
    params.billingCycle,
    requestedCurrency
  );
  const frequency = params.billingCycle === 'annual' ? 12 : 1;
  const planReason =
    selectedCurrency === 'UYU'
      ? planConfig.mpPlanReasonUYU || 'Suscripción ByeBut Familiar (Uruguay)'
      : planConfig.mpPlanReason;
  const trialDays = params.trialDays ?? planConfig.trialDays;

  if (FORCE_SIMULATION) {
    console.log(
      '[MercadoPago] Simulation mode - creating fake family subscription with card token'
    );
    return {
      id: `sim-fam-${Date.now()}`,
      preapprovalPlanId: `MP-FAM-SIM-${crypto.randomInt(100000, 1000000)}`,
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
        // free_trial solo si trialDays > 0 (doble trial — ver createFamilySubscription).
        ...(trialDays > 0
          ? { free_trial: { frequency: trialDays, frequency_type: 'days' as const } }
          : {}),
      },
      // Redirect URLs for different payment outcomes
      // Mercado Pago redirects user after payment completion
      back_urls: {
        success: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=success`,
        failure: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=failure`,
        pending: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=pending`,
      },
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
      reason: planConfig.mpPlanReason,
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
      // Redirect URLs for different payment outcomes
      // Mercado Pago redirects user after payment completion
      back_urls: {
        success: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=success`,
        failure: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=failure`,
        pending: `${process.env.FRONTEND_URL || 'http://localhost:3100'}/dashboard?payment_status=pending`,
      },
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
 * Busca el primer preapproval (suscripción recurrente) en estado 'authorized'
 * para un email de pagador.
 *
 * Contexto trial→paid: NO persistimos cardToken propio (riesgo PCI). El cargo
 * automático lo ejecuta Mercado Pago: el usuario autoriza UNA vez vía
 * init_point del preapproval_plan y MP guarda la tarjeta y debita solo al
 * vencer el trial (`auto_recurring`). Esta función permite reconciliar el
 * estado local con esa autorización sin tocar datos de tarjeta.
 *
 * Devuelve el registro del preapproval o null si no hay token configurado,
 * estamos en simulación, o no existe suscripción autorizada para el email.
 */
export interface AuthorizedPreapprovalSummary {
  id?: string;
  status?: string;
  external_reference?: number | string;
  preapproval_plan_id?: string;
  next_payment_date?: number;
}

/**
 * Match puro (testeable) entre los preapprovals 'authorized' devueltos por
 * preapproval.search y las keys locales.
 *
 * Campos reales de MP (recurso PREAPPROVAL, no plan):
 *  - `external_reference`: string — solo está si MP lo propagó (el plan no
 *    lo documenta; puede venir vacío).
 *  - `preapproval_plan_id`: id del plan que originó la suscripción — ESTE
 *    es el link verificable con subscriptions.mercado_pago_id.
 *
 * Prioridad: external_reference exacto → preapproval_plan_id → si no se
 * pidió ninguna key y hay UN solo resultado, ese (comportamiento previo).
 */
export function selectAuthorizedPreapproval(
  results: Array<{
    id?: string;
    status?: string;
    external_reference?: number | string;
    preapproval_plan_id?: string;
    next_payment_date?: number;
  }>,
  externalReference?: string,
  preapprovalPlanId?: string
): AuthorizedPreapprovalSummary | null {
  const byExtRef = externalReference
    ? results.find((r) => String(r.external_reference ?? '') === externalReference)
    : undefined;
  if (byExtRef) return toSummary(byExtRef);

  const byPlan = preapprovalPlanId
    ? results.find((r) => String(r.preapproval_plan_id ?? '') === preapprovalPlanId)
    : undefined;
  if (byPlan) return toSummary(byPlan);

  // Sin keys no hay forma segura de elegir entre varios productos del
  // mismo payer → solo aceptamos UN único preapproval authorized.
  if (!externalReference && !preapprovalPlanId && results.length === 1) {
    const only = results[0];
    return only ? toSummary(only) : null;
  }
  return null;
}

export async function findAuthorizedPreapprovalByEmail(
  payerEmail: string,
  externalReference?: string,
  preapprovalPlanId?: string
): Promise<AuthorizedPreapprovalSummary | null> {
  const email = payerEmail?.trim();
  if (!email) return null;
  if (!mpAccessToken || FORCE_SIMULATION) {
    // Sin credenciales reales no hay nada que reconciliar (tests / dev local).
    return null;
  }

  try {
    const response = await preapproval.search({
      options: {
        payer_email: email,
        status: 'authorized',
        limit: 10,
      },
    });
    const results = response.results ?? [];
    if (results.length === 0) return null;

    // Evitar falsos positivos: un mismo payer puede tener preapprovals de
    // otros productos (FactCheck fcsub_*, enterprise, cca). Si el caller nos
    // da external_reference o el plan id (subscriptions.mercado_pago_id),
    // exigimos match; si no, solo aceptamos un único autorizado.
    return selectAuthorizedPreapproval(results, externalReference, preapprovalPlanId);
  } catch (error) {
    console.error('[MercadoPago] Error searching authorized preapproval:', error);
    return null;
  }
}

function toSummary(match: {
  id?: string;
  status?: string;
  external_reference?: number | string;
  preapproval_plan_id?: string;
  next_payment_date?: number;
}): AuthorizedPreapprovalSummary {
  return {
    id: match.id,
    status: match.status,
    external_reference: match.external_reference,
    preapproval_plan_id: match.preapproval_plan_id,
    next_payment_date: match.next_payment_date,
  };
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

// ─── Prorating Functions ───────────────────────────────────────────────────────

/**
 * Interfaz para cálculo de prorrateo
 */
export interface ProratingCalculation {
  oldPlan: {
    id: string;
    amount: number;
    periodEnd: string;
  };
  newPlan: {
    id: string;
    amount: number;
  };
  calculation: {
    daysRemaining: number;
    daysInPeriod: number;
    oldPlanDailyRate: number;
    newPlanDailyRate: number;
    dailyDifference: number;
    proratedAmount: number;
    creditIfDowngrade: number;
    isUpgrade: boolean;
  };
}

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
  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - updating subscription with prorating');
    return {
      id: params.preapprovalId,
      status: 'authorized',
      reason: params.reason,
      auto_recurring: params.autoRecurring,
    };
  }

  try {
    const body: any = {
      reason: params.reason,
    };

    if (params.autoRecurring) {
      body.auto_recurring = params.autoRecurring;
    }

    // Mercado Pago API doesn't have explicit proration parameter
    // Proration is handled automatically by Mercado Pago for subscriptions
    // Prorating functionality not available in current SDK version
    console.log(`[MercadoPago] ⚠️ Prorating not available in current SDK version`);
    return { id: params.preapprovalId, status: 'authorized' };
  } catch (error) {
    console.error('[MercadoPago] Error in updateSubscriptionWithProrating:', error);
    throw error;
  }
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

// ─── Order API (Enterprise-robust payment management) ─────────────────────

/**
 * Create an order using Mercado Pago Orders API for enterprise robustness
 * Orders API provides better control, consistency, and webhook integration
 */
export async function createOrder(params: {
  items: Array<{ title: string; quantity: number; unitPrice: number; currencyId: string }>;
  payerEmail: string;
  externalReference?: string;
  backUrls?: { success: string; failure: string; pending: string };
  autoReturn?: 'approved' | 'all';
}): Promise<{
  id: string;
  initPoint: string;
  sandboxInitPoint: string;
  orderStatus: string;
}> {
  // Validate configuration first
  if (!mpAccessToken) {
    const errorMsg =
      '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured. ' +
      'Orders cannot be created without payment provider configuration. ' +
      'Contact your system administrator.';
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  if (FORCE_SIMULATION) {
    return {
      id: `sim-order-${Date.now()}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?order_id=SIM-${Date.now()}`,
      sandboxInitPoint: '',
      orderStatus: 'created',
    };
  }

  try {
    // Checkout redirect → Preferences API. La Orders API (/v1/orders) es para
    // cargos directos con tarjeta (exige transactions.payments[].payment_method
    // con token) y rechaza este flujo con 400 missing properties.
    const successUrl =
      params.backUrls?.success || `${process.env.FRONTEND_URL || 'http://localhost:3100'}/success`;
    const body = {
      items: params.items.map((item) => ({
        id: item.title.substring(0, 256),
        title: item.title.substring(0, 256),
        description: item.title.substring(0, 256),
        quantity: item.quantity,
        unit_price: item.unitPrice,
        currency_id: item.currencyId,
      })),
      payer: { email: params.payerEmail },
      external_reference: params.externalReference || `BB-ORDER-${Date.now()}`,
      notification_url:
        process.env.MERCADOPAGO_WEBHOOK_URL ||
        `${process.env.FRONTEND_URL || 'http://localhost:3100'}/api/mercado-pago/webhook`,
      back_urls: {
        success: successUrl,
        failure:
          params.backUrls?.failure ||
          `${process.env.FRONTEND_URL || 'http://localhost:3100'}/failure`,
        pending:
          params.backUrls?.pending ||
          `${process.env.FRONTEND_URL || 'http://localhost:3100'}/pending`,
      },
      // auto_return hace que MP redirija el browser del comprador a
      // back_urls.success — MP lo valida como URL pública y rechaza localhost.
      // En dev local lo omitimos (el redirect post-pago no aplica igual).
      ...(!/localhost|127\.0\.0\.1/.test(successUrl) && params.autoReturn
        ? { auto_return: params.autoReturn }
        : {}),
    };

    const result = (await preference.create({ body })) as unknown as Record<string, unknown>;

    console.log('[MercadoPago] Order created:', {
      id: result.id,
      status: 'created',
    });

    const checkoutUrl =
      (result.init_point as string) ||
      (result.sandbox_init_point as string) ||
      (result.checkout_url as string) ||
      '';

    return {
      id: String(result.id || ''),
      initPoint: checkoutUrl,
      sandboxInitPoint: (result.sandbox_init_point as string) || checkoutUrl,
      orderStatus: 'created',
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating order:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to create order');
  }
}

/**
 * Get order details by ID
 */
export async function getOrder(orderId: string) {
  try {
    const order = await orderClient.get({ id: orderId });
    return order;
  } catch (error) {
    console.error('[MercadoPago] Error fetching order:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to fetch order');
  }
}

// ─── Checkout Preference (legacy - kept for compatibility) ────────────────

/**
 * Create a one-time checkout preference for Mercado Pago (LEGACY - use createOrder instead)
 * @deprecated Use createOrder for enterprise robustness
 */
export async function createCheckoutPreference(params: {
  items: Array<{ title: string; quantity: number; unitPrice: number; currencyId: string }>;
  payerEmail: string;
  externalReference: string;
  backUrls: { success: string; failure: string; pending: string };
  autoReturn: 'approved' | 'all';
}): Promise<{ id: string; initPoint: string; sandboxInitPoint: string }> {
  console.warn(
    '[MercadoPago] ⚠️  createCheckoutPreference is deprecated. Use createOrder for enterprise robustness.'
  );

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
  console.log(
    `[MercadoPago] Processing webhook: ${event.topic}/${event.action} - ${event.resource}`
  );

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
          return await handleMerchantOrderEvent(event);
        }
        case 'automatic-payments': {
          return await handleCardUpdaterEvent(event);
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
    // FORCE_SIMULATION_MODE: MP no está configurado en local — el webhook de
    // prueba trae los datos del pago en `event.simulation` (ver sandbox E2E en
    // docs). Solo activo con FORCE_SIMULATION_MODE=true; en prod siempre pega
    // a la API real de MP para no aprobar pagos sin verificar.
    const sim = FORCE_SIMULATION
      ? ((event as unknown as { simulation?: Record<string, unknown> }).simulation ?? {})
      : null;
    const payment = sim
      ? {
          id: paymentId,
          status: (sim.status as string) || 'approved',
          external_reference: (sim.external_reference as string) || '',
          transaction_amount: Number(sim.transaction_amount ?? 0),
          currency_id: (sim.currency_id as string) || 'USD',
          payer: { email: (sim.payer_email as string) || '' },
          payment_method_id: (sim.payment_method_id as string) || 'sim',
          point_of_interaction: {
            transaction_data: { subscription_id: sim.subscription_id as string | undefined },
          },
        }
      : await paymentClient.get({ id: paymentId });

    const record: PaymentRecord = {
      id: payment.id?.toString() || paymentId,
      status: mapPaymentStatus(payment.status || 'pending'),
      externalReference: payment.external_reference || '',
      transactionAmount: payment.transaction_amount || 0,
      currency: payment.currency_id || '',
      payerEmail: payment.payer?.email || '',
      paymentMethod: payment.payment_method_id || 'unknown',
      subscriptionId: payment.point_of_interaction?.transaction_data?.subscription_id,
      processedAt: new Date().toISOString(),
    };

    console.log(
      `[MercadoPago] Payment ${record.id} status: ${record.status}, ref: ${record.externalReference}`
    );

    // Log payment event to activity log
    await logPaymentEvent(record, event);
    await recordMercadoPagoBillingEntry(record, event);

    // Code Clone Army one-time license purchases ("cca-*" external references)
    // are fulfilled here instead of the subscriptions pipeline.
    if (record.externalReference?.startsWith(CCA_EXTERNAL_REF_PREFIX)) {
      try {
        if (record.status === 'approved') {
          const result = await fulfillCcaPurchase({
            externalReference: record.externalReference,
            paymentId: record.id,
            payerEmail: record.payerEmail,
            amount: record.transactionAmount,
            currency: record.currency,
          });
          console.log(
            `[MercadoPago] ✅ CCA license ${result.alreadyIssued ? 'already issued' : 'issued'} for ${result.purchase.email}`
          );
        } else if (record.status === 'refunded') {
          await revokeCcaLicense(record.id, 'Payment refunded');
          await handleCcaPaymentStatus(record.externalReference, record.status, record.id);
        } else {
          await handleCcaPaymentStatus(record.externalReference, record.status, record.id);
        }
      } catch (ccaError) {
        // Unknown cca-* reference (e.g. manual payment): acknowledge to avoid retry storms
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

    // FactCheck API subscriptions ("fcsub_<plan>_<userId>_<rand>") — auto-provisioning
    const fcRef = parseFcsubRef(record.externalReference);
    if (fcRef) {
      try {
        if (record.status === 'approved') {
          const prov = await provisionFactCheckKey({
            userId: fcRef.userId,
            plan: fcRef.plan,
            source: 'webhook',
          });
          console.log(
            `[MercadoPago] ✅ FactCheck ${fcRef.plan} key ${
              'alreadyProvisioned' in prov && prov.alreadyProvisioned
                ? 'already active'
                : 'provisioned'
            } for user ${fcRef.userId}`
          );
          if ('key' in prov && prov.key) {
            reportBillingEvent({
              externalReference: record.externalReference,
              event: 'paid',
              plan: fcRef.plan,
              apiKey: prov.key,
              paymentId: record.id,
            });
          }
        } else if (record.status === 'refunded' || record.status === 'cancelled') {
          await revokeFactCheckKeysForPlan({
            userId: fcRef.userId,
            plan: fcRef.plan,
            reason: `payment_${record.status}`,
          });
          reportBillingEvent({
            externalReference: record.externalReference,
            event: record.status === 'refunded' ? 'refunded' : 'cancelled',
            plan: fcRef.plan,
            paymentId: record.id,
          });
        }
      } catch (fcError) {
        console.error('[MercadoPago] FactCheck provisioning error:', fcError);
      }
      return { handled: true, action: 'fcsub_payment_processed', payment: record };
    }

    // FactCheck credit packs ("fccred_<pack>_<userId>_<rand>") — pago único.
    // Los créditos se acreditan en el wallet ledger del sidecar SOLO cuando
    // el pago está approved y el monto coincide con el catálogo server-side.
    const credRef = parseFccredRef(record.externalReference);
    if (credRef) {
      try {
        const pack = getCreditPack(credRef.pack);
        if (!pack) {
          // Pack eliminado del catálogo: pago viejo no se puede mapear a
          // créditos. No acreditar — queda logueado para revisión manual.
          console.error(
            `[MercadoPago] ❌ credits pack desconocido ref=${record.externalReference} ` +
              `pack=${credRef.pack} status=${record.status} — NO acreditado`
          );
          return { handled: true, action: 'fccred_unknown_pack', payment: record };
        }
        const amountOk = Math.abs(record.transactionAmount - pack.priceUsd) < 0.02;
        if (record.status === 'approved' && amountOk) {
          const keyRes = await getOrProvisionCreditsKey(credRef.userId);
          if ('key' in keyRes) {
            reportBillingEvent({
              externalReference: record.externalReference,
              event: 'credits_purchase',
              plan: 'credits',
              apiKey: keyRes.key,
              paymentId: record.id,
              amount: record.transactionAmount,
              currency: record.currency,
              credits: pack.credits,
            });
            console.log(
              `[MercadoPago] ✅ FactCheck credits: ${pack.credits}cr → key de user ${credRef.userId} (payment ${record.id})`
            );
          } else {
            console.error(
              `[MercadoPago] ❌ credits key resolution failed for ${credRef.userId}: ${keyRes.error}`
            );
          }
        } else if (record.status === 'approved' && !amountOk) {
          // Monto no coincide con el pack — NO acreditar. Queda logueado
          // para revisión manual (posible manipulación o error de config).
          console.error(
            `[MercadoPago] ❌ credits amount mismatch ref=${record.externalReference} ` +
              `expected=${pack.priceUsd} got=${record.transactionAmount} ${record.currency} — NO acreditado`
          );
          reportBillingEvent({
            externalReference: record.externalReference,
            event: 'credits_checkout',
            plan: 'credits',
            paymentId: record.id,
            amount: record.transactionAmount,
            currency: record.currency,
            credits: pack.credits,
            payerEmail: record.payerEmail,
          });
        } else if (record.status === 'refunded') {
          // El sidecar debita exactamente lo acreditado por esta compra
          // (idempotente por external_reference). Saldo puede quedar
          // negativo → bloquea uso hasta regularizar.
          reportBillingEvent({
            externalReference: record.externalReference,
            event: 'credits_refunded',
            plan: 'credits',
            paymentId: record.id,
          });
        }
      } catch (credError) {
        console.error('[MercadoPago] FactCheck credits fulfillment error:', credError);
      }
      return { handled: true, action: 'fccred_payment_processed', payment: record };
    }

    // School Pilot purchases ("schoolsub_<accountId>_<rand>") — pago único
    // USD $1.000 / 60 días. accounts.subscription_tier tiene CHECK que no
    // admite 'pilot' → se mapea a 'premium' y el plan real + vencimiento
    // quedan en tenant_data.plan / plan_expires_at. Idempotente por payment
    // id guardado en tenant_data.school_last_payment_id.
    const schoolMatch = /^schoolsub_([0-9a-f-]{36})_([0-9a-f]{8})$/i.exec(
      record.externalReference || ''
    );
    if (schoolMatch) {
      const accountId = schoolMatch[1];
      try {
        const { data: account, error: accErr } = await supabaseAdmin
          .from('accounts')
          .select('id, account_name, subscription_tier, tenant_data')
          .eq('id', accountId)
          .maybeSingle();

        if (accErr || !account) {
          console.error(
            `[MercadoPago] schoolsub account not found ${accountId}: ${accErr?.message}`
          );
          return { handled: true, action: 'schoolsub_account_not_found', payment: record };
        }

        const tenant = { ...((account.tenant_data ?? {}) as Record<string, unknown>) };
        const lastPaymentId = tenant.school_last_payment_id as string | undefined;

        if (record.status === 'approved') {
          const amountOk = Math.abs(record.transactionAmount - 1000) < 1;
          const currencyOk = (record.currency || '').toUpperCase() === 'USD';
          if (!amountOk || !currencyOk) {
            console.error(
              `[MercadoPago] ❌ schoolsub amount/currency mismatch acct=${accountId} ` +
                `amount=${record.transactionAmount} ${record.currency} — NO activado`
            );
            return { handled: true, action: 'schoolsub_amount_mismatch', payment: record };
          }
          if (lastPaymentId === record.id) {
            console.log(`[MercadoPago] schoolsub already fulfilled for ${accountId}`);
          } else {
            const expiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
            tenant.school_last_payment_id = record.id;
            tenant.plan = 'pilot';
            tenant.plan_expires_at = expiresAt;
            const { error: updErr } = await supabaseAdmin
              .from('accounts')
              .update({
                subscription_tier: 'premium',
                tenant_data: tenant,
                updated_at: new Date().toISOString(),
              })
              .eq('id', accountId);
            if (updErr) throw updErr;
            console.log(
              `[MercadoPago] ✅ School pilot activated for ${account.account_name} until ${expiresAt}`
            );
          }
        } else if (record.status === 'refunded' || record.status === 'cancelled') {
          // Solo baja a free si el refund corresponde al último pago
          // registrado Y la cuenta sigue en el plan pilot self-serve.
          if (
            lastPaymentId === record.id &&
            account.subscription_tier === 'premium' &&
            tenant.plan === 'pilot'
          ) {
            tenant.plan = 'free';
            tenant.plan_expires_at = null;
            const { error: updErr } = await supabaseAdmin
              .from('accounts')
              .update({
                subscription_tier: 'free',
                tenant_data: tenant,
                updated_at: new Date().toISOString(),
              })
              .eq('id', accountId);
            if (updErr) throw updErr;
            console.log(`[MercadoPago] schoolsub ${record.status} → ${accountId} back to free`);
          }
        }
      } catch (schoolErr) {
        console.error('[MercadoPago] schoolsub fulfillment error:', schoolErr);
      }
      return { handled: true, action: 'schoolsub_payment_processed', payment: record };
    }

    // Carbon marketplace purchases ("cbc_<orderId>") — settlement:
    // approved → completed + entrega L1 (attestation en ByeBut Chain).
    // NO es retiro de crédito en registry ni transferencia de token —
    // ver docs/CARBON_DOMAIN.md §4c.
    const cbcRef = /^cbc_([0-9a-f-]{36})$/i.exec(record.externalReference || '');
    const carbonOrderId = cbcRef?.[1];
    if (cbcRef && carbonOrderId) {
      const orderId = carbonOrderId;
      try {
        let status: 'completed' | 'failed' | 'cancelled' | null = null;
        if (record.status === 'approved') status = 'completed';
        else if (record.status === 'refunded' || record.status === 'cancelled')
          status = 'cancelled';
        else if (record.status === 'rejected') status = 'failed';

        if (status) {
          // Idempotente: solo actualiza si la orden sigue en pending.
          const { data: updated, error: updErr } = await supabaseAdmin
            .from('carbon_orders')
            .update({ status })
            .eq('id', orderId)
            .eq('status', 'pending')
            .select('id, status, credits_purchased');

          if (updErr) {
            console.error('[MercadoPago] carbon_orders update error:', updErr.message);
          } else if (!updated || updated.length === 0) {
            console.log(
              `[MercadoPago] carbon order ${orderId} already processed — idempotent skip`
            );
          } else {
            console.log(
              `[MercadoPago] ✅ carbon order ${orderId} → ${status} (${updated[0]?.credits_purchased} credits)`
            );

            // Fulfillment: si la orden se completó, descontar stock del listing.
            // carbon_orders actúa como ledger de compras; el balance del buyer
            // es SUM(credits_purchased) sobre órdenes completed.
            if (status === 'completed') {
              try {
                const { data: orderRow } = await supabaseAdmin
                  .from('carbon_orders')
                  .select('listing_id, credits_purchased')
                  .eq('id', orderId)
                  .single();
                if (orderRow?.listing_id) {
                  const { data: listing } = await supabaseAdmin
                    .from('carbon_listings')
                    .select('credits_amount, status')
                    .eq('id', orderRow.listing_id)
                    .single();
                  if (listing && listing.status === 'listed') {
                    const { data: openOrders } = await supabaseAdmin
                      .from('carbon_orders')
                      .select('credits_purchased')
                      .eq('listing_id', orderRow.listing_id)
                      .in('status', ['pending', 'completed']);
                    const reserved = (openOrders ?? []).reduce(
                      (sum, o) => sum + Number(o.credits_purchased || 0),
                      0
                    );
                    if (reserved >= Number(listing.credits_amount)) {
                      await supabaseAdmin
                        .from('carbon_listings')
                        .update({ status: 'sold' })
                        .eq('id', orderRow.listing_id)
                        .eq('status', 'listed');
                      console.log(
                        `[MercadoPago] carbon listing ${orderRow.listing_id} → sold (reserved ${reserved}/${listing.credits_amount})`
                      );
                    }
                  }
                }
              } catch (fulfillErr) {
                // No bloquear el ack del webhook: la orden ya quedó completed.
                console.error('[MercadoPago] carbon fulfillment warning:', fulfillErr);
              }

              // Entrega: anclar la orden completada en ByeBut Chain L1
              // (kind='carbon_order_fulfillment') + delivery_status en DB.
              // Best-effort: deliverCarbonOrder nunca lanza.
              try {
                const delivery = await deliverCarbonOrder(orderId);
                console.log(
                  `[MercadoPago] carbon order ${orderId} delivery → ${delivery.delivery_status}` +
                    (delivery.anchor
                      ? ` (anchor ${delivery.anchor.attestation.hash.slice(0, 12)}…)`
                      : '')
                );
              } catch (deliveryErr) {
                console.error('[MercadoPago] carbon delivery warning:', deliveryErr);
              }
            }
          }
        }
      } catch (cbcError) {
        console.error('[MercadoPago] carbon order processing error:', cbcError);
      }
      return { handled: true, action: 'cbc_payment_processed', payment: record };
    }

    // Verdes NFT purchases ("cnft_<orderId>") — settlement:
    // approved → nft_orders.completed + buyListing() transfiere el NFT
    // (owner_id → buyer, listing is_active=false, sold_at). Idempotente:
    // solo transiciona desde 'pending' y buyListing es seguro de reintentar
    // porque el listing ya no está activo en la segunda pasada.
    const cnftRef = /^cnft_([0-9a-f-]{36})$/i.exec(record.externalReference || '');
    const nftOrderId = cnftRef?.[1];
    if (cnftRef && nftOrderId) {
      const orderId = nftOrderId;
      try {
        let status: 'completed' | 'failed' | 'cancelled' | null = null;
        if (record.status === 'approved') status = 'completed';
        else if (record.status === 'refunded' || record.status === 'cancelled')
          status = 'cancelled';
        else if (record.status === 'rejected') status = 'failed';

        if (status) {
          const { data: updated, error: updErr } = await supabaseAdmin
            .from('nft_orders')
            .update({
              status,
              mp_payment_id: record.id != null ? String(record.id) : null,
              paid_at: status === 'completed' ? new Date().toISOString() : null,
            })
            .eq('id', orderId)
            .eq('status', 'pending')
            .select('id, listing_id, buyer_id, token_id, status');

          if (updErr) {
            console.error('[MercadoPago] nft_orders update error:', updErr.message);
          } else if (!updated || updated.length === 0) {
            console.log(`[MercadoPago] nft order ${orderId} already processed — idempotent skip`);
          } else {
            const orderRow = updated[0];
            console.log(
              `[MercadoPago] ✅ nft order ${orderId} → ${status} (${orderRow?.token_id})`
            );

            if (status === 'completed' && orderRow?.listing_id && orderRow?.buyer_id) {
              try {
                const result = await nftMarketplaceService.buyListing(
                  String(orderRow.listing_id),
                  String(orderRow.buyer_id)
                );
                console.log(
                  `[MercadoPago] nft ${orderRow.token_id} transferred → ${orderRow.buyer_id}` +
                    (result?.success ? '' : ' (buyListing reported failure)')
                );
              } catch (fulfillErr) {
                // La orden ya quedó completed; el NFT no se movió. Log para
                // reconciliación manual — no reintentar desde el webhook.
                console.error(
                  `[MercadoPago] nft fulfillment FAILED order=${orderId} listing=${orderRow.listing_id}:`,
                  fulfillErr
                );
              }
            }
          }
        }
      } catch (cnftError) {
        console.error('[MercadoPago] nft order processing error:', cnftError);
      }
      return { handled: true, action: 'cnft_payment_processed', payment: record };
    }

    // $BYE top-up orders ("byetop_<orderId>") — carga única de tokens:
    // approved → RPC wallet_topup_credit_atomic acredita el ledger
    // (idempotente por mp_payment_id UNIQUE + estado de la orden).
    // La orden se crea en POST /api/v1/tokens/topup (server/routes/tokens.ts).
    const byetopRef = /^byetop_([0-9a-f-]{36})$/i.exec(record.externalReference || '');
    if (byetopRef?.[1]) {
      const topupOrderId = byetopRef[1];
      try {
        if (record.status === 'approved') {
          const { data: creditResult, error: creditError } = await supabaseAdmin.rpc(
            'wallet_topup_credit_atomic',
            {
              p_order_id: topupOrderId,
              p_mp_payment_id: record.id,
              p_amount_usd: record.transactionAmount,
              p_currency: record.currency,
            }
          );
          if (creditError) {
            console.error('[MercadoPago] ❌ BYE topup credit RPC error:', creditError.message);
          } else {
            const cr = creditResult as { ok?: boolean; error?: string; already_credited?: boolean };
            if (cr?.ok) {
              console.log(
                `[MercadoPago] ✅ BYE topup ${cr.already_credited ? 'already credited' : 'credited'} order=${topupOrderId} payment=${record.id}`
              );
            } else {
              // Monto/moneda mismatch u orden no pending: NO se acredita.
              // Queda logueado para revisión manual (posible manipulación).
              console.error(
                `[MercadoPago] ❌ BYE topup credit rejected order=${topupOrderId} reason=${cr?.error} — NO acreditado`
              );
            }
          }
        } else if (record.status === 'refunded' || record.status === 'cancelled') {
          // Marcar la orden como no-acreditable; el débito de BYE ya
          // acreditados queda para proceso manual (refund flow Fase 3).
          await supabaseAdmin
            .from('bye_topup_orders')
            .update({ status: 'refunded' })
            .eq('id', topupOrderId)
            .eq('status', 'pending');
        }
      } catch (topupError) {
        console.error('[MercadoPago] BYE topup processing error:', topupError);
      }
      return { handled: true, action: 'byetop_payment_processed', payment: record };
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

function mapMercadoPagoBillingCycle(
  frequency: number | undefined,
  frequencyType: string | undefined
): 'monthly' | 'quarterly' | 'annual' | null {
  if (frequencyType !== 'months') return null;
  if (frequency === 1) return 'monthly';
  if (frequency === 3) return 'quarterly';
  if (frequency === 12) return 'annual';
  return null;
}

async function recordMercadoPagoBillingEntry(
  record: PaymentRecord,
  event: WebhookEvent
): Promise<void> {
  const contract = record.subscriptionId
    ? await preapproval.get({ id: record.subscriptionId })
    : null;
  const { data: subscription, error: subscriptionError } = await supabaseAdmin
    .from('subscriptions')
    .select('id, user_id')
    .eq('external_reference', record.externalReference)
    .maybeSingle();

  if (subscriptionError) {
    throw new Error(`Mercado Pago subscription lookup failed: ${subscriptionError.message}`);
  }

  const currency = record.currency.toUpperCase();
  const amountNative = Number(record.transactionAmount || 0);
  await recordBillingLedgerEntry({
    provider: 'mercadopago',
    customer_id:
      subscription?.user_id ??
      (record.payerEmail || undefined) ??
      record.externalReference ??
      `mercadopago:${record.id}`,
    provider_reference_id: record.id,
    provider_event_id: event.id,
    provider_event_type: `${event.topic}.${event.action}`,
    subscription_id: subscription?.id ?? null,
    amount_native: amountNative,
    amount_usd: currency === 'USD' ? amountNative : null,
    currency,
    billing_cycle: mapMercadoPagoBillingCycle(
      contract?.auto_recurring?.frequency,
      contract?.auto_recurring?.frequency_type
    ),
    status: record.status,
    is_recurring: Boolean(record.subscriptionId),
    is_refunded: record.status === 'refunded',
    approved_at: record.status === 'approved' ? record.processedAt : null,
    created_at: event.receivedAt,
  });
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
    // El webhook solo trae la URL del recurso. El estado real del
    // preapproval (external_reference, preapproval_plan_id, status) vive en
    // el recurso 'preapproval' de MP — NO en el 'preapproval_plan'. Lo
    // resolvemos vía API para matchear la fila local por cualquier key
    // verificable. En simulación se puede inyectar vía event.simulation
    // (mismo patrón que handlePaymentEvent).
    const sim = FORCE_SIMULATION
      ? ((event as unknown as { simulation?: Record<string, unknown> }).simulation ?? {})
      : null;
    let mpPreapproval: any = null;
    if (!FORCE_SIMULATION) {
      try {
        mpPreapproval = await preapproval.get({ id: preapprovalId });
      } catch (getErr) {
        console.warn(
          `[MercadoPago] Could not fetch preapproval ${preapprovalId} for webhook:`,
          getErr instanceof Error ? getErr.message : getErr
        );
      }
    }

    const mpStatusRaw =
      (sim?.status as string | undefined) ??
      (typeof mpPreapproval?.status === 'string' ? mpPreapproval.status : undefined);
    const extRefRaw = sim?.external_reference ?? mpPreapproval?.external_reference;
    const planIdRaw = sim?.preapproval_plan_id ?? mpPreapproval?.preapproval_plan_id;
    const externalReference = extRefRaw != null ? String(extRefRaw) : undefined;
    const preapprovalPlanId = planIdRaw != null ? String(planIdRaw) : undefined;

    // Lookup con fallback de keys (todas verificables contra MP):
    //  1. mp_preapproval_id  — match directo si ya fue vinculado antes.
    //  2. external_reference — si MP propagó la ref al preapproval.
    //  3. mercado_pago_id    — en el flujo init_point guardamos el PLAN id
    //                          acá; el preapproval cuelga de ese plan vía
    //                          preapproval_plan_id.
    const candidates: Array<[string, string | undefined]> = [
      ['mp_preapproval_id', preapprovalId],
      ['external_reference', externalReference],
      ['mercado_pago_id', preapprovalPlanId],
    ];

    let data: any = null;
    for (const [column, value] of candidates) {
      if (!value) continue;
      const { data: row, error } = await supabaseAdmin
        .from('subscriptions')
        .select('*')
        .eq(column, value)
        .maybeSingle();
      if (error) {
        console.warn(`[MercadoPago] Preapproval lookup by ${column} warning:`, error.message);
        continue;
      }
      if (row) {
        data = row;
        break;
      }
    }

    if (!data) {
      console.warn(`[MercadoPago] No local subscription matches preapproval ${preapprovalId}`);
      return { handled: true, action: 'preapproval_no_matching_subscription' };
    }

    // Estado destino: solo sobreescribimos cuando MP nos dice algo
    // concluyente. Sin datos de MP (simulación / fetch falló) se mantiene
    // el comportamiento previo (activar).
    const newStatus =
      mpStatusRaw === 'cancelled'
        ? 'cancelled'
        : mpStatusRaw === 'authorized'
          ? 'active'
          : mpStatusRaw
            ? data.status // paused/pending/otro → no tocar el estado local
            : 'active';

    // Idempotencia: si la fila ya está vinculada a ESTE preapproval y en el
    // estado destino, no re-escribir. El webhook y attemptAutoCharge (job de
    // trials) pueden llegar en cualquier orden — el resultado es el mismo.
    if (data.mp_preapproval_id === preapprovalId && data.status === newStatus) {
      return {
        handled: true,
        action: 'preapproval_already_current',
        idempotent: true,
        subscription: data,
      };
    }

    const { data: updated, error } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: newStatus,
        // Vincular el preapproval id real: habilita el match directo en
        // eventos futuros y en pagos recurrentes (point_of_interaction).
        mp_preapproval_id: preapprovalId,
        auto_renew: newStatus === 'active',
        updated_at: new Date().toISOString(),
      })
      .eq('id', data.id)
      .select()
      .single();

    if (error) {
      console.warn('[MercadoPago] Preapproval update warning:', error.message);
      return { handled: true, action: 'preapproval_update_warning', error: error.message };
    }

    console.log(`[MercadoPago] ✅ Subscription ${newStatus} via preapproval: ${preapprovalId}`);

    // Auto-provisión FactCheck: solo si la suscripción quedó activa y la ref
    // es fcsub_*, emitir la API key del plan pago sin intervención manual.
    const extRefStr =
      ((updated ?? data) as { external_reference?: string } | null)?.external_reference ?? null;
    const fcRef = newStatus === 'active' ? parseFcsubRef(extRefStr) : null;
    if (fcRef) {
      try {
        const prov = await provisionFactCheckKey({
          userId: fcRef.userId,
          plan: fcRef.plan,
          source: 'webhook',
        });
        console.log(
          `[MercadoPago] ✅ FactCheck ${fcRef.plan} key provisioned via preapproval for ${fcRef.userId}`
        );
        void prov;
        if (extRefStr && 'key' in prov && prov.key) {
          reportBillingEvent({
            externalReference: extRefStr,
            event: 'paid',
            plan: fcRef.plan,
            apiKey: prov.key,
            paymentId: preapprovalId,
          });
        }
      } catch (fcError) {
        console.error('[MercadoPago] FactCheck preapproval provisioning error:', fcError);
      }
    }

    // Motor de Tasación API ("tasub_<orgId>_<rand>"): la fila unificada
    // `subscriptions` queda active/cancelled por el update de arriba; acá
    // propagamos el estado a data_analytics_subscriptions (service_type
    // 'api') vía data_subscription_id, que es lo que mide trackTasacionUsage.
    const tasubRefStr =
      ((updated ?? data) as { external_reference?: string } | null)?.external_reference ?? null;
    if (tasubRefStr?.startsWith('tasub_')) {
      try {
        const dataSubId = (updated ?? data)?.data_subscription_id as string | undefined;
        if (newStatus === 'active' && dataSubId) {
          await activateDataAnalyticsSubscription(dataSubId);
          console.log(`[MercadoPago] ✅ Tasación API data subscription activated: ${dataSubId}`);
        } else if (newStatus === 'cancelled' && dataSubId) {
          const { data: cancelledSub } = await supabaseAdmin
            .from('data_analytics_subscriptions')
            .update({ status: 'cancelled', updated_at: new Date().toISOString() })
            .eq('id', dataSubId)
            .select('organization_id')
            .maybeSingle();
          console.log(`[MercadoPago] Tasación API data subscription cancelled: ${dataSubId}`);
          // Baja → las API keys de la org vuelven a cuota free de créditos
          // MediaForge (siguen activas hasta fin de ciclo de requests).
          if (cancelledSub?.organization_id) {
            void syncOrgMediaforgeCreditLimits(String(cancelledSub.organization_id)).catch(
              (syncErr) => console.warn('[MercadoPago] mediaforge credit sync failed:', syncErr)
            );
          }
        }
      } catch (tasubError) {
        console.error('[MercadoPago] Tasación API activation error:', tasubError);
      }
    }

    // MediaForge planes standalone ("mfsub_<orgId>_<plan>_<rand>"): el plan
    // vive en organizations.settings.mediaforge — lo leen las API keys vía
    // mediaforgeEntitlements al sincronizar monthly_credit_limit.
    const mfsubRefStr =
      ((updated ?? data) as { external_reference?: string } | null)?.external_reference ?? null;
    if (mfsubRefStr?.startsWith('mfsub_')) {
      try {
        // orgId es uuid (sin underscores) → split seguro en [orgId, plan, rand].
        const parts = mfsubRefStr.slice('mfsub_'.length).split('_');
        const mfOrgId = parts[0];
        const mfPlan = parts[1];
        if (mfOrgId && ['starter', 'pro', 'studio'].includes(mfPlan ?? '')) {
          if (newStatus === 'active') {
            await setOrgMediaforgePlan(mfOrgId, mfPlan as 'starter' | 'pro' | 'studio');
            console.log(`[MercadoPago] ✅ MediaForge ${mfPlan} plan activated for org ${mfOrgId}`);
          } else if (newStatus === 'cancelled') {
            await clearOrgMediaforgePlan(mfOrgId);
            console.log(`[MercadoPago] MediaForge plan cleared for org ${mfOrgId}`);
          }
          void syncOrgMediaforgeCreditLimits(mfOrgId).catch((syncErr) =>
            console.warn('[MercadoPago] mediaforge credit sync failed:', syncErr)
          );
        } else {
          console.warn(`[MercadoPago] mfsub ref con formato inesperado: ${mfsubRefStr}`);
        }
      } catch (mfError) {
        console.error('[MercadoPago] MediaForge plan provisioning error:', mfError);
      }
    }

    return {
      handled: true,
      action: 'preapproval_updated',
      subscription: updated ?? data,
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

/**
 * Handle approved payment - activate subscription
 */
async function handleApprovedPayment(record: PaymentRecord): Promise<void> {
  // Cargos recurrentes de suscripción: MP puede no propagar
  // external_reference al pago (el campo vive en el preapproval y el plan
  // no lo documenta — ver createFamilySubscription). Si el pago viene sin
  // ref pero con subscription_id (= preapproval id en
  // point_of_interaction.transaction_data), resolver la ref local por
  // mp_preapproval_id para no perder la reconciliación.
  if (!record.externalReference && record.subscriptionId) {
    const { data: linked } = await supabaseAdmin
      .from('subscriptions')
      .select('external_reference')
      .eq('mp_preapproval_id', record.subscriptionId)
      .maybeSingle();
    if (linked?.external_reference) {
      record.externalReference = linked.external_reference;
      console.log(
        `[MercadoPago] Resolved external_reference ${record.externalReference} via preapproval ${record.subscriptionId}`
      );
    }
  }

  if (!record.externalReference) {
    console.warn('[MercadoPago] Approved payment has no external reference');
    return;
  }

  // Check if subscription already exists
  const { data: existingSub, error: existingSubError } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('external_reference', record.externalReference)
    .maybeSingle();

  if (existingSubError) {
    throw new Error(`Could not load subscription before activation: ${existingSubError.message}`);
  }

  if (existingSub && existingSub.status === 'active') {
    await recordFirstFamilyConversion(record, existingSub.billing_cycle);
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
  const { error: upsertErr } = await supabaseAdmin.from('subscriptions').upsert(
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
    throw new Error(`Subscription provisioning failed: ${upsertErr.message}`);
  } else {
    console.log(
      `[MercadoPago] ✅ Subscription activated for ref: ${record.externalReference}, plan: ${planType}`
    );
  }

  await recordFirstFamilyConversion(record, existingSub?.billing_cycle);
}

async function recordFirstFamilyConversion(
  record: PaymentRecord,
  billingCycle: string | null | undefined
): Promise<void> {
  if (!record.externalReference.startsWith('BB-FAM-')) return;

  await recordRevenueConversionEvent({
    provider: 'mercadopago',
    provider_payment_id: record.id,
    external_reference: record.externalReference,
    event_type: 'first_paid_conversion',
    plan_id: FAMILY_PRICING.premium.id,
    billing_cycle: billingCycle === 'monthly' || billingCycle === 'annual' ? billingCycle : null,
    amount: record.transactionAmount,
    currency: record.currency.toUpperCase(),
    occurred_at: record.processedAt,
  });
}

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

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({
      status: 'cancelled',
      updated_at: new Date().toISOString(),
    })
    .eq('external_reference', record.externalReference);

  if (error) {
    console.warn('[MercadoPago] Error updating refunded payment status:', error.message);
    throw new Error(`Refunded subscription status update failed: ${error.message}`);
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
      updated_at: new Date().toISOString(),
    })
    .eq('external_reference', record.externalReference);

  if (error) {
    console.warn('[MercadoPago] Error updating cancelled payment status:', error.message);
    throw new Error(`Cancelled subscription status update failed: ${error.message}`);
  } else {
    console.log(`[MercadoPago] Payment cancelled for ref: ${record.externalReference}`);
  }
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
    throw new Error(`Pending payment status update failed: ${error.message}`);
  } else {
    console.log(`[MercadoPago] Payment pending for ref: ${record.externalReference}`);
  }
}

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
    case 'charged_back':
      // MP reporta contracargos como charged_back; para el ledger de
      // créditos ambos significan "el dinero volvió" → refund_debit.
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
  const isProductionEnvironment = process.env.NODE_ENV === 'production';

  if (!secret) {
    if (isProductionEnvironment) {
      return { isValid: false, reason: 'PRODUCTION_REQUIRES_SECRET' };
    }

    console.warn(
      '[MercadoPago] MERCADOPAGO_WEBHOOK_SECRET is not configured. Webhook signature validation bypassed for dev.'
    );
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
    const [key, val] = part.split('=').map((s) => s.trim());
    if (key === 'ts') ts = val ?? '';
    if (key === 'v1') v1 = val ?? '';
  }

  if (!ts || !v1) {
    return { isValid: false, reason: 'INVALID_SIGNATURE_HEADER_FORMAT' };
  }

  const timestamp = Number(ts);
  if (!Number.isFinite(timestamp)) {
    return { isValid: false, reason: 'INVALID_TIMESTAMP_FORMAT' };
  }

  const timestampMs = timestamp < 100_000_000_000 ? timestamp * 1000 : timestamp;
  if (Math.abs(Date.now() - timestampMs) > TIMESTAMP_MAX_AGE_MS) {
    return { isValid: false, reason: 'TIMESTAMP_TOO_OLD' };
  }

  const requestId = params.xRequestIdHeader || '';
  const dataId = params.dataId || '';

  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const computedHash = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  const expectedSignature = Buffer.from(computedHash, 'hex');
  const receivedSignature = Buffer.from(v1, 'hex');
  const isValid =
    receivedSignature.length === expectedSignature.length &&
    crypto.timingSafeEqual(receivedSignature, expectedSignature);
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

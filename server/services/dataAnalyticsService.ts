/**
 * Data Analytics Service
 * ───────────────────────
 * Supports DaaS (Data as a Service) monetization
 *
 * Responsabilidades:
 *  - Track API usage por cliente
 *  - Calcular bills de analytics subscriptions
 *  - Generar benchmarking reports
 *  - Agregar insights para custom reports
 *
 * Invariantes:
 *  - API calls se cuentan y cobran cuando exceden el límite incluido
 *  - Overage = max(0, api_calls_used - api_calls_included)
 *  - Overage fee = overage * overage_per_call_usd
 *  - Total bill = monthly_fee + overage_fee
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { DATA_PRICING, type DataPricingKey } from '@byebut/pricing';
import { syncOrgMediaforgeCreditLimits } from './mediaforgeEntitlements.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const DataAnalyticsSubscriptionSchema = z.object({
  id: z.string().uuid(),
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().nullable(),
  service_type: z.enum(['analytics', 'benchmarking', 'insights', 'api']),
  monthly_fee_usd: z.number().nonnegative(),
  api_calls_included: z.number().nonnegative().default(0),
  api_calls_used: z.number().nonnegative().default(0),
  overage_per_call_usd: z.number().nonnegative().default(0),
  status: z.enum(['pending', 'active', 'suspended', 'cancelled']),
  // Postgres/PostgREST devuelve timestamptz como ISO con offset (+00:00),
  // no con 'Z' — z.string().datetime() rechazaba toda fila real de la DB.
  subscription_start: z.string(),
  subscription_end: z.string().nullable(),
  auto_renew: z.boolean().default(true),
  notes: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type DataAnalyticsSubscription = z.infer<typeof DataAnalyticsSubscriptionSchema>;

export const CreateSubscriptionSchema = z.object({
  customer_id: z.string().uuid(),
  organization_id: z.string().uuid().optional(),
  service_type: z.enum(['analytics', 'benchmarking', 'insights', 'api']),
  subscription_start: z.string().datetime().optional(),
  subscription_end: z.string().datetime().optional(),
});

export type CreateSubscriptionInput = z.infer<typeof CreateSubscriptionSchema>;

export const TrackAPIUsageSchema = z.object({
  subscription_id: z.string().uuid(),
  endpoint: z.string(),
  calls_count: z.number().nonnegative().default(1),
});

export type TrackAPIUsageInput = z.infer<typeof TrackAPIUsageSchema>;

export const BillCalculationSchema = z.object({
  subscription_id: z.string().uuid(),
  period_start: z.string().date(),
  period_end: z.string().date(),
});

export type BillCalculationInput = z.infer<typeof BillCalculationSchema>;

export const AnalyticsBillResultSchema = z.object({
  subscription_id: z.string().uuid(),
  period_start: z.string().date(),
  period_end: z.string().date(),
  monthly_fee: z.number().nonnegative(),
  api_calls_included: z.number().nonnegative(),
  api_calls_used: z.number().nonnegative(),
  overage_calls: z.number().nonnegative(),
  overage_fee: z.number().nonnegative(),
  total_bill: z.number().nonnegative(),
  calculated_at: z.string().datetime(),
});

export type AnalyticsBillResult = z.infer<typeof AnalyticsBillResultSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// Pure Functions - Cálculos
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula overage de API calls
 *
 * Invariant: Overage = max(0, api_calls_used - api_calls_included)
 */
export function calculateAPIOverage(callsUsed: number, callsIncluded: number): number {
  return Math.max(0, callsUsed - callsIncluded);
}

/**
 * Calcula overage fee
 *
 * Invariant: Overage fee = overage * overage_per_call_usd
 */
export function calculateOverageFee(overage: number, overagePerCallUSD: number): number {
  return overage * overagePerCallUSD;
}

/**
 * Calcula total bill de analytics
 *
 * Invariant: Total bill = monthly_fee + overage_fee
 */
export function calculateAnalyticsBillTotal(monthlyFeeUSD: number, overageFeeUSD: number): number {
  return monthlyFeeUSD + overageFeeUSD;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Subscription Management
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea una nueva suscripción de data analytics
 */
export async function createDataAnalyticsSubscription(
  input: CreateSubscriptionInput
): Promise<DataAnalyticsSubscription> {
  const validated = CreateSubscriptionSchema.parse(input);

  // service_type ('analytics'|'benchmarking'|'insights'|'api') → key de
  // DATA_PRICING. Antes se indexaba directo con service_type y NUNCA matcheaba
  // (keys: analyticsDashboard/benchmarkingReport/customInsights/apiAccess) →
  // toda suscripción data-analytics fallaba con "No pricing configuration".
  const PRICING_KEY_BY_SERVICE_TYPE: Record<string, DataPricingKey> = {
    analytics: 'analyticsDashboard',
    benchmarking: 'benchmarkingReport',
    insights: 'customInsights',
    api: 'apiAccess',
  };
  const pricingKey = PRICING_KEY_BY_SERVICE_TYPE[validated.service_type];
  const pricing = pricingKey ? DATA_PRICING[pricingKey] : undefined;
  if (!pricing) {
    throw new Error(`No pricing configuration found for service type: ${validated.service_type}`);
  }

  const apiCallsIncluded = (pricing as any).apiCallsIncluded || 0;
  const overagePerCallUSD = (pricing as any).overagePerCallUSD || 0;

  const { data, error } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .insert({
      customer_id: validated.customer_id,
      organization_id: validated.organization_id || null,
      service_type: validated.service_type,
      monthly_fee_usd: pricing.monthlyFeeUSD,
      api_calls_included: apiCallsIncluded,
      overage_per_call_usd: overagePerCallUSD,
      subscription_start: validated.subscription_start || new Date().toISOString(),
      subscription_end: validated.subscription_end || null,
      status: 'pending',
    })
    .select()
    .single();

  if (error) {
    logger.error('[DataAnalyticsService] Failed to create subscription', error, { input });
    throw new Error(`Failed to create data analytics subscription: ${error.message}`);
  }

  logger.info('[DataAnalyticsService] Data analytics subscription created', {
    subscriptionId: data.id,
    serviceType: validated.service_type,
    customerId: validated.customer_id,
  });

  return DataAnalyticsSubscriptionSchema.parse(data);
}

/**
 * Obtiene una suscripción por ID
 */
export async function getDataAnalyticsSubscription(
  subscriptionId: string
): Promise<DataAnalyticsSubscription> {
  const { data, error } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .select('*')
    .eq('id', subscriptionId)
    .single();

  if (error) {
    logger.error('[DataAnalyticsService] Failed to get subscription', error, { subscriptionId });
    throw new Error(`Failed to get data analytics subscription: ${error.message}`);
  }

  return DataAnalyticsSubscriptionSchema.parse(data);
}

/**
 * Activa una suscripción
 */
export async function activateDataAnalyticsSubscription(subscriptionId: string): Promise<void> {
  // Traer la fila primero: si es service_type 'api' con org, la activación
  // también sube la cuota de créditos MediaForge de sus API keys.
  const { data: sub } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .select('organization_id, service_type')
    .eq('id', subscriptionId)
    .maybeSingle();

  const { error } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .update({ status: 'active', updated_at: new Date().toISOString() })
    .eq('id', subscriptionId);

  if (error) {
    logger.error('[DataAnalyticsService] Failed to activate subscription', error, {
      subscriptionId,
    });
    throw new Error(`Failed to activate data analytics subscription: ${error.message}`);
  }

  if (sub?.service_type === 'api' && sub?.organization_id) {
    void syncOrgMediaforgeCreditLimits(String(sub.organization_id)).catch((syncErr) =>
      logger.warn('[DataAnalyticsService] mediaforge credit sync failed', {
        subscriptionId,
        error: syncErr instanceof Error ? syncErr.message : String(syncErr),
      })
    );
  }

  logger.info('[DataAnalyticsService] Data analytics subscription activated', { subscriptionId });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - API Usage Tracking
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Track API usage para una suscripción
 */
export async function trackAPIUsage(input: TrackAPIUsageInput): Promise<void> {
  const validated = TrackAPIUsageSchema.parse(input);

  // Primero obtener valor actual
  const { data: currentData } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .select('api_calls_used')
    .eq('id', validated.subscription_id)
    .single();

  const currentCalls = currentData?.api_calls_used || 0;
  const newCalls = currentCalls + validated.calls_count;

  const { error } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .update({
      api_calls_used: newCalls,
      updated_at: new Date().toISOString(),
    })
    .eq('id', validated.subscription_id);

  if (error) {
    logger.error('[DataAnalyticsService] Failed to track API usage', error, { input });
    throw new Error(`Failed to track API usage: ${error.message}`);
  }

  logger.info('[DataAnalyticsService] API usage tracked', {
    subscriptionId: validated.subscription_id,
    endpoint: validated.endpoint,
    callsCount: validated.calls_count,
  });
}

/**
 * Reset API usage counter (inicio de nuevo billing period)
 */
export async function resetAPIUsage(subscriptionId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .update({
      api_calls_used: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', subscriptionId);

  if (error) {
    logger.error('[DataAnalyticsService] Failed to reset API usage', error, { subscriptionId });
    throw new Error(`Failed to reset API usage: ${error.message}`);
  }

  logger.info('[DataAnalyticsService] API usage reset', { subscriptionId });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Bill Calculation
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula la factura de analytics para un periodo
 */
export async function calculateAnalyticsBill(
  input: BillCalculationInput
): Promise<AnalyticsBillResult> {
  const validated = BillCalculationSchema.parse(input);

  // Obtener suscripción
  const subscription = await getDataAnalyticsSubscription(validated.subscription_id);

  // Calcular overage
  const overageCalls = calculateAPIOverage(
    subscription.api_calls_used,
    subscription.api_calls_included
  );

  // Calcular overage fee
  const overageFee = calculateOverageFee(overageCalls, subscription.overage_per_call_usd);

  // Calcular total bill
  const totalBill = calculateAnalyticsBillTotal(subscription.monthly_fee_usd, overageFee);

  const result: AnalyticsBillResult = {
    subscription_id: validated.subscription_id,
    period_start: validated.period_start,
    period_end: validated.period_end,
    monthly_fee: subscription.monthly_fee_usd,
    api_calls_included: subscription.api_calls_included,
    api_calls_used: subscription.api_calls_used,
    overage_calls: overageCalls,
    overage_fee: overageFee,
    total_bill: totalBill,
    calculated_at: new Date().toISOString(),
  };

  logger.info('[DataAnalyticsService] Analytics bill calculated', {
    subscriptionId: validated.subscription_id,
    totalBill,
    overageCalls,
    overageFee,
  });

  return AnalyticsBillResultSchema.parse(result);
}

/**
 * Genera reporte de benchmarking (placeholder - implementación real requeriría data aggregation)
 */
export async function generateBenchmarkReport(
  customerId: string,
  segment: string
): Promise<{
  customerId: string;
  segment: string;
  reportData: Record<string, unknown>;
  generatedAt: string;
}> {
  // No existe agregación de datos de peers implementada: devolver percentiles
  // y comparativas inventadas a un cliente es una señal falsa de analytics.
  // Error honesto hasta implementar la agregación real.
  throw new Error('benchmark_not_implemented: peer benchmarking requires real data aggregation');
}

// ═══════════════════════════════════════════════════════════════════════════════
// Exports
// ═══════════════════════════════════════════════════════════════════════════════

export default {
  calculateAPIOverage,
  calculateOverageFee,
  calculateAnalyticsBillTotal,
  createDataAnalyticsSubscription,
  getDataAnalyticsSubscription,
  activateDataAnalyticsSubscription,
  trackAPIUsage,
  resetAPIUsage,
  calculateAnalyticsBill,
  generateBenchmarkReport,
};

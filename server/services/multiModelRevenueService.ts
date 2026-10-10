/**
 * Multi-Model Revenue Service
 * ────────────────────────────
 * Consolidates revenue from all 6 monetization streams
 *
 * Responsabilidades:
 *  - Consolidar revenue por stream (subscription, performance, ESG, data, consulting)
 *  - Forecast revenue por stream
 *  - Generar reports multi-stream
 *  - Alertar cuando un stream declina
 *
 * Invariantes:
 *  - Total revenue = suma de todos los streams
 *  - Cada stream tiene su propia lógica de cálculo
 *  - Alerts cuando un stream declina > threshold%
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { recordRevenueEvent, type RevenueSource } from './revenueService.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const RevenueStreamSchema = z.enum([
  'subscription_family',
  'subscription_enterprise',
  'subscription_school',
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

export type RevenueStream = z.infer<typeof RevenueStreamSchema>;

export const StreamRevenueSchema = z.object({
  stream: RevenueStreamSchema,
  amount_usd: z.number().nonnegative(),
  period_start: z.string().date(),
  period_end: z.string().date(),
  calculated_at: z.string().datetime(),
});

export type StreamRevenue = z.infer<typeof StreamRevenueSchema>;

export const MultiStreamReportSchema = z.object({
  period_start: z.string().date(),
  period_end: z.string().date(),
  total_revenue_usd: z.number().nonnegative(),
  streams: z.array(StreamRevenueSchema),
  mrr_usd: z.number().nonnegative(),
  arr_usd: z.number().nonnegative(),
  generated_at: z.string().datetime(),
});

export type MultiStreamReport = z.infer<typeof MultiStreamReportSchema>;

export const ForecastRequestSchema = z.object({
  stream: RevenueStreamSchema,
  forecast_months: z.number().min(1).max(12).default(3),
  growth_rate_pct: z.number().default(0),
});

export type ForecastRequest = z.infer<typeof ForecastRequestSchema>;

export const ForecastResultSchema = z.object({
  stream: RevenueStreamSchema,
  current_monthly_usd: z.number().nonnegative(),
  forecast_months: z.number(),
  growth_rate_pct: z.number(),
  forecasted_revenue: z.array(z.object({
    month: z.number(),
    revenue_usd: z.number().nonnegative(),
  })),
  total_forecasted_usd: z.number().nonnegative(),
  calculated_at: z.string().datetime(),
});

export type ForecastResult = z.infer<typeof ForecastResultSchema>;

export const DeclineAlertSchema = z.object({
  stream: RevenueStreamSchema,
  current_revenue_usd: z.number().nonnegative(),
  previous_revenue_usd: z.number().nonnegative(),
  decline_pct: z.number(),
  threshold_pct: z.number(),
  alert_triggered: z.boolean(),
  calculated_at: z.string().datetime(),
});

export type DeclineAlert = z.infer<typeof DeclineAlertSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// Pure Functions - Cálculos
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula total revenue de múltiples streams
 *
 * Invariant: Total = suma de todos los stream revenues
 */
export function calculateTotalRevenue(streamRevenues: StreamRevenue[]): number {
  return streamRevenues.reduce((sum, sr) => sum + sr.amount_usd, 0);
}

/**
 * Calcula MRR desde stream revenues
 *
 * Invariant: MRR = suma de streams recurrentes (subscription, data_analytics, etc.)
 */
export function calculateMRRFromStreams(streamRevenues: StreamRevenue[]): number {
  const recurringStreams = [
    'subscription_family',
    'subscription_enterprise',
    'subscription_school',
    'data_analytics',
    'data_benchmarking',
    'data_insights',
    'data_api',
  ];

  return streamRevenues
    .filter((sr) => recurringStreams.includes(sr.stream as any))
    .reduce((sum, sr) => sum + sr.amount_usd, 0);
}

/**
 * Calcula ARR desde MRR
 *
 * Invariant: ARR = MRR * 12
 */
export function calculateARRFromMRR(mrr: number): number {
  return mrr * 12;
}

/**
 * Detecta decline en un stream
 *
 * Invariant: Decline si current < previous * (1 - threshold_pct/100)
 */
export function detectStreamDecline(
  currentRevenue: number,
  previousRevenue: number,
  thresholdPct: number = 10
): boolean {
  if (previousRevenue <= 0) return false;
  const declineThreshold = 1 - thresholdPct / 100;
  return currentRevenue < previousRevenue * declineThreshold;
}

/**
 * Calcula decline percentage
 *
 * Invariant: Decline % = ((previous - current) / previous) * 100
 */
export function calculateDeclinePct(
  currentRevenue: number,
  previousRevenue: number
): number {
  if (previousRevenue <= 0) return 0;
  const decline = ((previousRevenue - currentRevenue) / previousRevenue) * 100;
  return Math.max(0, Math.round(decline * 100) / 100);
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions - Revenue Consolidation
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Obtiene revenue de subscription streams para un periodo
 */
async function getSubscriptionRevenue(
  periodStart: string,
  periodEnd: string
): Promise<StreamRevenue[]> {
  const { data, error } = await supabaseAdmin
    .from('billing_ledger')
    .select('amount_usd, status, created_at')
    .in('status', ['approved', 'paid', 'active'])
    .gte('created_at', periodStart)
    .lte('created_at', periodEnd)
    .eq('is_recurring', true);

  if (error) {
    logger.error('[MultiModelRevenueService] Failed to get subscription revenue', error);
    throw new Error(`Failed to get subscription revenue: ${error.message}`);
  }

  // Agrupar por tipo de subscription (simplificado - en implementación real necesitaría join con subscriptions table)
  const familyRevenue = (data || []).reduce((sum, row) => sum + (row.amount_usd || 0), 0);
  const enterpriseRevenue = 0; // Placeholder - necesitaría identificación de subscription type
  const schoolRevenue = 0; // Placeholder

  return [
    {
      stream: 'subscription_family',
      amount_usd: familyRevenue,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'subscription_enterprise',
      amount_usd: enterpriseRevenue,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'subscription_school',
      amount_usd: schoolRevenue,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
  ];
}

/**
 * Obtiene revenue de performance streams para un periodo
 */
async function getPerformanceRevenue(
  periodStart: string,
  periodEnd: string
): Promise<StreamRevenue[]> {
  // Placeholder: En implementación real, esto consultaría performance_measurements
  // y calcularía revenue basado en savings * per_unit_usd
  return [
    {
      stream: 'performance_casino',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'performance_government',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'performance_retail',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
  ];
}

/**
 * Obtiene revenue de ESG stream para un periodo
 */
async function getESGRevenue(
  periodStart: string,
  periodEnd: string
): Promise<StreamRevenue> {
  // Placeholder: En implementación real, esto sumaría revenue_share_usd de esg_certifications
  return {
    stream: 'esg_certification',
    amount_usd: 0,
    period_start: periodStart,
    period_end: periodEnd,
    calculated_at: new Date().toISOString(),
  };
}

/**
 * Obtiene revenue de data analytics streams para un periodo
 */
async function getDataAnalyticsRevenue(
  periodStart: string,
  periodEnd: string
): Promise<StreamRevenue[]> {
  // Placeholder: En implementación real, esto sumaría monthly_fee_usd + overage_fee
  return [
    {
      stream: 'data_analytics',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'data_benchmarking',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'data_insights',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'data_api',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
  ];
}

/**
 * Obtiene revenue de consulting streams para un periodo
 */
async function getConsultingRevenue(
  periodStart: string,
  periodEnd: string
): Promise<StreamRevenue[]> {
  // Placeholder: En implementación real, esto sumaría agreed_fee_usd de proyectos completados
  return [
    {
      stream: 'consulting_implementation',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'consulting_optimization',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'consulting_esg',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
    {
      stream: 'consulting_training',
      amount_usd: 0,
      period_start: periodStart,
      period_end: periodEnd,
      calculated_at: new Date().toISOString(),
    },
  ];
}

/**
 * Consolidar revenue de todos los streams para un periodo
 */
export async function consolidateRevenueByStream(
  periodStart: string,
  periodEnd: string
): Promise<MultiStreamReport> {
  const [
    subscriptionRevenue,
    performanceRevenue,
    esgRevenue,
    dataRevenue,
    consultingRevenue,
  ] = await Promise.all([
    getSubscriptionRevenue(periodStart, periodEnd),
    getPerformanceRevenue(periodStart, periodEnd),
    getESGRevenue(periodStart, periodEnd),
    getDataAnalyticsRevenue(periodStart, periodEnd),
    getConsultingRevenue(periodStart, periodEnd),
  ]);

  const allStreams = [
    ...subscriptionRevenue,
    ...performanceRevenue,
    esgRevenue,
    ...dataRevenue,
    ...consultingRevenue,
  ];

  const totalRevenue = calculateTotalRevenue(allStreams);
  const mrr = calculateMRRFromStreams(allStreams);
  const arr = calculateARRFromMRR(mrr);

  const report: MultiStreamReport = {
    period_start: periodStart,
    period_end: periodEnd,
    total_revenue_usd: totalRevenue,
    streams: allStreams,
    mrr_usd: mrr,
    arr_usd: arr,
    generated_at: new Date().toISOString(),
  };

  logger.info('[MultiModelRevenueService] Revenue consolidated by stream', {
    periodStart,
    periodEnd,
    totalRevenue,
    mrr,
    arr,
  });

  return MultiStreamReportSchema.parse(report);
}

/**
 * Forecast revenue para un stream específico
 */
export async function forecastRevenueByStream(
  request: ForecastRequest
): Promise<ForecastResult> {
  const validated = ForecastRequestSchema.parse(request);

  // Obtener revenue actual del stream (placeholder)
  const currentMonthlyUSD = 0; // Placeholder - necesitaría implementación real

  const forecastedRevenue = [];
  let forecastedAmount = currentMonthlyUSD;

  for (let month = 1; month <= validated.forecast_months; month++) {
    forecastedAmount = forecastedAmount * (1 + validated.growth_rate_pct / 100);
    forecastedRevenue.push({
      month,
      revenue_usd: forecastedAmount,
    });
  }

  const totalForecastedUSD = forecastedRevenue.reduce((sum, f) => sum + f.revenue_usd, 0);

  const result: ForecastResult = {
    stream: validated.stream,
    current_monthly_usd: currentMonthlyUSD,
    forecast_months: validated.forecast_months,
    growth_rate_pct: validated.growth_rate_pct,
    forecasted_revenue: forecastedRevenue,
    total_forecasted_usd: totalForecastedUSD,
    calculated_at: new Date().toISOString(),
  };

  logger.info('[MultiModelRevenueService] Revenue forecasted', {
    stream: validated.stream,
    forecastMonths: validated.forecast_months,
    growthRate: validated.growth_rate_pct,
    totalForecastedUSD,
  });

  return ForecastResultSchema.parse(result);
}

/**
 * Genera reporte multi-stream completo
 */
export async function generateMultiStreamReport(
  periodStart: string,
  periodEnd: string
): Promise<MultiStreamReport> {
  return consolidateRevenueByStream(periodStart, periodEnd);
}

/**
 * Alerta cuando un stream declina más allá del threshold
 */
export async function alertOnStreamDecline(
  stream: RevenueStream,
  thresholdPct: number = 10
): Promise<DeclineAlert> {
  // Obtener revenue actual y anterior (placeholder)
  const currentRevenueUSD = 0;
  const previousRevenueUSD = 0;

  const declinePct = calculateDeclinePct(currentRevenueUSD, previousRevenueUSD);
  const alertTriggered = detectStreamDecline(currentRevenueUSD, previousRevenueUSD, thresholdPct);

  const alert: DeclineAlert = {
    stream,
    current_revenue_usd: currentRevenueUSD,
    previous_revenue_usd: previousRevenueUSD,
    decline_pct: declinePct,
    threshold_pct: thresholdPct,
    alert_triggered: alertTriggered,
    calculated_at: new Date().toISOString(),
  };

  if (alertTriggered) {
    logger.warn('[MultiModelRevenueService] Stream decline alert triggered', alert);
  }

  return DeclineAlertSchema.parse(alert);
}

// ═══════════════════════════════════════════════════════════════════════════════
// Exports
// ═══════════════════════════════════════════════════════════════════════════════

export default {
  calculateTotalRevenue,
  calculateMRRFromStreams,
  calculateARRFromMRR,
  detectStreamDecline,
  calculateDeclinePct,
  consolidateRevenueByStream,
  forecastRevenueByStream,
  generateMultiStreamReport,
  alertOnStreamDecline,
};

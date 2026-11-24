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
  'consulting_retainer',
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
    .select('amount_usd, subscription_id')
    .in('status', ['approved', 'paid', 'active'])
    .gte('created_at', periodStart)
    .lte('created_at', periodEnd)
    .eq('is_recurring', true);

  if (error) {
    logger.error('[MultiModelRevenueService] Failed to get subscription revenue', error);
    throw new Error(`Failed to get subscription revenue: ${error.message}`);
  }

  // Segmentar por plan_type real: billing_ledger no tiene columna de
  // segmento, pero subscription_id → subscriptions.plan_type sí
  // (family*, enterprise, school). Filas sin suscripción resoluble no se
  // atribuyen a ningún segmento en vez de inflar family.
  const rows = data || [];
  const subIds = [...new Set(rows.map((r) => r.subscription_id).filter(Boolean))] as string[];
  const planBySub = new Map<string, string>();
  if (subIds.length > 0) {
    const { data: subs, error: subsError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, plan_type')
      .in('id', subIds);
    if (subsError) {
      logger.error('[MultiModelRevenueService] Failed to resolve subscription plans', subsError);
      throw new Error(`Failed to resolve subscription plans: ${subsError.message}`);
    }
    for (const s of subs || []) planBySub.set(s.id, s.plan_type);
  }

  let familyRevenue = 0;
  let enterpriseRevenue = 0;
  let schoolRevenue = 0;
  for (const row of rows) {
    const planType = row.subscription_id ? planBySub.get(row.subscription_id) : undefined;
    const amount = row.amount_usd || 0;
    if (planType === 'enterprise') enterpriseRevenue += amount;
    else if (planType === 'school') schoolRevenue += amount;
    else if (planType && planType.startsWith('family')) familyRevenue += amount;
  }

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
  // Suma monthly_fee_usd de suscripciones activas durante el periodo,
  // agrupado por service_type (analytics/benchmarking/insights/api).
  const { data, error } = await supabaseAdmin
    .from('data_analytics_subscriptions')
    .select('service_type, monthly_fee_usd')
    .eq('status', 'active')
    .lte('subscription_start', periodEnd)
    .or(`subscription_end.is.null,subscription_end.gte.${periodStart}`);

  if (error) {
    logger.error('[MultiModelRevenueService] Failed to get data analytics revenue', error);
    throw new Error(`Failed to get data analytics revenue: ${error.message}`);
  }

  const sums: Record<string, number> = { analytics: 0, benchmarking: 0, insights: 0, api: 0 };
  for (const row of data || []) {
    if (row.service_type in sums) sums[row.service_type] += row.monthly_fee_usd || 0;
  }

  const mk = (stream: RevenueStream, amount: number): StreamRevenue => ({
    stream,
    amount_usd: amount,
    period_start: periodStart,
    period_end: periodEnd,
    calculated_at: new Date().toISOString(),
  });

  return [
    mk('data_analytics', sums.analytics ?? 0),
    mk('data_benchmarking', sums.benchmarking ?? 0),
    mk('data_insights', sums.insights ?? 0),
    mk('data_api', sums.api ?? 0),
  ];
}

/**
 * Obtiene revenue de consulting streams para un periodo
 */
async function getConsultingRevenue(
  periodStart: string,
  periodEnd: string
): Promise<StreamRevenue[]> {
  // Suma agreed_fee_usd de proyectos completados en el periodo, agrupado
  // por project_type (implementation/optimization/esg/training/retainer).
  const { data, error } = await supabaseAdmin
    .from('consulting_projects')
    .select('project_type, agreed_fee_usd')
    .eq('status', 'completed')
    .gte('completion_date', periodStart)
    .lte('completion_date', periodEnd);

  if (error) {
    logger.error('[MultiModelRevenueService] Failed to get consulting revenue', error);
    throw new Error(`Failed to get consulting revenue: ${error.message}`);
  }

  const sums: Record<string, number> = {
    implementation: 0,
    optimization: 0,
    esg: 0,
    training: 0,
    retainer: 0,
  };
  for (const row of data || []) {
    if (row.project_type in sums) sums[row.project_type] += row.agreed_fee_usd || 0;
  }

  const mk = (stream: RevenueStream, amount: number): StreamRevenue => ({
    stream,
    amount_usd: amount,
    period_start: periodStart,
    period_end: periodEnd,
    calculated_at: new Date().toISOString(),
  });

  return [
    mk('consulting_implementation', sums.implementation ?? 0),
    mk('consulting_optimization', sums.optimization ?? 0),
    mk('consulting_esg', sums.esg ?? 0),
    mk('consulting_training', sums.training ?? 0),
    mk('consulting_retainer', sums.retainer ?? 0),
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

  // Revenue mensual real del stream: consolidar el mes en curso y buscarlo.
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    .toISOString()
    .slice(0, 10);
  const currentReport = await consolidateRevenueByStream(monthStart, monthEnd);
  const currentMonthlyUSD =
    currentReport.streams.find((s) => s.stream === validated.stream)?.amount_usd ?? 0;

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
  // Revenue real del mes actual vs mes anterior para ese stream.
  const now = new Date();
  const currentStart = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const currentEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    .toISOString()
    .slice(0, 10);
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    .toISOString()
    .slice(0, 10);
  const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0)
    .toISOString()
    .slice(0, 10);

  const [currentReport, prevReport] = await Promise.all([
    consolidateRevenueByStream(currentStart, currentEnd),
    consolidateRevenueByStream(prevStart, prevEnd),
  ]);
  const currentRevenueUSD =
    currentReport.streams.find((s) => s.stream === stream)?.amount_usd ?? 0;
  const previousRevenueUSD =
    prevReport.streams.find((s) => s.stream === stream)?.amount_usd ?? 0;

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

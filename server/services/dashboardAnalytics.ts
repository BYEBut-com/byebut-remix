/**
 * ByeBut Backend - Dashboard Analytics Service
 *
 * Enterprise dashboard analytics para productivity metrics, burnout detection,
 * ESG score tracking, y real-time updates.
 *
 * Servicios:
 *  - Productivity metrics calculation
 *  - Burnout detection algorithms
 *  - ESG score aggregation
 *  - Real-time metrics caching
 */

import { supabaseAdmin } from './supabaseClient.js';
import { redisCache } from './redisCache.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ProductivityMetrics {
  organizationId: string;
  period: string;
  totalScreenTime: number; // minutes
  productiveTime: number; // minutes
  distractedTime: number; // minutes
  productivityScore: number; // 0-100
  trend: 'improving' | 'declining' | 'stable';
  topApps: Array<{ appName: string; time: number; category: string }>;
  peakProductivityHours: string[];
  averageSessionLength: number; // minutes
}

export interface BurnoutMetrics {
  organizationId: string;
  userId?: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  score: number; // 0-100
  factors: {
    excessiveScreenTime: boolean;
    irregularPatterns: boolean;
    nightTimeUsage: boolean;
    weekendOverwork: boolean;
    lackOfBreaks: boolean;
  };
  recommendations: string[];
  alertedAt?: string;
}

export interface ESGMetrics {
  organizationId: string;
  period: string;
  overallScore: number; // 0-100
  environmentalScore: number; // 0-100
  socialScore: number; // 0-100
  governanceScore: number; // 0-100
  carbonSavings: number; // kg CO2
  energySavings: number; // kWh
  digitalWellnessScore: number; // 0-100
  certificationLevel: 'Basic' | 'Silver' | 'Gold' | 'Platinum';
  trend: 'improving' | 'declining' | 'stable';
}

export interface RealTimeMetrics {
  organizationId: string;
  timestamp: string;
  activeUsers: number;
  totalDevices: number;
  averageProductivity: number;
  totalBurnoutAlerts: number;
  currentESGScore: number;
  carbonGeneratedToday: number; // kg CO2
}

// ─── Screen time (esquema canónico) ──────────────────────────────────────────
// screen_time_logs: { user_id uuid, date date, minutes int, app_breakdown jsonb }
// No hay organization_id ni timestamps intradía — el scope por organización
// se resuelve vía organization_members (+ owner de organizations).

interface ScreenTimeRow {
  user_id: string;
  date: string;
  minutes: number | null;
  app_breakdown: Record<string, unknown> | null;
}

interface NormalizedScreenLog {
  date: Date;
  minutes: number;
  appName: string;
  category: string;
}

async function getOrgMemberIds(organizationId: string): Promise<string[]> {
  const [{ data: members, error: membersError }, { data: org }] = await Promise.all([
    supabaseAdmin.from('organization_members').select('user_id').eq('org_id', organizationId),
    supabaseAdmin.from('organizations').select('owner_user_id').eq('id', organizationId).maybeSingle(),
  ]);
  if (membersError) {
    console.error('[DashboardAnalytics] Error fetching org members:', membersError);
    return [];
  }
  const ids = new Set<string>((members || []).map((m: any) => m.user_id));
  if (org?.owner_user_id) ids.add(org.owner_user_id);
  return [...ids];
}

async function fetchScreenTimeRows(
  organizationId: string,
  userId: string | undefined,
  period: 'day' | 'week' | 'month'
): Promise<ScreenTimeRow[]> {
  const startDate = getPeriodStart(period).toISOString().slice(0, 10);
  const endDate = new Date().toISOString().slice(0, 10);

  let query = supabaseAdmin
    .from('screen_time_logs')
    .select('user_id, date, minutes, app_breakdown')
    .gte('date', startDate)
    .lte('date', endDate)
    .order('date', { ascending: true });

  if (userId) {
    query = query.eq('user_id', userId);
  } else {
    const memberIds = await getOrgMemberIds(organizationId);
    if (memberIds.length === 0) return [];
    query = query.in('user_id', memberIds);
  }

  const { data, error } = await query;
  if (error) {
    console.error('[DashboardAnalytics] Error fetching screen time:', error);
    throw error;
  }
  return (data || []) as ScreenTimeRow[];
}

/**
 * Expande filas diarias a logs por app. app_breakdown puede ser
 * {app: minutes} o {app: {minutes, category}} — se aceptan ambas formas.
 */
function expandScreenTimeRows(rows: ScreenTimeRow[]): NormalizedScreenLog[] {
  const logs: NormalizedScreenLog[] = [];
  for (const row of rows) {
    const date = new Date(`${row.date}T00:00:00Z`);
    const total = row.minutes || 0;
    const breakdown = row.app_breakdown;
    const entries =
      breakdown && typeof breakdown === 'object' && !Array.isArray(breakdown)
        ? Object.entries(breakdown)
        : [];

    if (entries.length === 0) {
      logs.push({ date, minutes: total, appName: 'Unknown', category: 'other' });
      continue;
    }

    for (const [appName, value] of entries) {
      let minutes = 0;
      let category = 'other';
      if (typeof value === 'number') {
        minutes = value;
      } else if (value && typeof value === 'object') {
        const v = value as Record<string, unknown>;
        minutes = typeof v.minutes === 'number' ? v.minutes : 0;
        if (typeof v.category === 'string') category = v.category;
      }
      if (minutes > 0) logs.push({ date, minutes, appName, category });
    }
  }
  return logs;
}

// ─── Productivity Metrics ─────────────────────────────────────────────────────

/**
 * Calculate productivity metrics for an organization
 */
export async function calculateProductivityMetrics(
  organizationId: string,
  period: 'day' | 'week' | 'month' = 'week',
  skipTrend = false
): Promise<ProductivityMetrics> {
  const cacheKey = `productivity:${organizationId}:${period}`;

  // Try to get from cache first
  const cached = await redisCache.get<ProductivityMetrics>(cacheKey);
  if (cached) {
    console.log(`[DashboardAnalytics] Cache HIT for productivity metrics: ${cacheKey}`);
    return cached;
  }

  console.log(`[DashboardAnalytics] Cache MISS for productivity metrics: ${cacheKey}`);

  try {
    const rows = await fetchScreenTimeRows(organizationId, undefined, period);
    const logs = expandScreenTimeRows(rows);

    const totalScreenTime = logs.reduce((sum, log) => sum + log.minutes, 0);

    // Calculate productive vs distracted time
    const productiveApps = ['productivity', 'work', 'education', 'development'];
    const distractedApps = ['social', 'entertainment', 'gaming', 'shopping'];

    const productiveTime = logs
      .filter((log) => productiveApps.includes(log.category))
      .reduce((sum, log) => sum + log.minutes, 0);

    const distractedTime = logs
      .filter((log) => distractedApps.includes(log.category))
      .reduce((sum, log) => sum + log.minutes, 0);

    // Calculate productivity score (0-100)
    const productivityScore =
      totalScreenTime > 0 ? Math.round((productiveTime / totalScreenTime) * 100) : 0;

    // Aggregate by app
    const appTimeMap = new Map<string, { time: number; category: string }>();
    logs.forEach((log) => {
      const existing = appTimeMap.get(log.appName) || {
        time: 0,
        category: log.category,
      };
      appTimeMap.set(log.appName, {
        time: existing.time + log.minutes,
        category: existing.category,
      });
    });

    const topApps = Array.from(appTimeMap.entries())
      .map(([appName, data]) => ({ appName, time: data.time, category: data.category }))
      .sort((a, b) => b.time - a.time)
      .slice(0, 10);

    // Con granularidad diaria no se pueden derivar horas pico ni duración de
    // sesión — se devuelven vacíos en vez de valores inventados.
    const peakHours: string[] = [];
    const averageSessionLength = 0;

    // Determine trend (compare with previous period). skipTrend corta la
    // recursión cuando calculateTrend vuelve a llamar a esta función.
    const trend = skipTrend
      ? 'stable'
      : await calculateTrend(organizationId, 'productivity', productivityScore);

    const metrics: ProductivityMetrics = {
      organizationId,
      period,
      totalScreenTime: Math.round(totalScreenTime),
      productiveTime: Math.round(productiveTime),
      distractedTime: Math.round(distractedTime),
      productivityScore,
      trend,
      topApps,
      peakProductivityHours: peakHours,
      averageSessionLength,
    };

    // Cache the result (5 minutes for productivity metrics)
    const ttl = period === 'day' ? 300 : period === 'week' ? 600 : 1800; // 5min, 10min, 30min
    await redisCache.set(cacheKey, metrics, ttl);

    return metrics;
  } catch (error) {
    console.error('[DashboardAnalytics] Error calculating productivity metrics:', error);
    throw error;
  }
}

// ─── Burnout Detection ───────────────────────────────────────────────────────

/**
 * Calculate burnout risk metrics for an organization or user
 */
export async function calculateBurnoutMetrics(
  organizationId: string,
  userId?: string,
  period: 'day' | 'week' | 'month' = 'week'
): Promise<BurnoutMetrics> {
  const cacheKey = `burnout:${organizationId}:${userId || 'org'}:${period}`;

  // Try to get from cache first
  const cached = await redisCache.get<BurnoutMetrics>(cacheKey);
  if (cached) {
    console.log(`[DashboardAnalytics] Cache HIT for burnout metrics: ${cacheKey}`);
    return cached;
  }

  console.log(`[DashboardAnalytics] Cache MISS for burnout metrics: ${cacheKey}`);

  try {
    const rows = await fetchScreenTimeRows(organizationId, userId, period);

    // Con datos diarios solo es derivable el promedio de minutos/día.
    // Los patrones intradía (noche, finde, sesiones continuas) no existen en
    // el esquema canónico — se reportan false en vez de inventar señales.
    const dailyTotals = new Map<string, number>();
    for (const row of rows) {
      dailyTotals.set(row.date, (dailyTotals.get(row.date) || 0) + (row.minutes || 0));
    }
    const dayCount = Math.max(dailyTotals.size, 1);
    const totalMinutes = [...dailyTotals.values()].reduce((a, b) => a + b, 0);
    const totalScreenTime = totalMinutes;
    const avgMinutesPerDay = totalMinutes / dayCount;

    const excessiveScreenTime = avgMinutesPerDay > 480; // > 8 h/día promedio
    const irregularPatterns = false;
    const nightTimeUsage = false;
    const weekendOverwork = false;
    const lackOfBreaks = false;

    // Calculate burnout score (0-100, higher = higher risk)
    const score = calculateBurnoutScore({
      excessiveScreenTime,
      irregularPatterns,
      nightTimeUsage,
      weekendOverwork,
      lackOfBreaks,
    });

    // Determine risk level
    const riskLevel =
      score >= 75 ? 'critical' : score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low';

    // Generate recommendations
    const recommendations = generateBurnoutRecommendations({
      excessiveScreenTime,
      irregularPatterns,
      nightTimeUsage,
      weekendOverwork,
      lackOfBreaks,
    });

    const metrics: BurnoutMetrics = {
      organizationId,
      userId,
      riskLevel,
      score,
      factors: {
        excessiveScreenTime,
        irregularPatterns,
        nightTimeUsage,
        weekendOverwork,
        lackOfBreaks,
      },
      recommendations,
    };

    // Cache the result (10 minutes for burnout metrics)
    const ttl = period === 'day' ? 600 : period === 'week' ? 1200 : 3600; // 10min, 20min, 1hour
    await redisCache.set(cacheKey, metrics, ttl);

    return metrics;
  } catch (error) {
    console.error('[DashboardAnalytics] Error calculating burnout metrics:', error);
    throw error;
  }
}

// ─── ESG Score Tracking ───────────────────────────────────────────────────────

/**
 * Calculate ESG metrics for an organization
 */
export async function calculateESGMetrics(
  organizationId: string,
  period: 'day' | 'week' | 'month' = 'month',
  skipTrend = false
): Promise<ESGMetrics> {
  const cacheKey = `esg:${organizationId}:${period}`;

  // Try to get from cache first
  const cached = await redisCache.get<ESGMetrics>(cacheKey);
  if (cached) {
    console.log(`[DashboardAnalytics] Cache HIT for ESG metrics: ${cacheKey}`);
    return cached;
  }

  console.log(`[DashboardAnalytics] Cache MISS for ESG metrics: ${cacheKey}`);

  try {
    const periodStart = getPeriodStart(period);

    // Columnas reales de esg_reports: org_id, period_start, period_end,
    // total_co2_kg, carbon_credits_generated, report_json, generated_at.
    // Los scores E/S/G viven dentro de report_json (si el generador los
    // incluye); sin reporte no hay score — 0 honesto, no 70 inventado.
    const { data: esgReport, error: esgError } = await supabaseAdmin
      .from('esg_reports')
      .select('total_co2_kg, carbon_credits_generated, report_json, period_end')
      .eq('org_id', organizationId)
      .gte('period_end', periodStart.toISOString().slice(0, 10))
      .order('period_end', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (esgError) {
      console.error('[DashboardAnalytics] Error fetching ESG report:', esgError);
      throw esgError;
    }

    const reportJson = (esgReport?.report_json ?? {}) as Record<string, any>;
    const scores = (reportJson.scores ?? reportJson.esg_scores ?? {}) as Record<string, any>;
    const pick = (v: unknown): number => (typeof v === 'number' ? v : 0);
    const environmentalScore = pick(scores.environmental ?? scores.environment);
    const socialScore = pick(scores.social ?? scores.s);
    const governanceScore = pick(scores.governance ?? scores.g);
    const overallScore =
      pick(scores.overall) ||
      (esgReport
        ? Math.round((environmentalScore + socialScore + governanceScore) / 3)
        : 0);

    // CO2 real reportado en el período; energySavings no tiene fuente → 0.
    const carbonSavings = pick(esgReport?.total_co2_kg);
    const energySavings = 0;

    // Calculate digital wellness score
    const digitalWellnessScore = await calculateDigitalWellnessScore(organizationId, period);

    // Determine certification level
    const certificationLevel =
      overallScore >= 90
        ? 'Platinum'
        : overallScore >= 75
          ? 'Gold'
          : overallScore >= 60
            ? 'Silver'
            : 'Basic';

    // Determine trend
    const trend = skipTrend
      ? 'stable'
      : await calculateTrend(organizationId, 'esg', overallScore);

    const metrics: ESGMetrics = {
      organizationId,
      period,
      overallScore,
      environmentalScore,
      socialScore,
      governanceScore,
      carbonSavings: Math.round(carbonSavings * 100) / 100,
      energySavings: Math.round(energySavings * 100) / 100,
      digitalWellnessScore,
      certificationLevel,
      trend,
    };

    // Cache the result (1 hour for ESG metrics)
    const ttl = period === 'day' ? 1800 : period === 'week' ? 3600 : 7200; // 30min, 1hour, 2hours
    await redisCache.set(cacheKey, metrics, ttl);

    return metrics;
  } catch (error) {
    console.error('[DashboardAnalytics] Error calculating ESG metrics:', error);
    throw error;
  }
}

// ─── Real-Time Metrics ────────────────────────────────────────────────────────

/**
 * Get real-time metrics for an organization dashboard
 */
export async function getRealTimeMetrics(organizationId: string): Promise<RealTimeMetrics> {
  const cacheKey = `realtime:${organizationId}`;

  // Real-time metrics have very short TTL (30 seconds)
  const cached = await redisCache.get<RealTimeMetrics>(cacheKey);
  if (cached) {
    console.log(`[DashboardAnalytics] Cache HIT for real-time metrics: ${cacheKey}`);
    return cached;
  }

  console.log(`[DashboardAnalytics] Cache MISS for real-time metrics: ${cacheKey}`);

  try {
    // Get active users count
    const { count: activeUsers } = await supabaseAdmin
      .from('organization_members')
      .select('*', { count: 'exact', head: true })
      .eq('org_id', organizationId);

    // Get total devices
    const { count: totalDevices } = await supabaseAdmin
      .from('devices_unified')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId);

    // Get current productivity score
    const productivityMetrics = await calculateProductivityMetrics(organizationId, 'day');

    // No existe tabla de alertas de burnout persistidas — los métricos se
    // calculan on-demand. 0 es el valor real, no un estimado.
    const totalBurnoutAlerts = 0;

    // Get current ESG score
    const esgMetrics = await calculateESGMetrics(organizationId, 'day');

    // carbon_metrics no existe; no hay fuente org-scoped de CO2 diario.
    const carbonGeneratedToday = 0;

    const metrics: RealTimeMetrics = {
      organizationId,
      timestamp: new Date().toISOString(),
      activeUsers: activeUsers || 0,
      totalDevices: totalDevices || 0,
      averageProductivity: productivityMetrics.productivityScore,
      totalBurnoutAlerts: totalBurnoutAlerts || 0,
      currentESGScore: esgMetrics.overallScore,
      carbonGeneratedToday,
    };

    // Cache the result (30 seconds for real-time metrics)
    await redisCache.set(cacheKey, metrics, 30);

    return metrics;
  } catch (error) {
    console.error('[DashboardAnalytics] Error getting real-time metrics:', error);
    throw error;
  }
}

// ─── Helper Functions ────────────────────────────────────────────────────────

function getPeriodStart(period: 'day' | 'week' | 'month'): Date {
  const now = new Date();
  switch (period) {
    case 'day':
      return new Date(now.setHours(0, 0, 0, 0));
    case 'week':
      return new Date(now.setDate(now.getDate() - 7));
    case 'month':
      return new Date(now.setMonth(now.getMonth() - 1));
    default:
      return new Date(now.setHours(0, 0, 0, 0));
  }
}

async function calculateTrend(
  organizationId: string,
  metricType: 'productivity' | 'esg',
  currentValue: number
): Promise<'improving' | 'declining' | 'stable'> {
  try {
    // Get previous period value
    const previousPeriodStart = getPeriodStart('week');
    const periodBeforeStart = new Date(
      previousPeriodStart.setDate(previousPeriodStart.getDate() - 7)
    );

    let previousValue: number;

    if (metricType === 'productivity') {
      const previousMetrics = await calculateProductivityMetrics(
        organizationId,
        'week',
        true
      );
      previousValue = previousMetrics.productivityScore;
    } else {
      const previousMetrics = await calculateESGMetrics(organizationId, 'week', true);
      previousValue = previousMetrics.overallScore;
    }

    const diff = currentValue - previousValue;
    if (diff > 5) return 'improving';
    if (diff < -5) return 'declining';
    return 'stable';
  } catch (error) {
    console.error('[DashboardAnalytics] Error calculating trend:', error);
    return 'stable';
  }
}

function calculateBurnoutScore(factors: {
  excessiveScreenTime: boolean;
  irregularPatterns: boolean;
  nightTimeUsage: boolean;
  weekendOverwork: boolean;
  lackOfBreaks: boolean;
}): number {
  let score = 0;
  if (factors.excessiveScreenTime) score += 20;
  if (factors.irregularPatterns) score += 15;
  if (factors.nightTimeUsage) score += 20;
  if (factors.weekendOverwork) score += 20;
  if (factors.lackOfBreaks) score += 25;
  return score;
}

function generateBurnoutRecommendations(factors: {
  excessiveScreenTime: boolean;
  irregularPatterns: boolean;
  nightTimeUsage: boolean;
  weekendOverwork: boolean;
  lackOfBreaks: boolean;
}): string[] {
  const recommendations: string[] = [];

  if (factors.excessiveScreenTime) {
    recommendations.push('Consider setting daily screen time limits');
  }
  if (factors.irregularPatterns) {
    recommendations.push('Try to maintain a consistent work schedule');
  }
  if (factors.nightTimeUsage) {
    recommendations.push('Avoid screen time before bed for better sleep');
  }
  if (factors.weekendOverwork) {
    recommendations.push('Take time off on weekends to recharge');
  }
  if (factors.lackOfBreaks) {
    recommendations.push('Take regular breaks every hour (pomodoro technique)');
  }

  if (recommendations.length === 0) {
    recommendations.push('Your digital wellness habits look good! Keep it up.');
  }

  return recommendations;
}

async function calculateDigitalWellnessScore(
  organizationId: string,
  period: 'day' | 'week' | 'month'
): Promise<number> {
  try {
    const productivityMetrics = await calculateProductivityMetrics(organizationId, period);
    return productivityMetrics.productivityScore;
  } catch (error) {
    console.error('[DashboardAnalytics] Error calculating digital wellness score:', error);
    return 70; // Default score
  }
}

// ─── Cache Invalidation ────────────────────────────────────────────────────────

/**
 * Invalidate cache for an organization when new data is added
 */
export async function invalidateOrganizationCache(organizationId: string): Promise<void> {
  try {
    const patterns = [
      `productivity:${organizationId}:*`,
      `burnout:${organizationId}:*`,
      `esg:${organizationId}:*`,
      `realtime:${organizationId}`,
    ];

    for (const pattern of patterns) {
      await redisCache.invalidate(pattern);
    }

    console.log(`[DashboardAnalytics] Cache invalidated for organization: ${organizationId}`);
  } catch (error) {
    console.error('[DashboardAnalytics] Error invalidating cache:', error);
  }
}

/**
 * Invalidate cache for a specific user when their data is updated
 */
export async function invalidateUserCache(organizationId: string, userId: string): Promise<void> {
  try {
    const patterns = [`burnout:${organizationId}:${userId}:*`];

    for (const pattern of patterns) {
      await redisCache.invalidate(pattern);
    }

    // Also invalidate org-level cache since user data affects it
    await invalidateOrganizationCache(organizationId);
  } catch (error) {
    console.error('[DashboardAnalytics] Error invalidating user cache:', error);
  }
}

export default {
  calculateProductivityMetrics,
  calculateBurnoutMetrics,
  calculateESGMetrics,
  getRealTimeMetrics,
  invalidateOrganizationCache,
  invalidateUserCache,
};

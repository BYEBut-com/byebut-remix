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

// ─── Productivity Metrics ─────────────────────────────────────────────────────

/**
 * Calculate productivity metrics for an organization
 */
export async function calculateProductivityMetrics(
  organizationId: string,
  period: 'day' | 'week' | 'month' = 'week'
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
    // Get screen time data for the period
    const periodStart = getPeriodStart(period);

    const { data: screenTimeData, error } = await supabaseAdmin
      .from('screen_time_logs')
      .select('duration, app_name, app_category, timestamp, user_id')
      .gte('timestamp', periodStart.toISOString())
      .lte('timestamp', new Date().toISOString())
      .order('timestamp', { ascending: true });

    if (error) {
      console.error('[DashboardAnalytics] Error fetching screen time:', error);
      throw error;
    }

    const logs = screenTimeData || [];
    const totalScreenTime = logs.reduce((sum, log) => sum + (log.duration || 0), 0);

    // Calculate productive vs distracted time
    const productiveApps = ['productivity', 'work', 'education', 'development'];
    const distractedApps = ['social', 'entertainment', 'gaming', 'shopping'];

    const productiveTime = logs
      .filter((log) => productiveApps.includes(log.app_category || ''))
      .reduce((sum, log) => sum + (log.duration || 0), 0);

    const distractedTime = logs
      .filter((log) => distractedApps.includes(log.app_category || ''))
      .reduce((sum, log) => sum + (log.duration || 0), 0);

    // Calculate productivity score (0-100)
    const productivityScore =
      totalScreenTime > 0 ? Math.round((productiveTime / totalScreenTime) * 100) : 0;

    // Aggregate by app
    const appTimeMap = new Map<string, { time: number; category: string }>();
    logs.forEach((log) => {
      const appName = log.app_name || 'Unknown';
      const existing = appTimeMap.get(appName) || {
        time: 0,
        category: log.app_category || 'other',
      };
      appTimeMap.set(appName, {
        time: existing.time + (log.duration || 0),
        category: existing.category,
      });
    });

    const topApps = Array.from(appTimeMap.entries())
      .map(([appName, data]) => ({ appName, time: data.time, category: data.category }))
      .sort((a, b) => b.time - a.time)
      .slice(0, 10);

    // Calculate peak productivity hours
    const hourlyData = new Map<number, number>();
    logs.forEach((log) => {
      const hour = new Date(log.timestamp).getHours();
      const existing = hourlyData.get(hour) || 0;
      hourlyData.set(hour, existing + (log.duration || 0));
    });

    const peakHours = Array.from(hourlyData.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([hour]) => `${hour}:00`);

    // Calculate average session length
    const sessions = groupLogsIntoSessions(logs);
    const averageSessionLength =
      sessions.length > 0
        ? Math.round(sessions.reduce((sum, s) => sum + s.duration, 0) / sessions.length)
        : 0;

    // Determine trend (compare with previous period)
    const trend = await calculateTrend(organizationId, 'productivity', productivityScore);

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
    const periodStart = getPeriodStart(period);

    // Get screen time data
    const { data: screenTimeData, error } = await supabaseAdmin
      .from('screen_time_logs')
      .select('duration, timestamp, user_id')
      .gte('timestamp', periodStart.toISOString())
      .lte('timestamp', new Date().toISOString())
      .eq(userId ? 'user_id' : 'organization_id', userId || organizationId)
      .order('timestamp', { ascending: true });

    if (error) {
      console.error('[DashboardAnalytics] Error fetching screen time for burnout:', error);
      throw error;
    }

    const logs = screenTimeData || [];
    const totalScreenTime = logs.reduce((sum, log) => sum + (log.duration || 0), 0);

    // Analyze patterns
    const excessiveScreenTime = totalScreenTime > 480; // > 8 hours/day avg
    const irregularPatterns = analyzeIrregularPatterns(logs);
    const nightTimeUsage = analyzeNightTimeUsage(logs);
    const weekendOverwork = analyzeWeekendOverwork(logs);
    const lackOfBreaks = analyzeLackOfBreaks(logs);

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
  period: 'day' | 'week' | 'month' = 'month'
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

    // Get carbon metrics
    const { data: carbonData, error: carbonError } = await supabaseAdmin
      .from('carbon_metrics')
      .select('*')
      .gte('date', periodStart.toISOString().split('T')[0])
      .lte('date', new Date().toISOString().split('T')[0])
      .eq('org_id', organizationId)
      .order('date', { ascending: true });

    if (carbonError) {
      console.error('[DashboardAnalytics] Error fetching carbon metrics:', carbonError);
      throw carbonError;
    }

    const carbonMetrics = carbonData || [];
    const carbonSavings = carbonMetrics.reduce((sum, m) => sum + (m.carbon_savings_kg || 0), 0);
    const energySavings = carbonMetrics.reduce((sum, m) => sum + (m.energy_savings_kwh || 0), 0);

    // Get ESG report if exists
    const { data: esgReport, error: esgError } = await supabaseAdmin
      .from('esg_reports')
      .select('*')
      .eq('org_id', organizationId)
      .gte('period_start', periodStart.toISOString())
      .order('period_start', { ascending: false })
      .limit(1)
      .single();

    const environmentalScore = esgReport?.environmental_score || 70;
    const socialScore = esgReport?.social_score || 70;
    const governanceScore = esgReport?.governance_score || 70;
    const overallScore = Math.round((environmentalScore + socialScore + governanceScore) / 3);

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
    const trend = await calculateTrend(organizationId, 'esg', overallScore);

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

    // Get burnout alerts count
    const { count: totalBurnoutAlerts } = await supabaseAdmin
      .from('burnout_alerts')
      .select('*', { count: 'exact', head: true })
      .eq('org_id', organizationId)
      .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

    // Get current ESG score
    const esgMetrics = await calculateESGMetrics(organizationId, 'day');

    // Get carbon generated today
    const { data: carbonToday } = await supabaseAdmin
      .from('carbon_metrics')
      .select('carbon_generated_kg')
      .eq('org_id', organizationId)
      .eq('date', new Date().toISOString().split('T')[0])
      .single();

    const metrics: RealTimeMetrics = {
      organizationId,
      timestamp: new Date().toISOString(),
      activeUsers: activeUsers || 0,
      totalDevices: totalDevices || 0,
      averageProductivity: productivityMetrics.productivityScore,
      totalBurnoutAlerts: totalBurnoutAlerts || 0,
      currentESGScore: esgMetrics.overallScore,
      carbonGeneratedToday: carbonToday?.carbon_generated_kg || 0,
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

function groupLogsIntoSessions(logs: any[]): Array<{ start: Date; end: Date; duration: number }> {
  const sessions: Array<{ start: Date; end: Date; duration: number }> = [];
  let currentSession: { start: Date; end: Date; duration: number } | null = null;
  const SESSION_GAP = 30 * 60 * 1000; // 30 minutes gap ends a session

  logs.forEach((log) => {
    const timestamp = new Date(log.timestamp);

    if (!currentSession) {
      currentSession = { start: timestamp, end: timestamp, duration: log.duration || 0 };
    } else if (timestamp.getTime() - currentSession.end.getTime() > SESSION_GAP) {
      sessions.push(currentSession);
      currentSession = { start: timestamp, end: timestamp, duration: log.duration || 0 };
    } else {
      currentSession.end = timestamp;
      currentSession.duration += log.duration || 0;
    }
  });

  if (currentSession) {
    sessions.push(currentSession);
  }

  return sessions;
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
      const previousMetrics = await calculateProductivityMetrics(organizationId, 'week');
      previousValue = previousMetrics.productivityScore;
    } else {
      const previousMetrics = await calculateESGMetrics(organizationId, 'week');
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

function analyzeIrregularPatterns(logs: any[]): boolean {
  // Check for irregular time patterns (e.g., work at 3 AM)
  const nightLogs = logs.filter((log) => {
    const hour = new Date(log.timestamp).getHours();
    return hour >= 0 && hour < 5;
  });
  return nightLogs.length > logs.length * 0.1; // >10% at odd hours
}

function analyzeNightTimeUsage(logs: any[]): boolean {
  // Check for usage between 10 PM and 6 AM
  const nightLogs = logs.filter((log) => {
    const hour = new Date(log.timestamp).getHours();
    return hour >= 22 || hour < 6;
  });
  return nightLogs.length > logs.length * 0.2; // >20% at night
}

function analyzeWeekendOverwork(logs: any[]): boolean {
  // Check for excessive weekend work
  const weekendLogs = logs.filter((log) => {
    const day = new Date(log.timestamp).getDay();
    return day === 0 || day === 6; // Saturday or Sunday
  });
  const weekendMinutes = weekendLogs.reduce((sum, log) => sum + (log.duration || 0), 0);
  return weekendMinutes > 300; // >5 hours on weekend
}

function analyzeLackOfBreaks(logs: any[]): boolean {
  // Check for long continuous sessions without breaks
  const sessions = groupLogsIntoSessions(logs);
  const longSessions = sessions.filter((s) => s.duration > 120); // >2 hours continuous
  return longSessions.length > sessions.length * 0.3; // >30% long sessions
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

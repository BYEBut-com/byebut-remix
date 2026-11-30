/**
 * Upsell Service - Contextual Upsell Management
 *
 * Purpose:
 * - Detect upsell triggers based on user behavior and usage patterns
 * - Manage upsell campaigns and offers
 * - Track user interactions with upsells
 * - Provide analytics on upsell performance
 *
 * Requirements: FASE 3 - Increase ARPU through contextual upsells
 */

import { supabaseAdmin } from './supabaseClient.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface UpsellTrigger {
  id: string;
  name: string;
  description: string;
  type: 'usage_limit' | 'feature_access' | 'time_based' | 'behavioral';
  condition: string; // SQL-like condition or function reference
  priority: number; // 1-10, higher = more important
  enabled: boolean;
}

export interface UpsellCampaign {
  id: string;
  name: string;
  description: string;
  triggerId: string;
  targetPlan: 'family' | 'enterprise' | 'government' | 'hospital';
  offerType: 'discount' | 'trial_extension' | 'feature_unlock' | 'bundle';
  offerValue: number; // percentage, days, etc.
  message: string;
  ctaText: string;
  dismissible: boolean;
  priority: number;
  enabled: boolean;
  startDate: string;
  endDate?: string;
  conditions?: Record<string, unknown>;
}

export interface UpsellInteraction {
  id: string;
  userId: string;
  campaignId: string;
  action: 'shown' | 'dismissed' | 'clicked' | 'converted' | 'ignored';
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface UpsellOpportunity {
  userId: string;
  currentPlan: string;
  triggerId: string;
  campaignId: string;
  urgency: 'low' | 'medium' | 'high';
  reason: string;
  recommendedAction: string;
  expectedValue: number; // Expected revenue increase
}

// ─── Trigger Definitions ─────────────────────────────────────────────────────

const DEFAULT_TRIGGERS: UpsellTrigger[] = [
  {
    id: 'device_limit_reached',
    name: 'Device Limit Reached',
    description: 'User has reached or exceeded their device limit',
    type: 'usage_limit',
    condition: 'device_count >= max_devices',
    priority: 8,
    enabled: true,
  },
  {
    id: 'screen_time_spike',
    name: 'Screen Time Spike',
    description: 'Significant increase in screen time usage',
    type: 'behavioral',
    condition: 'screen_time_avg > screen_time_limit * 0.8',
    priority: 6,
    enabled: true,
  },
  {
    id: 'feature_access_attempt',
    name: 'Premium Feature Access Attempt',
    description: 'User tried to access premium features',
    type: 'feature_access',
    condition: 'premium_feature_access_count > 3',
    priority: 9,
    enabled: true,
  },
  {
    id: 'trial_ending_soon',
    name: 'Trial Ending Soon',
    description: 'User trial is ending within 3 days',
    type: 'time_based',
    condition: 'trial_end_date <= NOW() + INTERVAL 3 days',
    priority: 7,
    enabled: true,
  },
  {
    id: 'high_engagement_free_user',
    name: 'High Engagement Free User',
    description: 'Free user with high daily engagement',
    type: 'behavioral',
    condition: 'daily_active_minutes > 60 AND plan = free',
    priority: 5,
    enabled: true,
  },
  {
    id: 'family_size_increase',
    name: 'Family Size Increase',
    description: 'User added more family members than current plan supports',
    type: 'usage_limit',
    condition: 'family_member_count > plan_max_members',
    priority: 8,
    enabled: true,
  },
];

// ─── Campaign Definitions ───────────────────────────────────────────────────

const DEFAULT_CAMPAIGNS: UpsellCampaign[] = [
  {
    id: 'device_limit_upgrade',
    name: 'Device Limit Upgrade',
    description: 'Upgrade to add more devices',
    triggerId: 'device_limit_reached',
    targetPlan: 'family',
    offerType: 'discount',
    offerValue: 20, // 20% discount
    message:
      '¡Has alcanzado tu límite de dispositivos! Actualiza tu plan para agregar más dispositivos y proteger a toda tu familia.',
    ctaText: 'Ver Planes Familiares',
    dismissible: true,
    priority: 8,
    enabled: true,
    startDate: new Date().toISOString(),
  },
  {
    id: 'premium_feature_unlock',
    name: 'Premium Feature Unlock',
    description: 'Unlock premium features with upgrade',
    triggerId: 'feature_access_attempt',
    targetPlan: 'enterprise',
    offerType: 'feature_unlock',
    offerValue: 0, // Feature unlock
    message:
      '¡Desbloquea funciones avanzadas de monitoreo y control! Actualiza a Enterprise para acceder a todas las características premium.',
    ctaText: 'Desbloquear Funciones Premium',
    dismissible: false,
    priority: 9,
    enabled: true,
    startDate: new Date().toISOString(),
  },
  {
    id: 'trial_conversion_offer',
    name: 'Trial Conversion Offer',
    description: 'Special offer for trial users',
    triggerId: 'trial_ending_soon',
    targetPlan: 'family',
    offerType: 'discount',
    offerValue: 30, // 30% discount
    message:
      '¡Tu prueba está por terminar! Obtén un 30% de descuento en tu primer mes si actualizas hoy.',
    ctaText: 'Actualizar con Descuento',
    dismissible: true,
    priority: 7,
    enabled: true,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days
  },
  {
    id: 'high_engagement_upgrade',
    name: 'High Engagement Upgrade',
    description: 'Upgrade offer for highly engaged free users',
    triggerId: 'high_engagement_free_user',
    targetPlan: 'family',
    offerType: 'trial_extension',
    offerValue: 7, // 7 days trial
    message:
      '¡Vemos que disfrutas ByeBut! Prueba我们的 plan Familiar gratis por 7 días para desbloquear más funciones.',
    ctaText: 'Probar Gratis 7 Días',
    dismissible: true,
    priority: 5,
    enabled: true,
    startDate: new Date().toISOString(),
  },
];

// ─── Upsell Detection ───────────────────────────────────────────────────────

/**
 * Check if user has upsell opportunities based on their current state
 */
export async function detectUpsellOpportunities(userId: string): Promise<UpsellOpportunity[]> {
  try {
    // Get user current plan and usage data
    const { data: userData, error: userError } = await supabaseAdmin
      .from('profiles')
      .select('*, subscriptions(*)')
      .eq('id', userId)
      .single();

    if (userError || !userData) {
      console.error('[Upsell] Error fetching user data:', userError);
      return [];
    }

    const currentPlan = userData.subscriptions?.[0]?.plan_type || 'free';
    const opportunities: UpsellOpportunity[] = [];

    // Check each trigger
    for (const trigger of DEFAULT_TRIGGERS) {
      if (!trigger.enabled) continue;

      const triggerResult = await evaluateTrigger(userId, trigger, userData);

      if (triggerResult.triggered) {
        // Find matching campaign
        const campaign = DEFAULT_CAMPAIGNS.find((c) => c.triggerId === trigger.id && c.enabled);

        if (campaign) {
          opportunities.push({
            userId,
            currentPlan,
            triggerId: trigger.id,
            campaignId: campaign.id,
            urgency: calculateUrgency(trigger.priority, triggerResult.context),
            reason: triggerResult.reason,
            recommendedAction: campaign.ctaText,
            expectedValue: calculateExpectedValue(campaign, currentPlan),
          });
        }
      }
    }

    // Sort by priority and urgency
    opportunities.sort((a, b) => {
      const priorityDiff = b.urgency === 'high' ? 1 : a.urgency === 'high' ? -1 : 0;
      return priorityDiff;
    });

    return opportunities.slice(0, 3); // Return top 3 opportunities
  } catch (error) {
    console.error('[Upsell] Error detecting opportunities:', error);
    return [];
  }
}

/**
 * Evaluate if a trigger condition is met for a user
 */
async function evaluateTrigger(
  userId: string,
  trigger: UpsellTrigger,
  userData: any
): Promise<{ triggered: boolean; reason: string; context: Record<string, unknown> }> {
  // This is a simplified evaluation. In production, you would:
  // 1. Parse the condition string
  // 2. Execute it with user data
  // 3. Return detailed context

  const context: Record<string, unknown> = { userId, ...userData };

  switch (trigger.id) {
    case 'device_limit_reached':
      const deviceCount = await getUserDeviceCount(userId);
      const maxDevices = userData.subscriptions?.[0]?.max_devices || 3;
      const triggered = deviceCount >= maxDevices;
      return {
        triggered,
        reason: triggered ? `Has ${deviceCount} dispositivos, tu plan permite ${maxDevices}` : '',
        context: { deviceCount, maxDevices },
      };

    case 'trial_ending_soon':
      const trialEnd = userData.subscriptions?.[0]?.current_period_ends_at;
      if (!trialEnd) return { triggered: false, reason: '', context };

      const daysUntilEnd = Math.ceil(
        (new Date(trialEnd).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );
      const trialTriggered = daysUntilEnd <= 3 && daysUntilEnd > 0;
      return {
        triggered: trialTriggered,
        reason: trialTriggered ? `Tu prueba termina en ${daysUntilEnd} días` : '',
        context: { daysUntilEnd, trialEnd },
      };

    case 'high_engagement_free_user': {
      const plan = userData.subscriptions?.[0]?.plan_type || 'free';
      // Engagement real: promedio de minutos diarios de screen_time_logs
      // en los últimos 14 días (misma fuente que dashboardAnalytics/usageLimits).
      const engagement = await getUserEngagementMetrics(userId);
      const engagementScore = Math.min(100, Math.round(engagement.avgDailyMinutes));
      const engagementTriggered = plan === 'free' && engagement.avgDailyMinutes > 60;
      return {
        triggered: engagementTriggered,
        reason: engagementTriggered
          ? `Promedio de ${Math.round(engagement.avgDailyMinutes)} min/día de uso en los últimos ${ENGAGEMENT_WINDOW_DAYS} días`
          : '',
        context: {
          plan,
          engagementScore,
          avgDailyMinutes: engagement.avgDailyMinutes,
          daysWithData: engagement.daysWithData,
          simulated: false,
          engagementSource: 'screen_time_logs',
        },
      };
    }

    default:
      // For other triggers, return false for now
      return { triggered: false, reason: '', context };
  }
}

const ENGAGEMENT_WINDOW_DAYS = 14;

/**
 * Get user's real engagement metrics from screen_time_logs.
 * Returns average daily minutes over the last ENGAGEMENT_WINDOW_DAYS days.
 * On error or missing table, returns zeros (trigger simply won't fire —
 * nunca inventa engagement).
 */
async function getUserEngagementMetrics(
  userId: string
): Promise<{ avgDailyMinutes: number; daysWithData: number }> {
  try {
    const since = new Date(Date.now() - ENGAGEMENT_WINDOW_DAYS * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    const { data, error } = await supabaseAdmin
      .from('screen_time_logs')
      .select('date, minutes')
      .eq('user_id', userId)
      .gte('date', since);

    if (error || !data || data.length === 0) {
      return { avgDailyMinutes: 0, daysWithData: 0 };
    }

    const minutesByDay = new Map<string, number>();
    for (const row of data as { date: string; minutes: number | null }[]) {
      minutesByDay.set(row.date, (minutesByDay.get(row.date) ?? 0) + (row.minutes || 0));
    }

    const totalMinutes = [...minutesByDay.values()].reduce((sum, m) => sum + m, 0);
    return {
      avgDailyMinutes: totalMinutes / ENGAGEMENT_WINDOW_DAYS,
      daysWithData: minutesByDay.size,
    };
  } catch (error) {
    console.error('[Upsell] Error getting engagement metrics:', error);
    return { avgDailyMinutes: 0, daysWithData: 0 };
  }
}

/**
 * Get user's device count
 */
async function getUserDeviceCount(userId: string): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('id')
      .eq('owner_id', userId);

    if (error) return 0;
    return data?.length || 0;
  } catch (error) {
    console.error('[Upsell] Error getting device count:', error);
    return 0;
  }
}

/**
 * Calculate urgency level based on trigger priority and context
 */
function calculateUrgency(
  priority: number,
  context: Record<string, unknown>
): 'low' | 'medium' | 'high' {
  if (priority >= 8) return 'high';
  if (priority >= 5) return 'medium';
  return 'low';
}

/**
 * Calculate expected revenue value from upsell
 */
function calculateExpectedValue(campaign: UpsellCampaign, currentPlan: string): number {
  // Simplified calculation - in production, use real pricing data
  const planValues: Record<string, number> = {
    free: 0,
    family: 10,
    enterprise: 50,
    government: 100,
    hospital: 75,
  };

  const currentValue = planValues[currentPlan] || 0;
  const targetValue = planValues[campaign.targetPlan] || 0;

  if (campaign.offerType === 'discount') {
    return (targetValue - currentValue) * (1 - campaign.offerValue / 100);
  }

  return targetValue - currentValue;
}

// ─── Campaign Management ─────────────────────────────────────────────────────

/**
 * Get active campaign for a trigger
 */
export function getCampaignForTrigger(triggerId: string): UpsellCampaign | null {
  return DEFAULT_CAMPAIGNS.find((c) => c.triggerId === triggerId && c.enabled) || null;
}

/**
 * Get all active campaigns
 */
export function getActiveCampaigns(): UpsellCampaign[] {
  const now = new Date();
  return DEFAULT_CAMPAIGNS.filter((campaign) => {
    if (!campaign.enabled) return false;

    const startDate = new Date(campaign.startDate);
    if (startDate > now) return false;

    if (campaign.endDate) {
      const endDate = new Date(campaign.endDate);
      if (endDate < now) return false;
    }

    return true;
  });
}

// ─── Interaction Tracking ────────────────────────────────────────────────────

/**
 * Track user interaction with upsell
 */
export async function trackUpsellInteraction(
  userId: string,
  campaignId: string,
  action: UpsellInteraction['action'],
  metadata?: Record<string, unknown>
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabaseAdmin.from('upsell_interactions').insert({
      user_id: userId,
      campaign_id: campaignId,
      action,
      metadata,
      created_at: new Date().toISOString(),
    });

    if (error) {
      console.error('[Upsell] Error tracking interaction:', error);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error: any) {
    console.error('[Upsell] Error tracking interaction:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Get user's upsell interaction history
 */
export async function getUserUpsellHistory(
  userId: string,
  limit: number = 10
): Promise<UpsellInteraction[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from('upsell_interactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[Upsell] Error fetching user history:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('[Upsell] Error fetching user history:', error);
    return [];
  }
}

/**
 * Check if user should see upsell (frequency capping)
 */
export async function shouldShowUpsell(
  userId: string,
  campaignId: string
): Promise<{ show: boolean; reason?: string }> {
  // Check if user has already converted
  const history = await getUserUpsellHistory(userId, 20);
  const hasConverted = history.some((h) => h.campaignId === campaignId && h.action === 'converted');

  if (hasConverted) {
    return { show: false, reason: 'User already converted' };
  }

  // Check if user has dismissed recently (within 7 days)
  const recentDismissal = history.find(
    (h) =>
      h.campaignId === campaignId &&
      h.action === 'dismissed' &&
      new Date(h.createdAt) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  );

  if (recentDismissal) {
    return { show: false, reason: 'Recently dismissed' };
  }

  // Check if user has seen this upsell too many times (max 3 times)
  const showCount = history.filter(
    (h) => h.campaignId === campaignId && h.action === 'shown'
  ).length;

  if (showCount >= 3) {
    return { show: false, reason: 'Maximum views reached' };
  }

  return { show: true };
}

// ─── Analytics ─────────────────────────────────────────────────────────────

/**
 * Get upsell campaign performance metrics
 */
export async function getCampaignMetrics(campaignId: string): Promise<{
  shown: number;
  clicked: number;
  converted: number;
  dismissed: number;
  conversionRate: number;
  clickRate: number;
}> {
  try {
    const { data, error } = await supabaseAdmin
      .from('upsell_interactions')
      .select('*')
      .eq('campaign_id', campaignId);

    if (error || !data) {
      return {
        shown: 0,
        clicked: 0,
        converted: 0,
        dismissed: 0,
        conversionRate: 0,
        clickRate: 0,
      };
    }

    const shown = data.filter((h) => h.action === 'shown').length;
    const clicked = data.filter((h) => h.action === 'clicked').length;
    const converted = data.filter((h) => h.action === 'converted').length;
    const dismissed = data.filter((h) => h.action === 'dismissed').length;

    return {
      shown,
      clicked,
      converted,
      dismissed,
      conversionRate: shown > 0 ? (converted / shown) * 100 : 0,
      clickRate: shown > 0 ? (clicked / shown) * 100 : 0,
    };
  } catch (error) {
    console.error('[Upsell] Error getting campaign metrics:', error);
    return {
      shown: 0,
      clicked: 0,
      converted: 0,
      dismissed: 0,
      conversionRate: 0,
      clickRate: 0,
    };
  }
}

export default {
  detectUpsellOpportunities,
  getCampaignForTrigger,
  getActiveCampaigns,
  trackUpsellInteraction,
  getUserUpsellHistory,
  shouldShowUpsell,
  getCampaignMetrics,
  DEFAULT_TRIGGERS,
  DEFAULT_CAMPAIGNS,
};

/**
 * Usage Limits Middleware
 *
 * Purpose:
 * - Enforce soft usage limits for free/basic plans
 * - Trigger upsell opportunities when limits are approached
 * - Provide graceful degradation instead of hard blocks
 * - Track usage patterns for upsell targeting
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Requirements: FASE 3 - Soft limits with upsell triggers
 */

import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { detectUpsellOpportunities } from '../services/upsellService.js';
import { PLAN_CATALOG, getPlan, type PlanId } from '../services/planCatalog.js';

// Constants
const SOFT_LIMIT_FREE = 0.8;
const SOFT_LIMIT_FAMILY = 0.9;
const SOFT_LIMIT_ENTERPRISE = 0.95;
const UNLIMITED = Number.MAX_SAFE_INTEGER;

interface UsageLimitConfig {
  planType: string;
  maxDevices: number;
  maxFamilyMembers: number;
  maxScreenTimeHours: number;
  maxPremiumFeatures: number;
  softLimitThreshold: number;
}

// Los límites viven en services/planCatalog.ts (fuente única, unificada con
// subscriptionTier.ts). Acá se proyectan al shape UsageLimitConfig.
// Cambios de reconciliación vs. la tabla anterior: free.maxDevices 2→5
// (gana el valor spec-backed de subscriptionTier), enterprise members/devices
// 100/50→ilimitado (enterprise = plan tope).
const PLAN_LIMITS: Record<string, UsageLimitConfig> = Object.fromEntries(
  (Object.keys(PLAN_CATALOG) as PlanId[]).map((id) => {
    const plan = PLAN_CATALOG[id];
    return [
      id,
      {
        planType: id,
        maxDevices: plan.devices === Infinity ? UNLIMITED : plan.devices,
        maxFamilyMembers: plan.members === Infinity ? UNLIMITED : plan.members,
        maxScreenTimeHours: plan.screenTimeHours,
        maxPremiumFeatures: plan.premiumFeatures === Infinity ? UNLIMITED : plan.premiumFeatures,
        softLimitThreshold: plan.softLimitThreshold,
      },
    ];
  })
);

interface UsageCheckResult {
  withinLimits: boolean;
  approachingLimits: boolean;
  exceededLimits: boolean;
  limits: {
    devices: { current: number; max: number; percentage: number };
    familyMembers: { current: number; max: number; percentage: number };
    screenTime: { current: number; max: number; percentage: number };
    premiumFeatures: { current: number; max: number; percentage: number };
  };
  upsellTriggered: boolean;
  upsellOpportunity?: any;
}

/**
 * Check user's current usage against plan limits
 */
async function checkUsageLimits(userId: string): Promise<UsageCheckResult> {
  try {
    // Get user's current plan
    const { data: userData, error: userError } = await supabaseAdmin
      .from('profiles')
      .select('*, subscriptions(*)')
      .eq('id', userId)
      .single();

    if (userError || !userData) {
      console.error('[UsageLimits] Error fetching user data:', userError);
      return createDefaultResult();
    }

    const planType = userData.subscriptions?.[0]?.plan_type || 'free';
    const limits: UsageLimitConfig = PLAN_LIMITS[planType] ?? PLAN_LIMITS.free!;

    // Get current usage metrics
    const deviceCount = await getDeviceCount(userId);
    const familyMemberCount = await getFamilyMemberCount(userId);
    const screenTimeHours = await getScreenTimeHours(userId);
    const premiumFeatureCount = await getPremiumFeatureCount(userId);

    // Calculate percentages
    const devicePercentage = deviceCount / limits.maxDevices;
    const familyMemberPercentage = familyMemberCount / limits.maxFamilyMembers;
    const screenTimePercentage = screenTimeHours / limits.maxScreenTimeHours;
    const premiumFeaturePercentage =
      limits.maxPremiumFeatures === Infinity ? 0 : premiumFeatureCount / limits.maxPremiumFeatures;

    const result: UsageCheckResult = {
      withinLimits: true,
      approachingLimits: false,
      exceededLimits: false,
      limits: {
        devices: { current: deviceCount, max: limits.maxDevices, percentage: devicePercentage },
        familyMembers: {
          current: familyMemberCount,
          max: limits.maxFamilyMembers,
          percentage: familyMemberPercentage,
        },
        screenTime: {
          current: screenTimeHours,
          max: limits.maxScreenTimeHours,
          percentage: screenTimePercentage,
        },
        premiumFeatures: {
          current: premiumFeatureCount,
          max: limits.maxPremiumFeatures,
          percentage: premiumFeaturePercentage,
        },
      },
      upsellTriggered: false,
    };

    // Check if any limits are exceeded
    if (devicePercentage > 1 || familyMemberPercentage > 1 || screenTimePercentage > 1) {
      result.exceededLimits = true;
      result.withinLimits = false;
    }

    // Check if approaching soft limits
    const threshold = limits.softLimitThreshold;
    if (
      devicePercentage >= threshold ||
      familyMemberPercentage >= threshold ||
      screenTimePercentage >= threshold ||
      premiumFeaturePercentage >= threshold
    ) {
      result.approachingLimits = true;
    }

    // Trigger upsell if approaching limits
    if (
      result.approachingLimits &&
      planType !== 'enterprise' &&
      planType !== 'government' &&
      planType !== 'hospital'
    ) {
      const opportunities = await detectUpsellOpportunities(userId);
      if (opportunities.length > 0) {
        result.upsellTriggered = true;
        result.upsellOpportunity = opportunities[0];
      }
    }

    return result;
  } catch (error) {
    console.error('[UsageLimits] Error checking usage limits:', error);
    return createDefaultResult();
  }
}

/**
 * Get user's device count
 */
async function getDeviceCount(userId: string): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('id')
      .eq('owner_id', userId);

    if (error) return 0;
    return data?.length || 0;
  } catch (error) {
    console.error('[UsageLimits] Error getting device count:', error);
    return 0;
  }
}

/**
 * Get user's family member count
 */
async function getFamilyMemberCount(userId: string): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from('family_members')
      .select('id')
      .eq('user_id', userId);

    if (error) return 0;
    return data?.length || 0;
  } catch (error) {
    console.error('[UsageLimits] Error getting family member count:', error);
    return 0;
  }
}

/**
 * Get user's screen time hours (current day)
 */
async function getScreenTimeHours(userId: string): Promise<number> {
  try {
    // This would typically query a screen_time_logs table
    // For now, return a simulated value
    const { data, error } = await supabaseAdmin
      .from('screen_time_logs')
      .select('minutes')
      .eq('user_id', userId)
      .gte('date', new Date().toISOString().split('T')[0]);

    if (error) return 0;

    const totalMinutes = data?.reduce((sum, log) => sum + (log.minutes || 0), 0) || 0;
    return totalMinutes / 60; // Convert to hours
  } catch (error) {
    console.error('[UsageLimits] Error getting screen time:', error);
    return 0;
  }
}

/**
 * Get user's premium feature usage count
 */
async function getPremiumFeatureCount(userId: string): Promise<number> {
  try {
    // This would typically query a feature_usage_logs table
    // For now, return a simulated value
    const { data, error } = await supabaseAdmin
      .from('feature_usage_logs')
      .select('id')
      .eq('user_id', userId)
      .eq('is_premium', true);

    if (error) return 0;
    return data?.length || 0;
  } catch (error) {
    console.error('[UsageLimits] Error getting premium feature count:', error);
    return 0;
  }
}

function createDefaultResult(): UsageCheckResult {
  return {
    withinLimits: true,
    approachingLimits: false,
    exceededLimits: false,
    limits: {
      devices: { current: 0, max: 2, percentage: 0 },
      familyMembers: { current: 0, max: 3, percentage: 0 },
      screenTime: { current: 0, max: 4, percentage: 0 },
      premiumFeatures: { current: 0, max: 0, percentage: 0 },
    },
    upsellTriggered: false,
  };
}

/**
 * Middleware to check usage limits and add to request
 */
export async function usageLimitCheck(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return next();
    }

    const usageResult = await checkUsageLimits(userId);

    // Add usage info to request for use in routes
    (req as any).usage = usageResult;

    // Add upsell opportunity headers if triggered
    if (usageResult.upsellTriggered && usageResult.upsellOpportunity) {
      res.setHeader('X-Upsell-Available', 'true');
      res.setHeader('X-Upsell-Campaign', usageResult.upsellOpportunity.campaignId);
      res.setHeader('X-Upsell-Urgency', usageResult.upsellOpportunity.urgency);
    }

    next();
  } catch (error) {
    console.error('[UsageLimits] Middleware error:', error);
    next(); // Continue even if check fails
  }
}

/**
 * Check if user can perform action based on limits
 */
export function canPerformAction(
  req: Request,
  action: 'add_device' | 'add_family_member' | 'use_premium_feature'
): { allowed: boolean; reason?: string; upsellAvailable?: boolean } {
  const usage = (req as any).usage;

  if (!usage) {
    return { allowed: true }; // Allow if no usage data
  }

  switch (action) {
    case 'add_device':
      if (usage.limits.devices.percentage >= 1) {
        return {
          allowed: false,
          reason: 'Device limit reached',
          upsellAvailable: usage.upsellTriggered,
        };
      }
      break;

    case 'add_family_member':
      if (usage.limits.familyMembers.percentage >= 1) {
        return {
          allowed: false,
          reason: 'Family member limit reached',
          upsellAvailable: usage.upsellTriggered,
        };
      }
      break;

    case 'use_premium_feature':
      if (usage.limits.premiumFeatures.percentage >= 1) {
        return {
          allowed: false,
          reason: 'Premium feature limit reached',
          upsellAvailable: usage.upsellTriggered,
        };
      }
      break;
  }

  return { allowed: true };
}

export default {
  usageLimitCheck,
  checkUsageLimits,
  canPerformAction,
  PLAN_LIMITS,
};

/**
 * Subscription Tier Enforcement Middleware
 *
 * Enforces per-tier limits on devices and account members,
 * and guards feature access based on subscription tier.
 *
 * Task: 4.12 Implement subscription tier enforcement
 * Spec: specs/unified-platform-dashboard/requirements.md §17
 *
 * Tier limits:
 *   free:       5 devices,   3 members
 *   basic:      20 devices,  10 members
 *   premium:    100 devices, 50 members
 *   enterprise: unlimited
 *
 * Property 21: free tier device limit = 5 (enforced)
 */

import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../lib/supabase-server';
import { logger } from '../services/logger';
import { PLAN_CATALOG, getPlan } from '../services/planCatalog.js';
import type { AuthenticatedRequest } from './auth';

// Constants
const UNLIMITED = Number.MAX_SAFE_INTEGER;

// ============================================
// TIER LIMITS
// ============================================

export type SubscriptionTier = 'free' | 'basic' | 'premium' | 'enterprise';

export interface TierConfig {
  devices: number;
  members: number;
  features: string[];
}

// Los límites numéricos viven en services/planCatalog.ts (fuente única).
// Acá se proyectan al shape TierConfig que consume este middleware.
export const TIER_LIMITS: Record<SubscriptionTier, TierConfig> = Object.fromEntries(
  (['free', 'basic', 'premium', 'enterprise'] as SubscriptionTier[]).map((tier) => {
    const plan = getPlan(tier);
    return [
      tier,
      {
        devices: plan.devices === Infinity ? UNLIMITED : plan.devices,
        members: plan.members === Infinity ? UNLIMITED : plan.members,
        features: plan.features,
      },
    ];
  })
) as Record<SubscriptionTier, TierConfig>;

// PLAN_CATALOG queda re-exportado para callers que necesiten el catálogo completo.
export { PLAN_CATALOG };

// ============================================
// HELPERS
// ============================================

/**
 * Determine the upgrade tier for a given tier (for error messages).
 */
function getUpgradeTier(tier: SubscriptionTier): string | null {
  const order: SubscriptionTier[] = ['free', 'basic', 'premium', 'enterprise'];
  const idx = order.indexOf(tier);
  return idx < order.length - 1 ? (order[idx + 1] ?? null) : null;
}

/**
 * Fetch the subscription_tier for an account from DB.
 * Falls back to 'free' if not found.
 */
async function fetchAccountTier(accountId: string): Promise<SubscriptionTier> {
  try {
    const { data, error } = await supabaseAdmin
      .from('accounts')
      .select('subscription_tier, tenant_data')
      .eq('id', accountId)
      .single();

    if (error || !data) {
      logger.warn(
        `[subscriptionTier] Could not fetch tier for account=${accountId}, defaulting to free`
      );
      return 'free';
    }

    // Plan pago con vencimiento (p.ej. School Pilot self-serve): si
    // tenant_data.plan_expires_at ya pasó, el tier efectivo es 'free' aunque
    // subscription_tier siga en 'premium'. Downgrade lazy fire-and-forget
    // para que la fila quede consistente.
    const tenant = (data.tenant_data ?? {}) as Record<string, unknown>;
    const expiresAt = tenant.plan_expires_at;
    if (typeof expiresAt === 'string' && new Date(expiresAt).getTime() <= Date.now()) {
      logger.info(
        `[subscriptionTier] plan expired for account=${accountId} (expired ${expiresAt}) → free`
      );
      void supabaseAdmin
        .from('accounts')
        .update({
          subscription_tier: 'free',
          tenant_data: { ...tenant, plan: 'free', plan_expires_at: null },
          updated_at: new Date().toISOString(),
        })
        .eq('id', accountId)
        .then(({ error: downErr }) => {
          if (downErr)
            logger.warn(
              `[subscriptionTier] lazy downgrade failed for ${accountId}: ${downErr.message}`
            );
        });
      return 'free';
    }

    const tier = data.subscription_tier as SubscriptionTier;
    return TIER_LIMITS[tier] ? tier : 'free';
  } catch (err) {
    logger.error('[subscriptionTier] fetchAccountTier error:', err);
    return 'free';
  }
}

/**
 * Resolve accountId from request: prefer req.accountId (set by requireAccountAccess),
 * then req.params.id, then req.body.account_id.
 */
function resolveAccountId(req: AuthenticatedRequest): string | undefined {
  return (req as any).accountId || req.params?.id || req.body?.account_id;
}

// ============================================
// MIDDLEWARE: CHECK DEVICE LIMIT
// ============================================

/**
 * checkDeviceLimit
 *
 * Verifies the account has not reached its tier device limit before
 * allowing a new device to be registered.
 *
 * Reads account_id from: req.accountId | req.params.id | req.body.account_id
 *
 * Must be placed after authenticateUser() (or requireAccountAccess()) in the
 * middleware chain so that the user context is available for logging.
 *
 * Returns 403 when limit is reached:
 * {
 *   error: "Subscription Limit",
 *   message: "Device limit reached for free tier (5/5). Upgrade to basic for 20 devices.",
 *   limit: 5,
 *   current: 5,
 *   upgrade_tier: "basic"
 * }
 */
export function checkDeviceLimit() {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const accountId = resolveAccountId(req);

    if (!accountId) {
      logger.warn('[subscriptionTier] checkDeviceLimit: no account_id in request');
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id is required',
      });
    }

    try {
      const tier = await fetchAccountTier(accountId);
      const limit = TIER_LIMITS[tier].devices;

      // Enterprise accounts have no device limit
      if (limit === Infinity) {
        return next();
      }

      // Count current devices for the account
      const { count, error: countError } = await supabaseAdmin
        .from('devices_unified')
        .select('id', { count: 'exact', head: true })
        .eq('account_id', accountId);

      if (countError) {
        logger.error('[subscriptionTier] Device count query failed:', countError);
        // Fail open — don't block on DB error
        return next();
      }

      const current = count ?? 0;

      if (current >= limit) {
        const upgradeTier = getUpgradeTier(tier);
        const upgradeLimit = upgradeTier
          ? TIER_LIMITS[upgradeTier as SubscriptionTier].devices
          : null;
        const upgradeHint =
          upgradeTier && upgradeLimit !== Infinity
            ? ` Upgrade to ${upgradeTier} for ${upgradeLimit} devices.`
            : upgradeTier
              ? ` Upgrade to ${upgradeTier} for unlimited devices.`
              : '';

        logger.warn(
          `[subscriptionTier] Device limit reached for account=${accountId} tier=${tier} (${current}/${limit})`
        );

        return res.status(403).json({
          error: 'Subscription Limit',
          message: `Device limit reached for ${tier} tier (${current}/${limit}).${upgradeHint}`,
          limit,
          current,
          upgrade_tier: upgradeTier,
        });
      }

      logger.debug(
        `[subscriptionTier] Device limit OK for account=${accountId} tier=${tier} (${current}/${limit})`
      );
      return next();
    } catch (err) {
      logger.error('[subscriptionTier] checkDeviceLimit exception:', err);
      // Fail open on unexpected errors
      return next();
    }
  };
}

// ============================================
// MIDDLEWARE: CHECK MEMBER LIMIT
// ============================================

/**
 * checkMemberLimit
 *
 * Verifies the account has not reached its tier active member limit before
 * allowing a new member to be added.
 *
 * Reads account_id from: req.accountId | req.params.id | req.body.account_id
 *
 * Returns 403 when limit is reached:
 * {
 *   error: "Subscription Limit",
 *   message: "Member limit reached for free tier (3/3). Upgrade to basic for 10 members.",
 *   limit: 3,
 *   current: 3,
 *   upgrade_tier: "basic"
 * }
 */
export function checkMemberLimit() {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const accountId = resolveAccountId(req);

    if (!accountId) {
      logger.warn('[subscriptionTier] checkMemberLimit: no account_id in request');
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id is required',
      });
    }

    try {
      const tier = await fetchAccountTier(accountId);
      const limit = TIER_LIMITS[tier].members;

      // Enterprise accounts have no member limit
      if (limit === Infinity) {
        return next();
      }

      // Count active members for the account
      const { count, error: countError } = await supabaseAdmin
        .from('account_members')
        .select('id', { count: 'exact', head: true })
        .eq('account_id', accountId)
        .eq('status', 'active');

      if (countError) {
        logger.error('[subscriptionTier] Member count query failed:', countError);
        // Fail open — don't block on DB error
        return next();
      }

      const current = count ?? 0;

      if (current >= limit) {
        const upgradeTier = getUpgradeTier(tier);
        const upgradeLimit = upgradeTier
          ? TIER_LIMITS[upgradeTier as SubscriptionTier].members
          : null;
        const upgradeHint =
          upgradeTier && upgradeLimit !== Infinity
            ? ` Upgrade to ${upgradeTier} for ${upgradeLimit} members.`
            : upgradeTier
              ? ` Upgrade to ${upgradeTier} for unlimited members.`
              : '';

        logger.warn(
          `[subscriptionTier] Member limit reached for account=${accountId} tier=${tier} (${current}/${limit})`
        );

        return res.status(403).json({
          error: 'Subscription Limit',
          message: `Member limit reached for ${tier} tier (${current}/${limit}).${upgradeHint}`,
          limit,
          current,
          upgrade_tier: upgradeTier,
        });
      }

      logger.debug(
        `[subscriptionTier] Member limit OK for account=${accountId} tier=${tier} (${current}/${limit})`
      );
      return next();
    } catch (err) {
      logger.error('[subscriptionTier] checkMemberLimit exception:', err);
      // Fail open on unexpected errors
      return next();
    }
  };
}

// ============================================
// MIDDLEWARE: REQUIRE FEATURE
// ============================================

/**
 * requireFeature
 *
 * Guards a route by subscription tier feature flags.
 * Enterprise tier ('*' wildcard) has access to all features.
 *
 * @param featureName - Feature identifier to check (e.g. 'nft_marketplace')
 *
 * Returns 403 when tier does not include the feature:
 * {
 *   error: "Feature Not Available",
 *   message: "The 'nft_marketplace' feature is not available on your free plan. Upgrade to premium.",
 *   feature: "nft_marketplace",
 *   current_tier: "free",
 *   upgrade_tier: "premium"
 * }
 */
export function requireFeature(featureName: string) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const accountId = resolveAccountId(req);

    if (!accountId) {
      logger.warn('[subscriptionTier] requireFeature: no account_id in request');
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id is required',
      });
    }

    try {
      const tier = await fetchAccountTier(accountId);
      const tierConfig = TIER_LIMITS[tier];

      // Enterprise gets everything
      const hasFeature =
        tierConfig.features.includes('*') || tierConfig.features.includes(featureName);

      if (!hasFeature) {
        // Find the lowest tier that includes this feature
        const allTiers: SubscriptionTier[] = ['free', 'basic', 'premium', 'enterprise'];
        const requiredTier = allTiers.find(
          (t) =>
            TIER_LIMITS[t].features.includes('*') || TIER_LIMITS[t].features.includes(featureName)
        );

        logger.warn(
          `[subscriptionTier] Feature '${featureName}' not available for account=${accountId} tier=${tier}`
        );

        return res.status(403).json({
          error: 'Feature Not Available',
          message: `The '${featureName}' feature is not available on your ${tier} plan.${requiredTier ? ` Upgrade to ${requiredTier}.` : ''}`,
          feature: featureName,
          current_tier: tier,
          upgrade_tier: requiredTier ?? null,
        });
      }

      return next();
    } catch (err) {
      logger.error('[subscriptionTier] requireFeature exception:', err);
      // Fail open on unexpected errors
      return next();
    }
  };
}

// ============================================
// EXPORTS
// ============================================

export default {
  TIER_LIMITS,
  checkDeviceLimit,
  checkMemberLimit,
  requireFeature,
};

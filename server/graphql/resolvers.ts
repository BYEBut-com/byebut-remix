/**
 * ByeBut Backend - GraphQL Resolvers
 *
 * GraphQL resolvers that connect the schema to existing services.
 * Handles data fetching and business logic for all GraphQL operations.
 */

import {
  calculateProductivityMetrics,
  calculateBurnoutMetrics,
  calculateESGMetrics,
  getRealTimeMetrics,
  invalidateOrganizationCache as invalidateOrgCache,
  invalidateUserCache as invalidateUserCacheService,
} from '../services/dashboardAnalytics.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { getAsyncIterator, Topics } from '../services/subscriptionEventEmitter.js';

// ============================================
// AUTH HELPERS (P0 audit 2026-11-27)
// ============================================
// Antes los resolvers corrían con supabaseAdmin (service role) y devolvían
// datos de cualquier org sin verificar al usuario autenticado.

interface GqlUser {
  id: string;
  email?: string;
  role?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

function getAuthUser(context: any): GqlUser {
  const user = context?.user as GqlUser | null | undefined;
  if (!user?.id) {
    throw new Error('Not authenticated');
  }
  return user;
}

function isAdminUser(user: GqlUser): boolean {
  const role =
    (user.app_metadata?.['role'] as string | undefined) ||
    user.role ||
    (user.user_metadata?.['role'] as string | undefined) ||
    (user.metadata?.['role'] as string | undefined);
  return role === 'admin' || role === 'super_admin' || role === 'owner';
}

/**
 * Verifica que el usuario sea owner de la org (owner_id u owner_user_id) o
 * miembro aceptado (organization_members.accepted_at NOT NULL).
 * Mismo criterio que getOrgRole / GET /api/v1/organizations en
 * routes/organizations.ts.
 */
async function assertOrgAccess(user: GqlUser, organizationId: string): Promise<void> {
  const { data: org } = await supabaseAdmin
    .from('organizations')
    .select('owner_id, owner_user_id')
    .eq('id', organizationId)
    .maybeSingle();

  if (org && (org.owner_id === user.id || org.owner_user_id === user.id)) {
    return;
  }

  const { data: member } = await supabaseAdmin
    .from('organization_members')
    .select('role')
    .eq('org_id', organizationId)
    .eq('user_id', user.id)
    .not('accepted_at', 'is', null)
    .maybeSingle();

  if (!member) {
    throw new Error('Forbidden: user is not a member of this organization');
  }
}

export const resolvers = {
  Query: {
    // Dashboard Analytics
    productivityMetrics: async (
      _: any,
      {
        organizationId,
        period = 'week',
      }: { organizationId: string; period?: 'day' | 'week' | 'month' },
      context: any
    ) => {
      try {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        const metrics = await calculateProductivityMetrics(organizationId, period);
        return {
          organizationId: metrics.organizationId,
          period: metrics.period,
          totalScreenTime: metrics.totalScreenTime,
          productiveTime: metrics.productiveTime,
          distractedTime: metrics.distractedTime,
          productivityScore: metrics.productivityScore,
          trend: metrics.trend,
          topApps: metrics.topApps,
          peakProductivityHours: metrics.peakProductivityHours,
          averageSessionLength: metrics.averageSessionLength,
        };
      } catch (error) {
        console.error('[GraphQL] Error fetching productivity metrics:', error);
        throw new Error('Failed to fetch productivity metrics');
      }
    },

    burnoutMetrics: async (
      _: any,
      {
        organizationId,
        userId,
        period = 'week',
      }: { organizationId: string; userId?: string; period?: 'day' | 'week' | 'month' },
      context: any
    ) => {
      try {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        const metrics = await calculateBurnoutMetrics(organizationId, userId, period);
        return {
          organizationId: metrics.organizationId,
          userId: metrics.userId,
          riskLevel: metrics.riskLevel,
          score: metrics.score,
          factors: metrics.factors,
          recommendations: metrics.recommendations,
          alertedAt: metrics.alertedAt,
        };
      } catch (error) {
        console.error('[GraphQL] Error fetching burnout metrics:', error);
        throw new Error('Failed to fetch burnout metrics');
      }
    },

    esgMetrics: async (
      _: any,
      {
        organizationId,
        period = 'month',
      }: { organizationId: string; period?: 'day' | 'week' | 'month' },
      context: any
    ) => {
      try {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        const metrics = await calculateESGMetrics(organizationId, period);
        return {
          organizationId: metrics.organizationId,
          period: metrics.period,
          overallScore: metrics.overallScore,
          environmentalScore: metrics.environmentalScore,
          socialScore: metrics.socialScore,
          governanceScore: metrics.governanceScore,
          carbonSavings: metrics.carbonSavings,
          energySavings: metrics.energySavings,
          digitalWellnessScore: metrics.digitalWellnessScore,
          certificationLevel: metrics.certificationLevel,
          trend: metrics.trend,
        };
      } catch (error) {
        console.error('[GraphQL] Error fetching ESG metrics:', error);
        throw new Error('Failed to fetch ESG metrics');
      }
    },

    realTimeMetrics: async (
      _: any,
      { organizationId }: { organizationId: string },
      context: any
    ) => {
      try {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        const metrics = await getRealTimeMetrics(organizationId);
        return {
          organizationId: metrics.organizationId,
          timestamp: metrics.timestamp,
          activeUsers: metrics.activeUsers,
          totalDevices: metrics.totalDevices,
          averageProductivity: metrics.averageProductivity,
          totalBurnoutAlerts: metrics.totalBurnoutAlerts,
          currentESGScore: metrics.currentESGScore,
          carbonGeneratedToday: metrics.carbonGeneratedToday,
        };
      } catch (error) {
        console.error('[GraphQL] Error fetching real-time metrics:', error);
        throw new Error('Failed to fetch real-time metrics');
      }
    },

    // Organization
    organization: async (_: any, { id }: { id: string }, context: any) => {
      try {
        const user = getAuthUser(context);
        await assertOrgAccess(user, id);

        const { data, error } = await supabaseAdmin
          .from('organizations')
          .select('*')
          .eq('id', id)
          .single();

        if (error || !data) {
          throw new Error('Organization not found');
        }

        // Get member count
        const { count } = await supabaseAdmin
          .from('organization_members')
          .select('*', { count: 'exact', head: true })
          .eq('org_id', id);

        return {
          id: data.id,
          name: data.name,
          plan: data.plan || 'free',
          createdAt: data.created_at,
          memberCount: count || 0,
        };
      } catch (error) {
        console.error('[GraphQL] Error fetching organization:', error);
        throw new Error('Failed to fetch organization');
      }
    },

    organizations: async (_: any, __: any, context: any) => {
      try {
        const user = getAuthUser(context);

        // Solo orgs donde el user es owner o miembro aceptado — mismo criterio
        // que GET /api/v1/organizations (routes/organizations.ts).
        const { data: memberships, error: memberError } = await supabaseAdmin
          .from('organization_members')
          .select('org_id')
          .eq('user_id', user.id)
          .not('accepted_at', 'is', null);

        if (memberError) {
          throw new Error('Failed to fetch organizations');
        }

        const memberIds = (memberships ?? []).map((m: any) => m.org_id);

        const [{ data: owned, error: ownedError }, { data: memberOrgs, error: orgsError }] =
          await Promise.all([
            supabaseAdmin
              .from('organizations')
              .select('id, name, plan, created_at')
              .or(`owner_id.eq.${user.id},owner_user_id.eq.${user.id}`),
            memberIds.length
              ? supabaseAdmin
                  .from('organizations')
                  .select('id, name, plan, created_at')
                  .in('id', memberIds)
              : Promise.resolve({ data: [] as any[], error: null }),
          ]);

        if (ownedError || orgsError) {
          throw new Error('Failed to fetch organizations');
        }

        const orgMap = new Map<string, any>();
        for (const org of [...(owned ?? []), ...(memberOrgs ?? [])]) {
          orgMap.set(org.id, org);
        }
        const orgs = [...orgMap.values()];

        const organizations = await Promise.all(
          orgs.map(async (org: any) => {
            const { count } = await supabaseAdmin
              .from('organization_members')
              .select('*', { count: 'exact', head: true })
              .eq('org_id', org.id);

            return {
              id: org.id,
              name: org.name,
              plan: org.plan || 'free',
              createdAt: org.created_at,
              memberCount: count || 0,
            };
          })
        );

        return organizations;
      } catch (error) {
        console.error('[GraphQL] Error fetching organizations:', error);
        throw new Error('Failed to fetch organizations');
      }
    },

    // User
    user: async (_: any, { id }: { id: string }, context: any) => {
      try {
        const user = getAuthUser(context);
        // Solo el propio perfil, o admins/super_admin/owner (mismo criterio
        // que requireAdmin en middleware/auth.ts).
        if (id !== user.id && !isAdminUser(user)) {
          throw new Error('Forbidden: cannot view other users');
        }

        const { data, error } = await supabaseAdmin.auth.admin.getUserById(id);

        if (error || !data.user) {
          throw new Error('User not found');
        }

        return {
          id: data.user.id,
          email: data.user.email,
          displayName: data.user.user_metadata?.display_name || null,
          createdAt: data.user.created_at,
        };
      } catch (error) {
        console.error('[GraphQL] Error fetching user:', error);
        throw new Error('Failed to fetch user');
      }
    },

    currentUser: async (_: any, __: any, context: any) => {
      if (!context.user) {
        throw new Error('Not authenticated');
      }

      try {
        return {
          id: context.user.id,
          email: context.user.email,
          displayName: context.user.user_metadata?.display_name || null,
          createdAt: context.user.created_at,
        };
      } catch (error) {
        console.error('[GraphQL] Error fetching current user:', error);
        throw new Error('Failed to fetch current user');
      }
    },

    // Devices
    devices: async (_: any, { organizationId }: { organizationId: string }, context: any) => {
      try {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);

        const { data, error } = await supabaseAdmin
          .from('child_devices')
          .select('*')
          .eq('organization_id', organizationId);

        if (error) {
          throw new Error('Failed to fetch devices');
        }

        return (data || []).map((device: any) => ({
          id: device.id,
          deviceName: device.device_name,
          deviceType: device.device_type || 'unknown',
          isActive: device.is_active || false,
          currentApp: device.current_app || null,
        }));
      } catch (error) {
        console.error('[GraphQL] Error fetching devices:', error);
        throw new Error('Failed to fetch devices');
      }
    },

    device: async (_: any, { id }: { id: string }, context: any) => {
      try {
        const user = getAuthUser(context);

        const { data, error } = await supabaseAdmin
          .from('child_devices')
          .select('*')
          .eq('id', id)
          .single();

        if (error || !data) {
          throw new Error('Device not found');
        }

        // Acceso: padre del dispositivo, miembro/owner de su organización, o admin.
        const isParent = data.parent_user_id === user.id;
        const orgId = data.organization_id as string | undefined;
        if (!isParent && !isAdminUser(user)) {
          if (!orgId) {
            throw new Error('Forbidden: no access to this device');
          }
          await assertOrgAccess(user, orgId);
        }

        return {
          id: data.id,
          deviceName: data.device_name,
          deviceType: data.device_type || 'unknown',
          isActive: data.is_active || false,
          currentApp: data.current_app || null,
        };
      } catch (error) {
        console.error('[GraphQL] Error fetching device:', error);
        throw new Error('Failed to fetch device');
      }
    },
  },

  Mutation: {
    invalidateOrganizationCache: async (
      _: any,
      { organizationId }: { organizationId: string },
      context: any
    ) => {
      try {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        await invalidateOrgCache(organizationId);
        return true;
      } catch (error) {
        console.error('[GraphQL] Error invalidating organization cache:', error);
        return false;
      }
    },

    invalidateUserCache: async (
      _: any,
      { organizationId, userId }: { organizationId: string; userId: string },
      context: any
    ) => {
      try {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        await invalidateUserCacheService(organizationId, userId);
        return true;
      } catch (error) {
        console.error('[GraphQL] Error invalidating user cache:', error);
        return false;
      }
    },
  },

  Subscription: {
    realTimeMetricsUpdated: {
      /**
       * Returns an async iterator that yields real-time metrics for the given org.
       *
       * Publishers: any server-side code that calls
       *   publishSubscriptionEvent(Topics.realTimeMetrics(organizationId), payload)
       *
       * The iterator cleans up (removes EventEmitter listener) when the client
       * disconnects or the subscription is cancelled.
       */
      subscribe: async (_: any, { organizationId }: { organizationId: string }, context: any) => {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        return getAsyncIterator(Topics.realTimeMetrics(organizationId));
      },
      resolve: (payload: any) => payload,
    },

    deviceStatusChange: {
      subscribe: async (_: any, { organizationId }: { organizationId: string }, context: any) => {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        return getAsyncIterator(Topics.deviceStatus(organizationId));
      },
      resolve: (payload: any) => payload,
    },

    screenTimeUpdate: {
      subscribe: async (_: any, { organizationId }: { organizationId: string }, context: any) => {
        const user = getAuthUser(context);
        await assertOrgAccess(user, organizationId);
        return getAsyncIterator(Topics.screenTime(organizationId));
      },
      resolve: (payload: any) => payload,
    },
  },
};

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

export const resolvers = {
  Query: {
    // Dashboard Analytics
    productivityMetrics: async (
      _: any,
      {
        organizationId,
        period = 'week',
      }: { organizationId: string; period?: 'day' | 'week' | 'month' }
    ) => {
      try {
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
      }: { organizationId: string; userId?: string; period?: 'day' | 'week' | 'month' }
    ) => {
      try {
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
      }: { organizationId: string; period?: 'day' | 'week' | 'month' }
    ) => {
      try {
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

    realTimeMetrics: async (_: any, { organizationId }: { organizationId: string }) => {
      try {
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
    organization: async (_: any, { id }: { id: string }) => {
      try {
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

    organizations: async () => {
      try {
        const { data, error } = await supabaseAdmin.from('organizations').select('*');

        if (error) {
          throw new Error('Failed to fetch organizations');
        }

        const organizations = await Promise.all(
          (data || []).map(async (org: any) => {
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
    user: async (_: any, { id }: { id: string }) => {
      try {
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
    devices: async (_: any, { organizationId }: { organizationId: string }) => {
      try {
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

    device: async (_: any, { id }: { id: string }) => {
      try {
        const { data, error } = await supabaseAdmin
          .from('child_devices')
          .select('*')
          .eq('id', id)
          .single();

        if (error || !data) {
          throw new Error('Device not found');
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
    invalidateOrganizationCache: async (_: any, { organizationId }: { organizationId: string }) => {
      try {
        await invalidateOrgCache(organizationId);
        return true;
      } catch (error) {
        console.error('[GraphQL] Error invalidating organization cache:', error);
        return false;
      }
    },

    invalidateUserCache: async (
      _: any,
      { organizationId, userId }: { organizationId: string; userId: string }
    ) => {
      try {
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
      subscribe: (_: any, { organizationId }: { organizationId: string }, _context: any) => {
        return getAsyncIterator(Topics.realTimeMetrics(organizationId));
      },
      resolve: (payload: any) => payload,
    },

    deviceStatusChange: {
      subscribe: (_: any, { organizationId }: { organizationId: string }, _context: any) => {
        return getAsyncIterator(Topics.deviceStatus(organizationId));
      },
      resolve: (payload: any) => payload,
    },

    screenTimeUpdate: {
      subscribe: (_: any, { organizationId }: { organizationId: string }, _context: any) => {
        return getAsyncIterator(Topics.screenTime(organizationId));
      },
      resolve: (payload: any) => payload,
    },
  },
};

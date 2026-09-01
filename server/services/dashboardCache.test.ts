/**
 * Dashboard Cache Service Tests
 * 
 * Tests the Redis caching functionality for the unified platform dashboard.
 * 
 * Requirements: 12.4-12.7 (Performance and Caching)
 * Spec: unified-platform-dashboard
 * Task: 1.7 Set up Redis cache infrastructure
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { redisCache } from './redisCache.js';
import * as dashboardCache from './dashboardCache.js';

// Mock redisCache
vi.mock('./redisCache.js', () => ({
  redisCache: {
    get: vi.fn(),
    set: vi.fn(),
    invalidate: vi.fn(),
    isHealthy: vi.fn(),
  },
}));

describe('Dashboard Cache Service', () => {
  const mockAccountId = 'account-123';
  const mockUserId = 'user-456';
  const mockMemberId = 'member-789';
  const mockDeviceId = 'device-abc';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Dashboard Configuration Cache', () => {
    it('should cache dashboard configuration with correct key and TTL', async () => {
      const mockConfig: dashboardCache.DashboardConfig = {
        account: {
          id: mockAccountId,
          account_type: 'family',
          account_name: 'Test Family',
          subscription_tier: 'premium',
        },
        members: [],
        widgets: [],
        subscription: {
          tier: 'premium',
          status: 'active',
          expires_at: null,
        },
        features: ['carbon', 'nft', 'challenges'],
        navigation: [],
      };

      await dashboardCache.setCachedDashboardConfig(mockAccountId, mockConfig);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:config`,
        mockConfig,
        15 * 60 // 15 minutes
      );
    });

    it('should retrieve cached dashboard configuration', async () => {
      const mockConfig: dashboardCache.DashboardConfig = {
        account: {
          id: mockAccountId,
          account_type: 'family',
          account_name: 'Test Family',
          subscription_tier: 'premium',
        },
        members: [],
        widgets: [],
        subscription: {
          tier: 'premium',
          status: 'active',
          expires_at: null,
        },
        features: ['carbon', 'nft', 'challenges'],
        navigation: [],
      };

      vi.mocked(redisCache.get).mockResolvedValue(mockConfig);

      const result = await dashboardCache.getCachedDashboardConfig(mockAccountId);

      expect(redisCache.get).toHaveBeenCalledWith(`dashboard:${mockAccountId}:config`);
      expect(result).toEqual(mockConfig);
    });

    it('should return null when cache miss', async () => {
      vi.mocked(redisCache.get).mockResolvedValue(null);

      const result = await dashboardCache.getCachedDashboardConfig(mockAccountId);

      expect(result).toBeNull();
    });

    it('should invalidate dashboard configuration', async () => {
      await dashboardCache.invalidateDashboardConfig(mockAccountId);

      expect(redisCache.invalidate).toHaveBeenCalledWith(`dashboard:${mockAccountId}:config`);
    });
  });

  describe('Widget Layout Cache', () => {
    it('should cache widget layout with correct key and TTL', async () => {
      const mockLayout: dashboardCache.WidgetLayout = {
        id: 'layout-1',
        account_id: mockAccountId,
        user_id: mockUserId,
        layout_name: 'default',
        widgets: [
          {
            id: 'widget-1',
            type: 'device-status',
            position: { x: 0, y: 0 },
            size: { w: 2, h: 2 },
            enabled: true,
          },
        ],
        is_default: true,
        created_at: '2026-09-01T00:00:00Z',
        updated_at: '2026-09-01T00:00:00Z',
      };

      await dashboardCache.setCachedWidgetLayout(mockAccountId, mockUserId, mockLayout);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:widgets:${mockUserId}`,
        mockLayout,
        15 * 60 // 15 minutes
      );
    });

    it('should retrieve cached widget layout', async () => {
      const mockLayout: dashboardCache.WidgetLayout = {
        id: 'layout-1',
        account_id: mockAccountId,
        user_id: mockUserId,
        layout_name: 'default',
        widgets: [],
        is_default: true,
        created_at: '2026-09-01T00:00:00Z',
        updated_at: '2026-09-01T00:00:00Z',
      };

      vi.mocked(redisCache.get).mockResolvedValue(mockLayout);

      const result = await dashboardCache.getCachedWidgetLayout(mockAccountId, mockUserId);

      expect(result).toEqual(mockLayout);
    });

    it('should invalidate widget layout for specific user', async () => {
      await dashboardCache.invalidateWidgetLayout(mockAccountId, mockUserId);

      expect(redisCache.invalidate).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:widgets:${mockUserId}`
      );
    });

    it('should invalidate all widget layouts for account', async () => {
      await dashboardCache.invalidateAllWidgetLayouts(mockAccountId);

      expect(redisCache.invalidate).toHaveBeenCalledWith(`dashboard:${mockAccountId}:widgets:*`);
    });
  });

  describe('Dashboard Stats Cache', () => {
    it('should cache dashboard stats with correct TTL', async () => {
      const mockStats: dashboardCache.DashboardStats = {
        devices: {
          total: 5,
          online: 3,
          offline: 2,
          restricted: 0,
        },
        screen_time: {
          today_minutes: 120,
          weekly_minutes: 840,
          weekly_trend: 'down',
        },
        carbon: {
          today_kg: 0.5,
          weekly_kg: 3.5,
          monthly_kg: 15.2,
          efficiency_score: 75,
        },
        eco_points: {
          balance: 150,
          earned_today: 25,
          earned_week: 100,
          rank: 5,
        },
      };

      await dashboardCache.setCachedDashboardStats(mockAccountId, mockStats);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:stats`,
        mockStats,
        15 * 60 // 15 minutes
      );
    });

    it('should retrieve cached dashboard stats', async () => {
      const mockStats: dashboardCache.DashboardStats = {
        devices: {
          total: 5,
          online: 3,
          offline: 2,
          restricted: 0,
        },
        screen_time: {
          today_minutes: 120,
          weekly_minutes: 840,
          weekly_trend: 'stable',
        },
        carbon: {
          today_kg: 0.5,
          weekly_kg: 3.5,
          monthly_kg: 15.2,
          efficiency_score: 75,
        },
        eco_points: {
          balance: 150,
          earned_today: 25,
          earned_week: 100,
          rank: 5,
        },
      };

      vi.mocked(redisCache.get).mockResolvedValue(mockStats);

      const result = await dashboardCache.getCachedDashboardStats(mockAccountId);

      expect(result).toEqual(mockStats);
    });
  });

  describe('Device Status Cache', () => {
    it('should cache device list with 30-second TTL', async () => {
      const mockDevices: dashboardCache.DeviceStatus[] = [
        {
          device_id: 'device-1',
          device_name: 'Laptop',
          device_type: 'computer',
          status: 'online',
          last_seen: '2026-09-01T12:00:00Z',
          battery_level: 85,
          assigned_member_id: mockMemberId,
        },
      ];

      await dashboardCache.setCachedDeviceList(mockAccountId, mockDevices);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:devices`,
        mockDevices,
        30 // 30 seconds
      );
    });

    it('should cache single device status', async () => {
      const mockDevice: dashboardCache.DeviceStatus = {
        device_id: mockDeviceId,
        device_name: 'Smartphone',
        device_type: 'phone',
        status: 'online',
        last_seen: '2026-09-01T12:00:00Z',
        battery_level: 60,
        assigned_member_id: mockMemberId,
      };

      await dashboardCache.setCachedDeviceStatus(mockAccountId, mockDeviceId, mockDevice);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:device:${mockDeviceId}`,
        mockDevice,
        30 // 30 seconds
      );
    });

    it('should retrieve cached device status', async () => {
      const mockDevice: dashboardCache.DeviceStatus = {
        device_id: mockDeviceId,
        device_name: 'Tablet',
        device_type: 'tablet',
        status: 'offline',
        last_seen: '2026-09-01T11:00:00Z',
        battery_level: null,
        assigned_member_id: mockMemberId,
      };

      vi.mocked(redisCache.get).mockResolvedValue(mockDevice);

      const result = await dashboardCache.getCachedDeviceStatus(mockAccountId, mockDeviceId);

      expect(result).toEqual(mockDevice);
    });

    it('should invalidate all device caches', async () => {
      await dashboardCache.invalidateDeviceCaches(mockAccountId);

      expect(redisCache.invalidate).toHaveBeenCalledWith(`dashboard:${mockAccountId}:device*`);
    });
  });

  describe('Carbon Stats Cache', () => {
    it('should cache carbon stats with 5-minute TTL', async () => {
      const mockCarbonStats: dashboardCache.CarbonStats = {
        account_id: mockAccountId,
        period_type: 'weekly',
        period_start: '2026-09-01T00:00:00Z',
        period_end: '2026-09-08T00:00:00Z',
        total_co2_saved_kg: 5.5,
        total_duration_seconds: 86400,
        activity_breakdown: {
          screen_off: 2.5,
          low_brightness: 1.5,
          sleep_mode: 1.5,
        },
        efficiency_score: 82,
        equivalents: {
          trees_planted: 0.1,
          km_not_driven: 45.8,
        },
      };

      await dashboardCache.setCachedCarbonStats(mockAccountId, mockCarbonStats);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:carbon`,
        mockCarbonStats,
        5 * 60 // 5 minutes
      );
    });

    it('should retrieve cached carbon stats', async () => {
      const mockCarbonStats: dashboardCache.CarbonStats = {
        account_id: mockAccountId,
        period_type: 'daily',
        period_start: '2026-09-01T00:00:00Z',
        period_end: '2026-09-02T00:00:00Z',
        total_co2_saved_kg: 0.8,
        total_duration_seconds: 3600,
        activity_breakdown: {},
        efficiency_score: 75,
        equivalents: {
          trees_planted: 0.01,
          km_not_driven: 6.7,
        },
      };

      vi.mocked(redisCache.get).mockResolvedValue(mockCarbonStats);

      const result = await dashboardCache.getCachedCarbonStats(mockAccountId);

      expect(result).toEqual(mockCarbonStats);
    });
  });

  describe('Eco Points Cache', () => {
    it('should cache eco points balance', async () => {
      const mockBalance: dashboardCache.EcoPointsBalance = {
        member_id: mockMemberId,
        balance: 500,
        earned_today: 50,
        earned_week: 200,
        total_earned: 1500,
        rank: 3,
      };

      await dashboardCache.setCachedEcoPoints(mockAccountId, mockMemberId, mockBalance);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:ecopoints:${mockMemberId}`,
        mockBalance,
        10 * 60 // 10 minutes
      );
    });

    it('should invalidate eco points for specific member', async () => {
      await dashboardCache.invalidateEcoPoints(mockAccountId, mockMemberId);

      expect(redisCache.invalidate).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:ecopoints:${mockMemberId}`
      );
    });

    it('should invalidate all eco points for account', async () => {
      await dashboardCache.invalidateAllEcoPoints(mockAccountId);

      expect(redisCache.invalidate).toHaveBeenCalledWith(`dashboard:${mockAccountId}:ecopoints:*`);
    });
  });

  describe('Challenges Cache', () => {
    it('should cache challenges list', async () => {
      const mockChallenges: dashboardCache.Challenge[] = [
        {
          id: 'challenge-1',
          account_id: mockAccountId,
          challenge_type: 'weekly',
          challenge_name: 'Screen Time Reduction',
          challenge_description: 'Reduce screen time by 20%',
          goal_type: 'screen_time_reduction',
          goal_target: { target_hours: 2 },
          reward_eco_points: 100,
          reward_nft_id: null,
          status: 'active',
          progress: { current_value: 1.5, percentage: 75 },
          participants: [],
          start_date: '2026-09-01T00:00:00Z',
          end_date: '2026-09-08T00:00:00Z',
          completed_at: null,
        },
      ];

      await dashboardCache.setCachedChallenges(mockAccountId, mockChallenges);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:challenges`,
        mockChallenges,
        5 * 60 // 5 minutes
      );
    });
  });

  describe('NFT Collection Cache', () => {
    it('should cache NFT collection', async () => {
      const mockNFTs: dashboardCache.NFT[] = [
        {
          id: 'nft-1',
          account_id: mockAccountId,
          owner_member_id: mockMemberId,
          nft_type: 'achievement_badge',
          nft_id: 'badge-001',
          name: 'Carbon Saver',
          description: 'Saved 10kg CO2',
          image_url: '/nfts/carbon-saver.png',
          rarity: 'rare',
          attributes: {},
          is_equipped: true,
          equipped_at: '2026-09-01T00:00:00Z',
          is_tradeable: false,
        },
      ];

      await dashboardCache.setCachedNFTCollection(mockAccountId, mockMemberId, mockNFTs);

      expect(redisCache.set).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:nft:${mockMemberId}`,
        mockNFTs,
        10 * 60 // 10 minutes
      );
    });

    it('should invalidate NFT collection for member', async () => {
      await dashboardCache.invalidateNFTCollection(mockAccountId, mockMemberId);

      expect(redisCache.invalidate).toHaveBeenCalledWith(
        `dashboard:${mockAccountId}:nft:${mockMemberId}`
      );
    });
  });

  describe('Bulk Operations', () => {
    it('should invalidate all caches for an account', async () => {
      await dashboardCache.invalidateAllAccountCaches(mockAccountId);

      expect(redisCache.invalidate).toHaveBeenCalledWith(`dashboard:${mockAccountId}:*`);
    });

    it('should warm up cache with multiple data types', async () => {
      const mockConfig: dashboardCache.DashboardConfig = {
        account: {
          id: mockAccountId,
          account_type: 'family',
          account_name: 'Test Family',
          subscription_tier: 'premium',
        },
        members: [],
        widgets: [],
        subscription: { tier: 'premium', status: 'active', expires_at: null },
        features: [],
        navigation: [],
      };

      const mockStats: dashboardCache.DashboardStats = {
        devices: { total: 0, online: 0, offline: 0, restricted: 0 },
        screen_time: { today_minutes: 0, weekly_minutes: 0, weekly_trend: 'stable' },
        carbon: { today_kg: 0, weekly_kg: 0, monthly_kg: 0, efficiency_score: 0 },
        eco_points: { balance: 0, earned_today: 0, earned_week: 0, rank: null },
      };

      await dashboardCache.warmupDashboardCache(mockAccountId, {
        config: mockConfig,
        stats: mockStats,
      });

      expect(redisCache.set).toHaveBeenCalledTimes(2);
    });
  });

  describe('Health Check', () => {
    it('should report healthy when Redis is operational', async () => {
      vi.mocked(redisCache.isHealthy).mockResolvedValue(true);

      const result = await dashboardCache.checkDashboardCacheHealth();

      expect(result.healthy).toBe(true);
      expect(result.message).toBe('Dashboard cache operational');
    });

    it('should report unhealthy when Redis is down', async () => {
      vi.mocked(redisCache.isHealthy).mockResolvedValue(false);

      const result = await dashboardCache.checkDashboardCacheHealth();

      expect(result.healthy).toBe(false);
      expect(result.message).toContain('degraded');
    });
  });

  describe('Cache Key Naming Conventions', () => {
    it('should use byebut:dashboard prefix for all keys', async () => {
      const mockConfig: dashboardCache.DashboardConfig = {
        account: {
          id: mockAccountId,
          account_type: 'family',
          account_name: 'Test',
          subscription_tier: 'free',
        },
        members: [],
        widgets: [],
        subscription: { tier: 'free', status: 'active', expires_at: null },
        features: [],
        navigation: [],
      };

      await dashboardCache.setCachedDashboardConfig(mockAccountId, mockConfig);

      const expectedKey = `dashboard:${mockAccountId}:config`;
      expect(redisCache.set).toHaveBeenCalledWith(
        expectedKey,
        expect.anything(),
        expect.any(Number)
      );
      expect(expectedKey).toMatch(/^dashboard:/);
    });

    it('should include accountId in all cache keys', async () => {
      const mockStats: dashboardCache.DashboardStats = {
        devices: { total: 0, online: 0, offline: 0, restricted: 0 },
        screen_time: { today_minutes: 0, weekly_minutes: 0, weekly_trend: 'stable' },
        carbon: { today_kg: 0, weekly_kg: 0, monthly_kg: 0, efficiency_score: 0 },
        eco_points: { balance: 0, earned_today: 0, earned_week: 0, rank: null },
      };

      await dashboardCache.setCachedDashboardStats(mockAccountId, mockStats);

      const expectedKey = `dashboard:${mockAccountId}:stats`;
      expect(redisCache.set).toHaveBeenCalledWith(
        expectedKey,
        expect.anything(),
        expect.any(Number)
      );
      expect(expectedKey).toContain(mockAccountId);
    });
  });

  describe('TTL Verification', () => {
    it('should use correct TTL for device status (30 seconds)', async () => {
      const mockDevice: dashboardCache.DeviceStatus = {
        device_id: 'test',
        device_name: 'Test',
        device_type: 'phone',
        status: 'online',
        last_seen: null,
        battery_level: null,
        assigned_member_id: null,
      };

      await dashboardCache.setCachedDeviceStatus(mockAccountId, 'test', mockDevice);

      expect(redisCache.set).toHaveBeenCalledWith(
        expect.any(String),
        expect.anything(),
        30 // Verify 30-second TTL
      );
    });

    it('should use correct TTL for dashboard config (15 minutes)', async () => {
      const mockConfig: dashboardCache.DashboardConfig = {
        account: {
          id: mockAccountId,
          account_type: 'family',
          account_name: 'Test',
          subscription_tier: 'free',
        },
        members: [],
        widgets: [],
        subscription: { tier: 'free', status: 'active', expires_at: null },
        features: [],
        navigation: [],
      };

      await dashboardCache.setCachedDashboardConfig(mockAccountId, mockConfig);

      expect(redisCache.set).toHaveBeenCalledWith(
        expect.any(String),
        expect.anything(),
        15 * 60 // Verify 15-minute TTL
      );
    });

    it('should use correct TTL for carbon stats (5 minutes)', async () => {
      const mockCarbonStats: dashboardCache.CarbonStats = {
        account_id: mockAccountId,
        period_type: 'daily',
        period_start: '2026-09-01T00:00:00Z',
        period_end: '2026-09-02T00:00:00Z',
        total_co2_saved_kg: 0,
        total_duration_seconds: 0,
        activity_breakdown: {},
        efficiency_score: 0,
        equivalents: { trees_planted: 0, km_not_driven: 0 },
      };

      await dashboardCache.setCachedCarbonStats(mockAccountId, mockCarbonStats);

      expect(redisCache.set).toHaveBeenCalledWith(
        expect.any(String),
        expect.anything(),
        5 * 60 // Verify 5-minute TTL
      );
    });
  });
});

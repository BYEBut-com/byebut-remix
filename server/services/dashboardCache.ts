/**
 * ByeBut Unified Platform Dashboard — Redis Cache Service
 * 
 * Purpose:
 * - Cache dashboard configuration and widget layouts
 * - Cache device status with 30-second TTL
 * - Cache dashboard stats with 15-minute TTL
 * - Implement cache key naming conventions: `byebut:dashboard:{accountId}:*`
 * 
 * Requirements: 12.4-12.7 (Performance and Caching)
 * Design: §13 Performance Strategy (Redis caching)
 * 
 * Spec: unified-platform-dashboard
 * Task: 1.7 Set up Redis cache infrastructure
 * 
 * Cache Strategy:
 * - Dashboard config: 15 minutes TTL
 * - Device status: 30 seconds TTL
 * - Widget layouts: 15 minutes TTL
 * - Dashboard stats: 15 minutes TTL (for overview metrics)
 * - Carbon stats: 5 minutes TTL (more frequent updates)
 * 
 * Key Naming Convention:
 * - byebut:dashboard:{accountId}:config
 * - byebut:dashboard:{accountId}:widgets:{userId}
 * - byebut:dashboard:{accountId}:stats
 * - byebut:dashboard:{accountId}:devices
 * - byebut:dashboard:{accountId}:device:{deviceId}
 * - byebut:dashboard:{accountId}:carbon
 */

import { redisCache } from './redisCache.js';
import { logger } from './logger.js';

// ============================================
// TTL CONSTANTS (in seconds)
// ============================================

const TTL = {
  DASHBOARD_CONFIG: 15 * 60,    // 15 minutes
  WIDGET_LAYOUT: 15 * 60,       // 15 minutes
  DEVICE_STATUS: 30,            // 30 seconds
  DASHBOARD_STATS: 15 * 60,     // 15 minutes
  CARBON_STATS: 5 * 60,         // 5 minutes
  ECO_POINTS: 10 * 60,          // 10 minutes
  CHALLENGES: 5 * 60,           // 5 minutes
  NFT_COLLECTION: 10 * 60,      // 10 minutes
} as const;

// ============================================
// CACHE KEY BUILDERS
// ============================================

/**
 * Build cache key for dashboard configuration
 */
function getDashboardConfigKey(accountId: string): string {
  return `dashboard:${accountId}:config`;
}

/**
 * Build cache key for widget layout
 */
function getWidgetLayoutKey(accountId: string, userId: string): string {
  return `dashboard:${accountId}:widgets:${userId}`;
}

/**
 * Build cache key for dashboard stats
 */
function getDashboardStatsKey(accountId: string): string {
  return `dashboard:${accountId}:stats`;
}

/**
 * Build cache key for device list
 */
function getDeviceListKey(accountId: string): string {
  return `dashboard:${accountId}:devices`;
}

/**
 * Build cache key for single device status
 */
function getDeviceStatusKey(accountId: string, deviceId: string): string {
  return `dashboard:${accountId}:device:${deviceId}`;
}

/**
 * Build cache key for carbon stats
 */
function getCarbonStatsKey(accountId: string): string {
  return `dashboard:${accountId}:carbon`;
}

/**
 * Build cache key for eco points balance
 */
function getEcoPointsKey(accountId: string, memberId: string): string {
  return `dashboard:${accountId}:ecopoints:${memberId}`;
}

/**
 * Build cache key for challenges list
 */
function getChallengesKey(accountId: string): string {
  return `dashboard:${accountId}:challenges`;
}

/**
 * Build cache key for NFT collection
 */
function getNFTCollectionKey(accountId: string, memberId: string): string {
  return `dashboard:${accountId}:nft:${memberId}`;
}

// ============================================
// DASHBOARD CONFIGURATION CACHE
// ============================================

export interface DashboardConfig {
  account: {
    id: string;
    account_type: string;
    account_name: string;
    subscription_tier: string;
    widget_layout?: any;
  };
  members: Array<{
    id: string;
    user_id: string;
    display_name: string | null;
    member_role: string;
    status: string;
  }>;
  widgets: any[];
  subscription: {
    tier: string;
    status: string;
    expires_at: string | null;
  };
  features: string[];
  navigation: Array<{
    label: string;
    href: string;
    icon?: string;
  }>;
}

/**
 * Get cached dashboard configuration
 */
export async function getCachedDashboardConfig(
  accountId: string
): Promise<DashboardConfig | null> {
  const key = getDashboardConfigKey(accountId);
  const cached = await redisCache.get<DashboardConfig>(key);
  
  if (cached) {
    logger.info(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set dashboard configuration in cache
 */
export async function setCachedDashboardConfig(
  accountId: string,
  config: DashboardConfig
): Promise<void> {
  const key = getDashboardConfigKey(accountId);
  await redisCache.set(key, config, TTL.DASHBOARD_CONFIG);
  logger.info(`[DashboardCache] ✅ Cached dashboard config: ${key} (TTL: ${TTL.DASHBOARD_CONFIG}s)`);
}

/**
 * Invalidate dashboard configuration cache
 */
export async function invalidateDashboardConfig(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:config`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated dashboard config: ${accountId}`);
}

// ============================================
// WIDGET LAYOUT CACHE
// ============================================

export interface WidgetLayout {
  id: string;
  account_id: string;
  user_id: string;
  layout_name: string;
  widgets: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
    size: { w: number; h: number };
    enabled: boolean;
    config?: Record<string, any>;
  }>;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * Get cached widget layout
 */
export async function getCachedWidgetLayout(
  accountId: string,
  userId: string
): Promise<WidgetLayout | null> {
  const key = getWidgetLayoutKey(accountId, userId);
  const cached = await redisCache.get<WidgetLayout>(key);
  
  if (cached) {
    logger.info(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set widget layout in cache
 */
export async function setCachedWidgetLayout(
  accountId: string,
  userId: string,
  layout: WidgetLayout
): Promise<void> {
  const key = getWidgetLayoutKey(accountId, userId);
  await redisCache.set(key, layout, TTL.WIDGET_LAYOUT);
  logger.info(`[DashboardCache] ✅ Cached widget layout: ${key} (TTL: ${TTL.WIDGET_LAYOUT}s)`);
}

/**
 * Invalidate widget layout cache for a user
 */
export async function invalidateWidgetLayout(accountId: string, userId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:widgets:${userId}`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated widget layout: ${accountId}/${userId}`);
}

/**
 * Invalidate all widget layouts for an account
 */
export async function invalidateAllWidgetLayouts(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:widgets:*`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated all widget layouts: ${accountId}`);
}

// ============================================
// DASHBOARD STATS CACHE
// ============================================

export interface DashboardStats {
  devices: {
    total: number;
    online: number;
    offline: number;
    restricted: number;
  };
  screen_time: {
    today_minutes: number;
    weekly_minutes: number;
    weekly_trend: 'up' | 'down' | 'stable';
  };
  carbon: {
    today_kg: number;
    weekly_kg: number;
    monthly_kg: number;
    efficiency_score: number;
  };
  eco_points: {
    balance: number;
    earned_today: number;
    earned_week: number;
    rank: number | null;
  };
}

/**
 * Get cached dashboard stats
 */
export async function getCachedDashboardStats(
  accountId: string
): Promise<DashboardStats | null> {
  const key = getDashboardStatsKey(accountId);
  const cached = await redisCache.get<DashboardStats>(key);
  
  if (cached) {
    logger.info(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set dashboard stats in cache
 */
export async function setCachedDashboardStats(
  accountId: string,
  stats: DashboardStats
): Promise<void> {
  const key = getDashboardStatsKey(accountId);
  await redisCache.set(key, stats, TTL.DASHBOARD_STATS);
  logger.info(`[DashboardCache] ✅ Cached dashboard stats: ${key} (TTL: ${TTL.DASHBOARD_STATS}s)`);
}

/**
 * Invalidate dashboard stats cache
 */
export async function invalidateDashboardStats(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:stats`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated dashboard stats: ${accountId}`);
}

// ============================================
// DEVICE STATUS CACHE
// ============================================

export interface DeviceStatus {
  device_id: string;
  device_name: string | null;
  device_type: string;
  status: 'online' | 'offline' | 'restricted';
  last_seen: string | null;
  battery_level: number | null;
  assigned_member_id: string | null;
  metadata?: Record<string, any>;
}

/**
 * Get cached device list
 */
export async function getCachedDeviceList(
  accountId: string
): Promise<DeviceStatus[] | null> {
  const key = getDeviceListKey(accountId);
  const cached = await redisCache.get<DeviceStatus[]>(key);
  
  if (cached) {
    logger.info(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set device list in cache
 */
export async function setCachedDeviceList(
  accountId: string,
  devices: DeviceStatus[]
): Promise<void> {
  const key = getDeviceListKey(accountId);
  await redisCache.set(key, devices, TTL.DEVICE_STATUS);
  logger.info(`[DashboardCache] ✅ Cached device list: ${key} (TTL: ${TTL.DEVICE_STATUS}s, count: ${devices.length})`);
}

/**
 * Get cached single device status
 */
export async function getCachedDeviceStatus(
  accountId: string,
  deviceId: string
): Promise<DeviceStatus | null> {
  const key = getDeviceStatusKey(accountId, deviceId);
  const cached = await redisCache.get<DeviceStatus>(key);
  
  if (cached) {
    logger.debug(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set single device status in cache
 */
export async function setCachedDeviceStatus(
  accountId: string,
  deviceId: string,
  device: DeviceStatus
): Promise<void> {
  const key = getDeviceStatusKey(accountId, deviceId);
  await redisCache.set(key, device, TTL.DEVICE_STATUS);
  logger.debug(`[DashboardCache] ✅ Cached device status: ${key} (TTL: ${TTL.DEVICE_STATUS}s)`);
}

/**
 * Invalidate all device caches for an account
 */
export async function invalidateDeviceCaches(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:device*`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated device caches: ${accountId}`);
}

// ============================================
// CARBON STATS CACHE
// ============================================

export interface CarbonStats {
  account_id: string;
  period_type: 'daily' | 'weekly' | 'monthly' | 'yearly';
  period_start: string;
  period_end: string;
  total_co2_saved_kg: number;
  total_duration_seconds: number;
  activity_breakdown: Record<string, number>;
  efficiency_score: number;
  equivalents: {
    trees_planted: number;
    km_not_driven: number;
  };
}

/**
 * Get cached carbon stats
 */
export async function getCachedCarbonStats(
  accountId: string
): Promise<CarbonStats | null> {
  const key = getCarbonStatsKey(accountId);
  const cached = await redisCache.get<CarbonStats>(key);
  
  if (cached) {
    logger.info(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set carbon stats in cache
 */
export async function setCachedCarbonStats(
  accountId: string,
  stats: CarbonStats
): Promise<void> {
  const key = getCarbonStatsKey(accountId);
  await redisCache.set(key, stats, TTL.CARBON_STATS);
  logger.info(`[DashboardCache] ✅ Cached carbon stats: ${key} (TTL: ${TTL.CARBON_STATS}s)`);
}

/**
 * Invalidate carbon stats cache
 */
export async function invalidateCarbonStats(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:carbon`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated carbon stats: ${accountId}`);
}

// ============================================
// ECO POINTS CACHE
// ============================================

export interface EcoPointsBalance {
  member_id: string;
  balance: number;
  earned_today: number;
  earned_week: number;
  total_earned: number;
  rank: number | null;
}

/**
 * Get cached eco points balance
 */
export async function getCachedEcoPoints(
  accountId: string,
  memberId: string
): Promise<EcoPointsBalance | null> {
  const key = getEcoPointsKey(accountId, memberId);
  const cached = await redisCache.get<EcoPointsBalance>(key);
  
  if (cached) {
    logger.debug(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set eco points balance in cache
 */
export async function setCachedEcoPoints(
  accountId: string,
  memberId: string,
  balance: EcoPointsBalance
): Promise<void> {
  const key = getEcoPointsKey(accountId, memberId);
  await redisCache.set(key, balance, TTL.ECO_POINTS);
  logger.debug(`[DashboardCache] ✅ Cached eco points: ${key} (TTL: ${TTL.ECO_POINTS}s)`);
}

/**
 * Invalidate eco points cache for a member
 */
export async function invalidateEcoPoints(accountId: string, memberId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:ecopoints:${memberId}`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated eco points: ${accountId}/${memberId}`);
}

/**
 * Invalidate all eco points for an account
 */
export async function invalidateAllEcoPoints(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:ecopoints:*`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated all eco points: ${accountId}`);
}

// ============================================
// CHALLENGES CACHE
// ============================================

export interface Challenge {
  id: string;
  account_id: string;
  challenge_type: string;
  challenge_name: string;
  challenge_description: string | null;
  goal_type: string;
  goal_target: any;
  reward_eco_points: number;
  reward_nft_id: string | null;
  status: string;
  progress: any;
  participants: any[];
  start_date: string;
  end_date: string;
  completed_at: string | null;
}

/**
 * Get cached challenges list
 */
export async function getCachedChallenges(
  accountId: string
): Promise<Challenge[] | null> {
  const key = getChallengesKey(accountId);
  const cached = await redisCache.get<Challenge[]>(key);
  
  if (cached) {
    logger.info(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set challenges list in cache
 */
export async function setCachedChallenges(
  accountId: string,
  challenges: Challenge[]
): Promise<void> {
  const key = getChallengesKey(accountId);
  await redisCache.set(key, challenges, TTL.CHALLENGES);
  logger.info(`[DashboardCache] ✅ Cached challenges: ${key} (TTL: ${TTL.CHALLENGES}s, count: ${challenges.length})`);
}

/**
 * Invalidate challenges cache
 */
export async function invalidateChallenges(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:challenges`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated challenges: ${accountId}`);
}

// ============================================
// NFT COLLECTION CACHE
// ============================================

export interface NFT {
  id: string;
  account_id: string;
  owner_member_id: string;
  nft_type: string;
  nft_id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  rarity: string | null;
  attributes: any;
  is_equipped: boolean;
  equipped_at: string | null;
  is_tradeable: boolean;
}

/**
 * Get cached NFT collection
 */
export async function getCachedNFTCollection(
  accountId: string,
  memberId: string
): Promise<NFT[] | null> {
  const key = getNFTCollectionKey(accountId, memberId);
  const cached = await redisCache.get<NFT[]>(key);
  
  if (cached) {
    logger.info(`[DashboardCache] ✅ Cache HIT: ${key}`);
  } else {
    logger.debug(`[DashboardCache] ❌ Cache MISS: ${key}`);
  }
  
  return cached;
}

/**
 * Set NFT collection in cache
 */
export async function setCachedNFTCollection(
  accountId: string,
  memberId: string,
  nfts: NFT[]
): Promise<void> {
  const key = getNFTCollectionKey(accountId, memberId);
  await redisCache.set(key, nfts, TTL.NFT_COLLECTION);
  logger.info(`[DashboardCache] ✅ Cached NFT collection: ${key} (TTL: ${TTL.NFT_COLLECTION}s, count: ${nfts.length})`);
}

/**
 * Invalidate NFT collection cache
 */
export async function invalidateNFTCollection(accountId: string, memberId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:nft:${memberId}`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated NFT collection: ${accountId}/${memberId}`);
}

/**
 * Invalidate all NFT caches for an account
 */
export async function invalidateAllNFTs(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:nft:*`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated all NFT collections: ${accountId}`);
}

// ============================================
// BULK INVALIDATION
// ============================================

/**
 * Invalidate all caches for an account (use when account is deleted or major changes)
 */
export async function invalidateAllAccountCaches(accountId: string): Promise<void> {
  const pattern = `dashboard:${accountId}:*`;
  await redisCache.invalidate(pattern);
  logger.info(`[DashboardCache] 🗑️  Invalidated ALL caches for account: ${accountId}`);
}

/**
 * Warm up cache for dashboard load (prefetch commonly accessed data)
 */
export async function warmupDashboardCache(
  accountId: string,
  data: {
    config?: DashboardConfig;
    stats?: DashboardStats;
    devices?: DeviceStatus[];
    carbon?: CarbonStats;
    challenges?: Challenge[];
  }
): Promise<void> {
  const promises: Promise<void>[] = [];
  
  if (data.config) {
    promises.push(setCachedDashboardConfig(accountId, data.config));
  }
  
  if (data.stats) {
    promises.push(setCachedDashboardStats(accountId, data.stats));
  }
  
  if (data.devices) {
    promises.push(setCachedDeviceList(accountId, data.devices));
  }
  
  if (data.carbon) {
    promises.push(setCachedCarbonStats(accountId, data.carbon));
  }
  
  if (data.challenges) {
    promises.push(setCachedChallenges(accountId, data.challenges));
  }
  
  await Promise.all(promises);
  logger.info(`[DashboardCache] 🔥 Warmed up cache for account: ${accountId}`);
}

// ============================================
// CACHE HEALTH CHECK
// ============================================

/**
 * Check if dashboard cache is healthy and operational
 */
export async function checkDashboardCacheHealth(): Promise<{
  healthy: boolean;
  message: string;
}> {
  try {
    const isHealthy = await redisCache.isHealthy();
    return {
      healthy: isHealthy,
      message: isHealthy 
        ? 'Dashboard cache operational' 
        : 'Dashboard cache unavailable - degraded to direct DB queries',
    };
  } catch (error) {
    logger.error('[DashboardCache] Health check failed:', error);
    return {
      healthy: false,
      message: 'Dashboard cache health check failed',
    };
  }
}

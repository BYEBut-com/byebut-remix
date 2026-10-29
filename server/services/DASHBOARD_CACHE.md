# Dashboard Cache Service — ByeBut Unified Platform

## Overview

The Dashboard Cache Service provides high-performance caching for the ByeBut Unified Platform Dashboard. It implements Redis-based caching with configurable TTLs and follows a standardized key naming convention.

**Requirements**: 12.4-12.7 (Performance and Caching)  
**Design**: §13 Performance Strategy (Redis caching)  
**Spec**: unified-platform-dashboard  
**Task**: 1.7 Set up Redis cache infrastructure

---

## Architecture

### Cache Strategy

- **Network-First for APIs**: Try cache first, fall back to database on miss
- **Automatic Invalidation**: Cache invalidation on data updates
- **Graceful Degradation**: System works without Redis (direct DB queries)
- **Connection Pooling**: Shared Redis connection across the application

### Key Naming Convention

All cache keys follow the pattern: `byebut:dashboard:{accountId}:{resource}`

```
byebut:dashboard:{accountId}:config          # Dashboard configuration
byebut:dashboard:{accountId}:widgets:{userId} # Widget layout per user
byebut:dashboard:{accountId}:stats           # Overview statistics
byebut:dashboard:{accountId}:devices         # Device list
byebut:dashboard:{accountId}:device:{deviceId} # Single device status
byebut:dashboard:{accountId}:carbon          # Carbon statistics
byebut:dashboard:{accountId}:ecopoints:{memberId} # Eco points balance
byebut:dashboard:{accountId}:challenges      # Challenges list
byebut:dashboard:{accountId}:nft:{memberId}  # NFT collection
```

---

## TTL Configuration

| Resource         | TTL        | Rationale                                         |
| ---------------- | ---------- | ------------------------------------------------- |
| Dashboard Config | 15 minutes | Account settings change infrequently              |
| Widget Layout    | 15 minutes | User customizations are relatively stable         |
| Dashboard Stats  | 15 minutes | Aggregated metrics don't need real-time precision |
| Device Status    | 30 seconds | Device heartbeats update frequently               |
| Carbon Stats     | 5 minutes  | Balance between freshness and DB load             |
| Eco Points       | 10 minutes | Balance updates are moderately frequent           |
| Challenges       | 5 minutes  | Progress updates need to be relatively fresh      |
| NFT Collection   | 10 minutes | Collection changes moderately                     |

---

## Usage Examples

### Dashboard Configuration

```typescript
import {
  getCachedDashboardConfig,
  setCachedDashboardConfig,
  invalidateDashboardConfig,
} from './services/dashboardCache.js';

// GET /api/dashboard/config
async function getDashboardConfig(accountId: string) {
  // Try cache first
  const cached = await getCachedDashboardConfig(accountId);
  if (cached) {
    return cached;
  }

  // Cache miss - fetch from database
  const config = await fetchConfigFromDB(accountId);

  // Populate cache for next request
  await setCachedDashboardConfig(accountId, config);

  return config;
}

// When account settings change
async function updateAccount(accountId: string, updates: any) {
  await updateAccountInDB(accountId, updates);

  // Invalidate cache to force refresh
  await invalidateDashboardConfig(accountId);
}
```

### Widget Layout

```typescript
import {
  getCachedWidgetLayout,
  setCachedWidgetLayout,
  invalidateWidgetLayout,
} from './services/dashboardCache.js';

// GET /api/dashboard/widgets
async function getWidgetLayout(accountId: string, userId: string) {
  const cached = await getCachedWidgetLayout(accountId, userId);
  if (cached) {
    return cached;
  }

  const layout = await fetchLayoutFromDB(accountId, userId);
  await setCachedWidgetLayout(accountId, userId, layout);

  return layout;
}

// PUT /api/dashboard/widgets
async function saveWidgetLayout(accountId: string, userId: string, layout: any) {
  await saveLayoutToDB(accountId, userId, layout);

  // Invalidate user's widget layout
  await invalidateWidgetLayout(accountId, userId);
}
```

### Device Status

```typescript
import {
  getCachedDeviceList,
  setCachedDeviceList,
  getCachedDeviceStatus,
  setCachedDeviceStatus,
  invalidateDeviceCaches,
} from './services/dashboardCache.js';

// GET /api/devices
async function getDevices(accountId: string) {
  const cached = await getCachedDeviceList(accountId);
  if (cached) {
    return cached;
  }

  const devices = await fetchDevicesFromDB(accountId);
  await setCachedDeviceList(accountId, devices);

  return devices;
}

// POST /api/devices/heartbeat
async function updateDeviceHeartbeat(accountId: string, deviceId: string, data: any) {
  await updateHeartbeatInDB(deviceId, data);

  // Update single device cache
  const device = await fetchDeviceFromDB(deviceId);
  await setCachedDeviceStatus(accountId, deviceId, device);

  // Invalidate device list to reflect changes
  await invalidateDeviceCaches(accountId);
}
```

### Dashboard Stats

```typescript
import {
  getCachedDashboardStats,
  setCachedDashboardStats,
  invalidateDashboardStats,
} from './services/dashboardCache.js';

// GET /api/dashboard/stats
async function getDashboardStats(accountId: string) {
  const cached = await getCachedDashboardStats(accountId);
  if (cached) {
    return cached;
  }

  // Aggregate stats from multiple sources
  const stats = {
    devices: await aggregateDeviceStats(accountId),
    screen_time: await aggregateScreenTimeStats(accountId),
    carbon: await aggregateCarbonStats(accountId),
    eco_points: await aggregateEcoPointsStats(accountId),
  };

  await setCachedDashboardStats(accountId, stats);

  return stats;
}

// When any relevant data changes (device status, carbon log, etc.)
async function invalidateStats(accountId: string) {
  await invalidateDashboardStats(accountId);
}
```

### Carbon Stats

```typescript
import {
  getCachedCarbonStats,
  setCachedCarbonStats,
  invalidateCarbonStats,
} from './services/dashboardCache.js';

// POST /api/carbon/log - when new carbon activity logged
async function logCarbonActivity(accountId: string, activity: any) {
  await insertCarbonLogToDB(activity);

  // Invalidate carbon stats to force recalculation
  await invalidateCarbonStats(accountId);
}

// GET /api/carbon/stats
async function getCarbonStats(accountId: string, period: string) {
  const cached = await getCachedCarbonStats(accountId);
  if (cached && cached.period_type === period) {
    return cached;
  }

  const stats = await calculateCarbonStats(accountId, period);
  await setCachedCarbonStats(accountId, stats);

  return stats;
}
```

### Eco Points

```typescript
import {
  getCachedEcoPoints,
  setCachedEcoPoints,
  invalidateEcoPoints,
  invalidateAllEcoPoints,
} from './services/dashboardCache.js';

// GET /api/eco-points/balance
async function getEcoPointsBalance(accountId: string, memberId: string) {
  const cached = await getCachedEcoPoints(accountId, memberId);
  if (cached) {
    return cached;
  }

  const balance = await fetchEcoPointsFromDB(accountId, memberId);
  await setCachedEcoPoints(accountId, memberId, balance);

  return balance;
}

// POST /api/eco-points/transfer (family only)
async function transferEcoPoints(
  accountId: string,
  fromMemberId: string,
  toMemberId: string,
  points: number
) {
  await executeTransferInDB(fromMemberId, toMemberId, points);

  // Invalidate both members' balances
  await invalidateEcoPoints(accountId, fromMemberId);
  await invalidateEcoPoints(accountId, toMemberId);
}

// When challenge completes - award points to all participants
async function awardChallengeRewards(accountId: string) {
  await distributeRewardsInDB(accountId);

  // Invalidate all eco points for the account
  await invalidateAllEcoPoints(accountId);
}
```

### Challenges

```typescript
import {
  getCachedChallenges,
  setCachedChallenges,
  invalidateChallenges,
} from './services/dashboardCache.js';

// GET /api/challenges
async function getChallenges(accountId: string) {
  const cached = await getCachedChallenges(accountId);
  if (cached) {
    return cached;
  }

  const challenges = await fetchChallengesFromDB(accountId);
  await setCachedChallenges(accountId, challenges);

  return challenges;
}

// POST /api/challenges/:id/join
async function joinChallenge(accountId: string, challengeId: string, memberId: string) {
  await addParticipantToDB(challengeId, memberId);

  // Invalidate challenges cache
  await invalidateChallenges(accountId);
}
```

### NFT Collection

```typescript
import {
  getCachedNFTCollection,
  setCachedNFTCollection,
  invalidateNFTCollection,
} from './services/dashboardCache.js';

// GET /api/marketplace/collection
async function getNFTCollection(accountId: string, memberId: string) {
  const cached = await getCachedNFTCollection(accountId, memberId);
  if (cached) {
    return cached;
  }

  const nfts = await fetchNFTsFromDB(accountId, memberId);
  await setCachedNFTCollection(accountId, memberId, nfts);

  return nfts;
}

// POST /api/marketplace/purchase
async function purchaseNFT(
  accountId: string,
  buyerMemberId: string,
  sellerMemberId: string,
  nftId: string
) {
  await executePurchaseInDB(nftId, buyerMemberId, sellerMemberId);

  // Invalidate both buyer and seller NFT caches
  await invalidateNFTCollection(accountId, buyerMemberId);
  await invalidateNFTCollection(accountId, sellerMemberId);

  // Invalidate eco points (purchase deducts points)
  await invalidateEcoPoints(accountId, buyerMemberId);
}
```

### Bulk Operations

```typescript
import { invalidateAllAccountCaches, warmupDashboardCache } from './services/dashboardCache.js';

// When account is deleted or major data migration
async function deleteAccount(accountId: string) {
  await deleteAccountFromDB(accountId);

  // Invalidate all caches for this account
  await invalidateAllAccountCaches(accountId);
}

// Warm up cache after account creation or login
async function warmupCache(accountId: string) {
  const [config, stats, devices, carbon, challenges] = await Promise.all([
    fetchConfigFromDB(accountId),
    fetchStatsFromDB(accountId),
    fetchDevicesFromDB(accountId),
    fetchCarbonFromDB(accountId),
    fetchChallengesFromDB(accountId),
  ]);

  await warmupDashboardCache(accountId, {
    config,
    stats,
    devices,
    carbon,
    challenges,
  });
}
```

---

## Cache Invalidation Strategies

### Event-Driven Invalidation

Invalidate caches immediately when data changes:

```typescript
// Example: Device registration
router.post('/devices/register', async (req, res) => {
  const { accountId, deviceData } = req.body;

  // Register device
  await registerDevice(deviceData);

  // Invalidate relevant caches
  await invalidateDeviceCaches(accountId);
  await invalidateDashboardStats(accountId);
  await invalidateDashboardConfig(accountId); // Device count affects config

  res.json({ success: true });
});
```

### Pattern-Based Invalidation

Invalidate multiple related keys with glob patterns:

```typescript
// Invalidate all widget layouts for an account
await invalidateAllWidgetLayouts(accountId); // Invalidates: dashboard:{accountId}:widgets:*

// Invalidate all eco points for an account
await invalidateAllEcoPoints(accountId); // Invalidates: dashboard:{accountId}:ecopoints:*

// Invalidate all NFT collections for an account
await invalidateAllNFTs(accountId); // Invalidates: dashboard:{accountId}:nft:*
```

### Selective Invalidation

Only invalidate what changed:

```typescript
// Example: Update widget config
async function updateWidgetConfig(
  accountId: string,
  userId: string,
  widgetId: string,
  config: any
) {
  await updateWidgetInDB(widgetId, config);

  // Only invalidate this user's widget layout
  await invalidateWidgetLayout(accountId, userId);

  // Don't invalidate other users' layouts or dashboard config
}
```

---

## Performance Monitoring

### Cache Hit Rates

```typescript
import { checkDashboardCacheHealth } from './services/dashboardCache.js';

// Health check endpoint
router.get('/api/health/cache', async (req, res) => {
  const health = await checkDashboardCacheHealth();

  res.json({
    healthy: health.healthy,
    message: health.message,
    timestamp: new Date().toISOString(),
  });
});
```

### Logging

The service automatically logs cache operations:

- **Cache HIT**: `[DashboardCache] ✅ Cache HIT: dashboard:account-123:config`
- **Cache MISS**: `[DashboardCache] ❌ Cache MISS: dashboard:account-123:config`
- **Cache SET**: `[DashboardCache] ✅ Cached dashboard config: dashboard:account-123:config (TTL: 900s)`
- **Invalidation**: `[DashboardCache] 🗑️ Invalidated dashboard config: account-123`

---

## Error Handling

### Graceful Degradation

The cache service degrades gracefully when Redis is unavailable:

```typescript
// If Redis is down, getCachedX() returns null
const cached = await getCachedDashboardConfig(accountId);
if (!cached) {
  // Falls back to direct database query
  const config = await fetchConfigFromDB(accountId);
  return config;
}
```

### No Exceptions Thrown

Cache operations never throw exceptions:

- `get()` returns `null` on error
- `set()` becomes no-op on error
- `invalidate()` becomes no-op on error

This ensures the application continues working even if Redis fails.

---

## Testing

Comprehensive test suite with 31 tests covering:

- Dashboard configuration caching
- Widget layout caching (per user)
- Dashboard stats caching
- Device status caching (30-second TTL)
- Carbon stats caching (5-minute TTL)
- Eco points caching
- Challenges caching
- NFT collection caching
- Bulk invalidation operations
- Cache warmup
- Health checks
- Key naming conventions
- TTL verification

Run tests:

```bash
npm test -- server/services/dashboardCache.test.ts --run
```

---

## Configuration

### Environment Variables

```bash
# Redis URL (required in production)
REDIS_URL=redis://localhost:6379

# Redis with password
REDIS_URL=redis://:password@localhost:6379

# Redis Cloud (TLS)
REDIS_URL=rediss://:password@host.upstash.io:6379
```

### Production Setup

See [REDIS_SETUP.md](../REDIS_SETUP.md) for production deployment guides:

- Redis Local (Docker)
- Redis Cloud (Upstash, Redis.com)
- AWS ElastiCache
- Google Cloud Memorystore
- Redis Sentinel (High Availability)

---

## Best Practices

### 1. Always Try Cache First

```typescript
// ✅ Good
const cached = await getCachedDashboardConfig(accountId);
if (cached) return cached;
const fresh = await fetchFromDB(accountId);
await setCachedDashboardConfig(accountId, fresh);
return fresh;

// ❌ Bad - always goes to DB
const data = await fetchFromDB(accountId);
await setCachedDashboardConfig(accountId, data); // Pointless caching
return data;
```

### 2. Invalidate After Write

```typescript
// ✅ Good
await updateAccountInDB(accountId, updates);
await invalidateDashboardConfig(accountId); // Ensure next read gets fresh data

// ❌ Bad - stale data in cache
await updateAccountInDB(accountId, updates);
// Cache not invalidated - next read returns old data
```

### 3. Use Selective Invalidation

```typescript
// ✅ Good - only invalidate what changed
await invalidateWidgetLayout(accountId, userId);

// ❌ Bad - invalidates everything unnecessarily
await invalidateAllAccountCaches(accountId);
```

### 4. Cache Aggregated Data

```typescript
// ✅ Good - cache expensive aggregation
const stats = await getCachedDashboardStats(accountId);
if (!stats) {
  const stats = {
    devices: await countDevices(accountId),
    screen_time: await aggregateScreenTime(accountId),
    // ... more aggregations
  };
  await setCachedDashboardStats(accountId, stats);
}

// ❌ Bad - no caching of expensive query
const stats = await aggregateAllStatsFromDB(accountId); // Runs every time
```

### 5. Use Appropriate TTLs

```typescript
// ✅ Good - short TTL for frequently changing data
await setCachedDeviceList(accountId, devices); // 30 seconds TTL

// ❌ Bad - long TTL for rapidly changing data
await setCachedDashboardStats(accountId, stats); // If using 1-hour TTL, stats would be stale
```

---

## Integration with Unified Platform Dashboard

This cache service is designed specifically for the unified platform dashboard (spec: unified-platform-dashboard). It integrates with:

- **Dashboard API** (`/api/dashboard/*`)
- **Device API** (`/api/devices/*`)
- **Carbon Tracking API** (`/api/carbon/*`)
- **NFT Marketplace API** (`/api/marketplace/*`)
- **Challenges API** (`/api/challenges/*`)
- **Eco Points API** (`/api/eco-points/*`)

See task 1.7 in `tasks.md` for implementation details.

---

## Maintenance

### Cache Invalidation Checklist

When adding new features, ensure cache invalidation is implemented:

- [ ] Identify which caches are affected by data changes
- [ ] Add invalidation calls after database writes
- [ ] Test cache hit/miss scenarios
- [ ] Verify stale data doesn't appear after updates
- [ ] Document invalidation strategy in API route

### Monitoring Checklist

- [ ] Monitor cache hit rates (aim for >80%)
- [ ] Monitor Redis memory usage
- [ ] Set up alerts for Redis downtime
- [ ] Track slow queries that could benefit from caching
- [ ] Review TTL settings periodically

---

**Last Updated**: 2026-09-01  
**Version**: 1.0.0  
**Maintained by**: ByeBut Backend Team

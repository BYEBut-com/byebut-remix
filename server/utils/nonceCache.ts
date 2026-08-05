/**
 * Webhook Nonce Cache (LRU) - Replay Attack Prevention
 * 
 * Purpose:
 * - Store webhook nonces in memory with LRU eviction policy
 * - Prevent replay attacks by detecting duplicate webhooks
 * - 10,000 entry capacity with 15-minute TTL
 * 
 * Requirements: P1 - Webhook Security
 */

import { LRUCache } from 'lru-cache';

interface NonceCacheEntry {
  timestamp: number;
  provider: string;
  metadata?: Record<string, any>;
}

interface NonceCacheMetrics {
  hits: number;
  misses: number;
  sets: number;
  duplicates: number;
  evictions: number;
}

// LRU Cache configuration
const CACHE_MAX_SIZE = 10_000; // 10k entries
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

// Create LRU cache instance
const nonceCache = new LRUCache<string, NonceCacheEntry>({
  max: CACHE_MAX_SIZE,
  ttl: CACHE_TTL_MS,
  updateAgeOnGet: false, // Don't reset TTL on access
  updateAgeOnHas: false,
});

// Metrics tracking
const metrics: NonceCacheMetrics = {
  hits: 0,
  misses: 0,
  sets: 0,
  duplicates: 0,
  evictions: 0,
};

/**
 * Generate cache key from provider and nonce
 */
function generateKey(provider: string, nonce: string): string {
  return `${provider}:${nonce}`;
}

/**
 * Store webhook nonce in cache
 * Returns false if nonce already exists (duplicate)
 */
export function storeNonce(
  provider: string,
  nonce: string,
  metadata?: Record<string, any>
): boolean {
  const key = generateKey(provider, nonce);

  // Check if nonce already exists (duplicate detection)
  if (nonceCache.has(key)) {
    metrics.duplicates++;
    console.warn(`[NonceCache] ⚠️  Duplicate nonce detected: ${key}`);
    return false;
  }

  // Store nonce with timestamp
  const entry: NonceCacheEntry = {
    timestamp: Date.now(),
    provider,
    metadata,
  };

  nonceCache.set(key, entry);
  metrics.sets++;

  console.log(`[NonceCache] ✅ Stored nonce: ${key} (size: ${nonceCache.size}/${CACHE_MAX_SIZE})`);
  
  return true;
}

/**
 * Check if nonce exists in cache (without storing)
 */
export function hasNonce(provider: string, nonce: string): boolean {
  const key = generateKey(provider, nonce);
  const exists = nonceCache.has(key);

  if (exists) {
    metrics.hits++;
  } else {
    metrics.misses++;
  }

  return exists;
}

/**
 * Get nonce entry from cache
 */
export function getNonce(provider: string, nonce: string): NonceCacheEntry | undefined {
  const key = generateKey(provider, nonce);
  const entry = nonceCache.get(key);

  if (entry) {
    metrics.hits++;
  } else {
    metrics.misses++;
  }

  return entry;
}

/**
 * Delete nonce from cache (manual cleanup)
 */
export function deleteNonce(provider: string, nonce: string): boolean {
  const key = generateKey(provider, nonce);
  return nonceCache.delete(key);
}

/**
 * Clear all nonces from cache
 */
export function clearCache(): void {
  nonceCache.clear();
  console.log('[NonceCache] 🗑️  Cache cleared');
}

/**
 * Get cache statistics
 */
export function getCacheStats(): {
  size: number;
  maxSize: number;
  ttlMs: number;
  metrics: NonceCacheMetrics;
  hitRate: number;
  duplicateRate: number;
} {
  const totalRequests = metrics.hits + metrics.misses;
  const hitRate = totalRequests > 0 ? (metrics.hits / totalRequests) * 100 : 0;
  const duplicateRate = metrics.sets > 0 
    ? (metrics.duplicates / (metrics.sets + metrics.duplicates)) * 100 
    : 0;

  return {
    size: nonceCache.size,
    maxSize: CACHE_MAX_SIZE,
    ttlMs: CACHE_TTL_MS,
    metrics: { ...metrics },
    hitRate: Math.round(hitRate * 100) / 100,
    duplicateRate: Math.round(duplicateRate * 100) / 100,
  };
}

/**
 * Reset metrics (for testing)
 */
export function resetMetrics(): void {
  metrics.hits = 0;
  metrics.misses = 0;
  metrics.sets = 0;
  metrics.duplicates = 0;
  metrics.evictions = 0;
}

/**
 * Get nonces for a specific provider
 */
export function getNoncesByProvider(provider: string): NonceCacheEntry[] {
  const entries: NonceCacheEntry[] = [];

  for (const [key, entry] of nonceCache.entries()) {
    if (entry.provider === provider) {
      entries.push(entry);
    }
  }

  return entries;
}

/**
 * Get oldest nonce timestamp
 */
export function getOldestNonceAge(): number | null {
  let oldestTimestamp: number | null = null;

  for (const entry of nonceCache.values()) {
    if (oldestTimestamp === null || entry.timestamp < oldestTimestamp) {
      oldestTimestamp = entry.timestamp;
    }
  }

  if (oldestTimestamp === null) {
    return null;
  }

  return Date.now() - oldestTimestamp;
}

/**
 * Health check for nonce cache
 */
export function checkNonceCacheHealth(): {
  status: 'healthy' | 'warning' | 'critical';
  size: number;
  utilization: number;
  oldestAgeMs: number | null;
  metrics: NonceCacheMetrics;
} {
  const stats = getCacheStats();
  const utilization = (stats.size / stats.maxSize) * 100;
  const oldestAgeMs = getOldestNonceAge();

  let status: 'healthy' | 'warning' | 'critical' = 'healthy';

  // Warning if cache is >80% full
  if (utilization > 80) {
    status = 'warning';
  }

  // Critical if cache is >95% full or duplicate rate >10%
  if (utilization > 95 || stats.duplicateRate > 10) {
    status = 'critical';
  }

  return {
    status,
    size: stats.size,
    utilization: Math.round(utilization * 100) / 100,
    oldestAgeMs,
    metrics: stats.metrics,
  };
}

/**
 * Periodic cleanup (optional, LRU handles TTL automatically)
 */
export function performCleanup(): {
  before: number;
  after: number;
  removed: number;
} {
  const sizeBefore = nonceCache.size;
  
  // LRU cache automatically removes expired entries on access
  // Force cleanup by iterating (this triggers TTL checks)
  for (const key of nonceCache.keys()) {
    nonceCache.has(key); // Access triggers TTL check
  }

  const sizeAfter = nonceCache.size;
  const removed = sizeBefore - sizeAfter;

  if (removed > 0) {
    console.log(`[NonceCache] 🗑️  Cleanup removed ${removed} expired entries`);
  }

  return {
    before: sizeBefore,
    after: sizeAfter,
    removed,
  };
}

// ============================================
// AUTO-CLEANUP INTERVAL (every 5 minutes)
// ============================================

let cleanupInterval: NodeJS.Timeout | null = null;

export function startAutoCleanup(intervalMs: number = 5 * 60 * 1000): void {
  if (cleanupInterval) {
    console.warn('[NonceCache] ⚠️  Auto-cleanup already running');
    return;
  }

  cleanupInterval = setInterval(() => {
    performCleanup();
  }, intervalMs);

  console.log(`[NonceCache] ✅ Auto-cleanup started (interval: ${intervalMs}ms)`);
}

export function stopAutoCleanup(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
    console.log('[NonceCache] 🛑 Auto-cleanup stopped');
  }
}

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

process.on('SIGINT', () => {
  console.log('[NonceCache] 🛑 SIGINT received, stopping auto-cleanup...');
  stopAutoCleanup();
});

process.on('SIGTERM', () => {
  console.log('[NonceCache] 🛑 SIGTERM received, stopping auto-cleanup...');
  stopAutoCleanup();
});

// Start auto-cleanup by default
startAutoCleanup();

export default {
  storeNonce,
  hasNonce,
  getNonce,
  deleteNonce,
  clearCache,
  getCacheStats,
  resetMetrics,
  getNoncesByProvider,
  getOldestNonceAge,
  checkNonceCacheHealth,
  performCleanup,
  startAutoCleanup,
  stopAutoCleanup,
};

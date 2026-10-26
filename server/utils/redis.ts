/**
 * Redis Configuration and Utility Functions
 *
 * Purpose:
 * - LRU cache for webhook nonce storage (replay attack prevention)
 * - SHA-256 checksum caching for binary integrity validation
 * - DPA provider status caching (O(1) lookups)
 * - Ed25519 public key caching
 *
 * Requirements: P0/P1 security features
 */

import Redis from 'ioredis';
import { registerRedisCloser } from '../services/redisLifecycle.js';

// Redis client singleton
let redisClient: Redis | null = null;

interface RedisConfig {
  url?: string;
  host?: string;
  port?: number;
  password?: string;
  tls?: boolean;
  maxRetries?: number;
}

/**
 * Initialize Redis client with retry logic
 */
export async function initializeRedis(config?: RedisConfig): Promise<Redis> {
  if (redisClient) {
    return redisClient;
  }

  const redisUrl = config?.url || process.env.REDIS_URL;

  // If no REDIS_URL is configured, don't try to connect
  if (!redisUrl || redisUrl.trim() === '') {
    throw new Error('REDIS_URL not configured');
  }

  const clientConfig: any = {
    host: config?.host || 'localhost',
    port: config?.port || 6379,
    password: config?.password,
    retryStrategy: (times: number) => {
      if (times > (config?.maxRetries || 10)) {
        console.error('[Redis] ❌ Max reconnection attempts reached');
        return null;
      }
      // Exponential backoff: 100ms, 200ms, 400ms, 800ms, ...
      const delay = Math.min(100 * Math.pow(2, times), 5000);
      console.log(`[Redis] 🔄 Reconnecting in ${delay}ms (attempt ${times + 1})`);
      return delay;
    },
  };

  // Parse REDIS_URL if provided
  if (redisUrl && !config?.host) {
    const url = new URL(redisUrl);
    clientConfig.host = url.hostname;
    clientConfig.port = parseInt(url.port) || 6379;
    clientConfig.password = url.password;
  }

  // TLS configuration for production (Upstash, Redis Cloud, etc.)
  if (config?.tls || process.env.REDIS_TLS === 'true') {
    clientConfig.tls = {};
  }

  redisClient = new Redis(clientConfig);

  // Error handling
  redisClient.on('error', (err) => {
    console.error('[Redis] ❌ Client error:', err);
  });

  redisClient.on('connect', () => {
    console.log('[Redis] ✅ Connected successfully');
  });

  redisClient.on('reconnecting', () => {
    console.log('[Redis] 🔄 Reconnecting...');
  });

  redisClient.on('ready', () => {
    console.log('[Redis] ✅ Ready to accept commands');
  });

  return redisClient;
}

/**
 * Get Redis client (lazy initialization)
 * Returns null if REDIS_URL is not configured
 */
export async function getRedisClient(): Promise<Redis | null> {
  if (!process.env.REDIS_URL || process.env.REDIS_URL.trim() === '') {
    return null;
  }

  if (!redisClient) {
    return initializeRedis();
  }
  return redisClient;
}

/**
 * Close Redis connection gracefully
 */
export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
    console.log('[Redis] ✅ Connection closed');
  }
}

registerRedisCloser('utils-redis', closeRedis);

// ============================================
// WEBHOOK NONCE STORAGE (Replay Attack Prevention)
// ============================================

/**
 * Store webhook nonce with TTL (15 minutes)
 * Returns false if nonce already exists (duplicate)
 */
export async function storeWebhookNonce(
  provider: string,
  nonce: string,
  ttlSeconds: number = 900 // 15 minutes
): Promise<boolean> {
  if (!process.env.REDIS_URL) {
    return true;
  }

  const client = await getRedisClient();
  if (!client) {
    throw new Error('Redis client is unavailable while REDIS_URL is configured');
  }
  const key = `webhook:nonce:${provider}:${nonce}`;

  const result = await client.set(key, new Date().toISOString(), 'EX', ttlSeconds, 'NX');

  if (result === 'OK') {
    console.log(`[Redis] ✅ Stored webhook nonce: ${key} (TTL: ${ttlSeconds}s)`);
    return true;
  } else {
    console.warn(`[Redis] ⚠️  Duplicate webhook nonce detected: ${key}`);
    return false;
  }
}

/**
 * Check if webhook nonce exists (without storing)
 */
export async function checkWebhookNonce(provider: string, nonce: string): Promise<boolean> {
  if (!process.env.REDIS_URL) {
    return false;
  }

  const client = await getRedisClient();
  if (!client) {
    throw new Error('Redis client is unavailable while REDIS_URL is configured');
  }
  const key = `webhook:nonce:${provider}:${nonce}`;
  const exists = await client.exists(key);
  return exists === 1;
}

// ============================================
// SHA-256 CHECKSUM CACHING (Binary Integrity)
// ============================================

/**
 * Cache binary checksum with metadata
 */
export async function cacheChecksum(
  platform: string,
  architecture: string,
  version: string,
  checksum: string,
  ttlSeconds: number = 86400 // 24 hours
): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  const key = `checksum:${platform}:${architecture}:${version}`;

  const metadata = {
    checksum,
    cached_at: new Date().toISOString(),
  };

  await client.setex(key, ttlSeconds, JSON.stringify(metadata));
  console.log(
    `[Redis] ✅ Cached checksum: ${key} = ${checksum.substring(0, 16)}... (TTL: ${ttlSeconds}s)`
  );
}

/**
 * Get cached checksum
 */
export async function getCachedChecksum(
  platform: string,
  architecture: string,
  version: string
): Promise<string | null> {
  const client = await getRedisClient();
  if (!client) return null;

  const key = `checksum:${platform}:${architecture}:${version}`;

  const data = await client.get(key);
  if (!data || typeof data !== 'string') return null;

  const metadata = JSON.parse(data) as { checksum: string };
  console.log(`[Redis] ✅ Retrieved cached checksum: ${key}`);
  return metadata.checksum;
}

// ============================================
// DPA PROVIDER STATUS CACHING (GDPR Art. 28)
// ============================================

export interface DPAProviderStatus {
  name: string;
  status: 'signed' | 'expired' | 'unsigned' | 'pending_renewal';
  dpa_expires_at: string | null;
  cached_at: string;
}

/**
 * Cache DPA provider status (O(1) lookup)
 */
export async function cacheDPAStatus(
  providerName: string,
  status: DPAProviderStatus,
  ttlSeconds: number = 300 // 5 minutes
): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  const key = `dpa:status:${providerName}`;

  await client.setex(
    key,
    ttlSeconds,
    JSON.stringify({
      ...status,
      cached_at: new Date().toISOString(),
    })
  );

  console.log(
    `[Redis] ✅ Cached DPA status: ${providerName} = ${status.status} (TTL: ${ttlSeconds}s)`
  );
}

/**
 * Get cached DPA provider status
 */
export async function getCachedDPAStatus(providerName: string): Promise<DPAProviderStatus | null> {
  const client = await getRedisClient();
  if (!client) return null;

  const key = `dpa:status:${providerName}`;

  const data = await client.get(key);
  if (!data || typeof data !== 'string') return null;

  return JSON.parse(data) as DPAProviderStatus;
}

/**
 * Invalidate DPA cache for a provider
 */
export async function invalidateDPACache(providerName: string): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  const key = `dpa:status:${providerName}`;
  await client.del(key);
  console.log(`[Redis] 🗑️  Invalidated DPA cache: ${providerName}`);
}

// ============================================
// ED25519 PUBLIC KEY CACHING (Device Agent Security)
// ============================================

/**
 * Cache Ed25519 public key for device
 */
export async function cachePublicKey(
  deviceId: string,
  publicKey: string,
  ttlSeconds: number = 7776000 // 90 days
): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  const key = `ed25519:pubkey:${deviceId}`;

  await client.setex(
    key,
    ttlSeconds,
    JSON.stringify({
      public_key: publicKey,
      cached_at: new Date().toISOString(),
    })
  );

  console.log(`[Redis] ✅ Cached public key: ${deviceId} (TTL: ${ttlSeconds}s)`);
}

/**
 * Get cached Ed25519 public key
 */
export async function getCachedPublicKey(deviceId: string): Promise<string | null> {
  const client = await getRedisClient();
  if (!client) return null;

  const key = `ed25519:pubkey:${deviceId}`;

  const data = await client.get(key);
  if (!data || typeof data !== 'string') return null;

  const metadata = JSON.parse(data) as { public_key: string };
  return metadata.public_key;
}

/**
 * Invalidate public key cache (after rotation or device reboot)
 */
export async function invalidatePublicKey(deviceId: string): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  const key = `ed25519:pubkey:${deviceId}`;
  await client.del(key);
  console.log(`[Redis] 🗑️  Invalidated public key cache: ${deviceId}`);
}

// ============================================
// HEALTH CHECK
// ============================================

/**
 * Check Redis connection health
 */
export async function checkRedisHealth(): Promise<{
  status: 'healthy' | 'unhealthy';
  latency_ms?: number;
  error?: string;
}> {
  const client = await getRedisClient();
  if (!client) {
    return {
      status: 'unhealthy',
      error: 'REDIS_URL not configured',
    };
  }

  try {
    const start = Date.now();
    await client.ping();
    const latency = Date.now() - start;

    return {
      status: 'healthy',
      latency_ms: latency,
    };
  } catch (error: any) {
    return {
      status: 'unhealthy',
      error: error.message,
    };
  }
}

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

process.on('SIGINT', async () => {
  console.log('[Redis] 🛑 SIGINT received, closing connection...');
  await closeRedis();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('[Redis] 🛑 SIGTERM received, closing connection...');
  await closeRedis();
  process.exit(0);
});

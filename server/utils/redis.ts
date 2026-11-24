/**
 * Redis Configuration and Utility Functions
 *
 * FACHADA sobre el cliente Redis canónico (ioredis) de `../lib/redis.js`.
 * UN solo cliente/conexión por proceso — este módulo ya no crea su propia
 * conexión, solo re-expone las operaciones que los consumidores necesitan
 * (webhook nonces, checksums, DPA status, Ed25519 keys, health check).
 *
 * Purpose:
 * - LRU cache for webhook nonce storage (replay attack prevention)
 * - SHA-256 checksum caching for binary integrity validation
 * - DPA provider status caching (O(1) lookups)
 * - Ed25519 public key caching
 *
 * Requirements: P0/P1 security features
 */

import type Redis from 'ioredis';
import {
  getRedisClient as getCanonicalRedisClient,
} from '../lib/redis.js';
import { logger } from '../services/logger.js';
import { registerRedisCloser } from '../services/redisLifecycle.js';

// Redis client type alias (ioredis — el canónico)
export type { Redis };

interface RedisConfig {
  url?: string;
  host?: string;
  port?: number;
  password?: string;
  tls?: boolean;
  maxRetries?: number;
}

/**
 * Initialize Redis client.
 *
 * NOTA: delega en el singleton canónico de lib/redis (que solo soporta
 * REDIS_URL). La config custom (host/port/password/tls) queda deprecated:
 * si se necesita, configurar REDIS_URL. Se mantiene la firma por
 * compatibilidad — ningún caller productivo pasa `config` hoy.
 */
export async function initializeRedis(_config?: RedisConfig): Promise<Redis> {
  const client = getCanonicalRedisClient();
  if (!client) {
    throw new Error('REDIS_URL not configured');
  }
  return client;
}

/**
 * Get Redis client (delegates to the canonical singleton in lib/redis).
 * Returns null if REDIS_URL is not configured.
 */
export async function getRedisClient(): Promise<Redis | null> {
  return getCanonicalRedisClient();
}

/**
 * Close Redis connection gracefully.
 * NO-OP: el cliente es el singleton compartido de lib/redis — su conexión
 * se cierra vía `closeRedis()` de lib/redis (registerRedisCloser('lib-redis')).
 * Se mantiene la firma por compatibilidad con consumidores existentes.
 */
export async function closeRedis(): Promise<void> {
  // Intencionalmente no cierra el cliente compartido.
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
  if (!process.env.REDIS_URL || process.env.REDIS_URL.trim() === '') {
    return true;
  }

  const client = await getRedisClient();
  if (!client) {
    throw new Error('Redis client is unavailable while REDIS_URL is configured');
  }
  const key = `webhook:nonce:${provider}:${nonce}`;

  const result = await client.set(key, new Date().toISOString(), 'EX', ttlSeconds, 'NX');

  if (result === 'OK') {
    logger.info(`[Redis] ✅ Stored webhook nonce: ${key} (TTL: ${ttlSeconds}s)`);
    return true;
  } else {
    logger.warn(`[Redis] ⚠️  Duplicate webhook nonce detected: ${key}`);
    return false;
  }
}

/**
 * Check if webhook nonce exists (without storing)
 */
export async function checkWebhookNonce(provider: string, nonce: string): Promise<boolean> {
  if (!process.env.REDIS_URL || process.env.REDIS_URL.trim() === '') {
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
  logger.info(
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
  logger.info(`[Redis] ✅ Retrieved cached checksum: ${key}`);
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

  logger.info(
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
  logger.info(`[Redis] 🗑️  Invalidated DPA cache: ${providerName}`);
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

  logger.info(`[Redis] ✅ Cached public key: ${deviceId} (TTL: ${ttlSeconds}s)`);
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
  logger.info(`[Redis] 🗑️  Invalidated public key cache: ${deviceId}`);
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

// El cierre real del cliente compartido lo maneja lib/redis (SIGINT/SIGTERM
// ya los registra redisLifecycle vía closeRedis de lib/redis). Acá solo se
// mantiene el handler por compatibilidad; el process.exit(0) se preserva.
process.on('SIGINT', async () => {
  logger.info('[Redis] 🛑 SIGINT received');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('[Redis] 🛑 SIGTERM received');
  process.exit(0);
});

/**
 * Cache Operations - Specialized Functions for Nonce and Checksum Caching
 * 
 * Purpose:
 * - Provide high-level functions for common cache operations
 * - Nonce storage for replay attack prevention
 * - Checksum caching for binary integrity verification
 * - DPA provider status caching
 * 
 * Requirements: 9.2, 9.5, 6.4
 */

import { getCacheService } from './cacheService.js';

// ============================================
// NONCE STORAGE (Replay Attack Prevention)
// ============================================

/**
 * Store webhook nonce with TTL (15 minutes default)
 * Returns false if nonce already exists (duplicate)
 * 
 * @param provider - Provider name (e.g., 'stripe', 'mercadopago')
 * @param nonce - Unique nonce/signature from webhook
 * @param ttlSeconds - TTL in seconds (default: 900 = 15 minutes)
 * @returns true if stored successfully, false if duplicate
 */
export async function storeWebhookNonce(
  provider: string,
  nonce: string,
  ttlSeconds: number = 900
): Promise<boolean> {
  const cache = getCacheService();
  const key = `webhook:nonce:${provider}:${nonce}`;
  
  const stored = await cache.setNX(key, {
    provider,
    nonce,
    timestamp: new Date().toISOString(),
  }, ttlSeconds);

  if (!stored) {
    console.warn(`[CacheOps] ⚠️  Duplicate nonce detected: ${provider}:${nonce}`);
  }

  return stored;
}

/**
 * Check if webhook nonce exists (without storing)
 * 
 * @param provider - Provider name
 * @param nonce - Nonce to check
 * @returns true if nonce exists (duplicate), false if fresh
 */
export async function hasWebhookNonce(
  provider: string,
  nonce: string
): Promise<boolean> {
  const cache = getCacheService();
  const key = `webhook:nonce:${provider}:${nonce}`;
  return cache.has(key);
}

/**
 * Delete webhook nonce manually (for testing or cleanup)
 * 
 * @param provider - Provider name
 * @param nonce - Nonce to delete
 * @returns true if deleted, false if not found
 */
export async function deleteWebhookNonce(
  provider: string,
  nonce: string
): Promise<boolean> {
  const cache = getCacheService();
  const key = `webhook:nonce:${provider}:${nonce}`;
  return cache.delete(key);
}

// ============================================
// CHECKSUM CACHING (Binary Integrity)
// ============================================

export interface ChecksumMetadata {
  checksum: string;
  platform: string;
  architecture: string;
  version: string;
  file_size?: number;
  cached_at: string;
}

/**
 * Cache binary checksum with metadata
 * 
 * @param platform - Platform name (e.g., 'windows', 'linux', 'macos')
 * @param architecture - Architecture (e.g., 'x64', 'arm64')
 * @param version - Binary version (e.g., '1.0.0')
 * @param checksum - SHA-256 checksum
 * @param ttlSeconds - TTL in seconds (default: 86400 = 24 hours)
 * @param fileSize - Optional file size in bytes
 */
export async function cacheChecksum(
  platform: string,
  architecture: string,
  version: string,
  checksum: string,
  ttlSeconds: number = 86400,
  fileSize?: number
): Promise<void> {
  const cache = getCacheService();
  const key = `checksum:${platform}:${architecture}:${version}`;
  
  const metadata: ChecksumMetadata = {
    checksum,
    platform,
    architecture,
    version,
    file_size: fileSize,
    cached_at: new Date().toISOString(),
  };

  await cache.set(key, metadata, ttlSeconds);
  console.log(`[CacheOps] ✅ Cached checksum: ${platform}/${architecture}/${version}`);
}

/**
 * Get cached checksum for binary
 * 
 * @param platform - Platform name
 * @param architecture - Architecture
 * @param version - Binary version
 * @returns Checksum metadata or null if not cached
 */
export async function getCachedChecksum(
  platform: string,
  architecture: string,
  version: string
): Promise<ChecksumMetadata | null> {
  const cache = getCacheService();
  const key = `checksum:${platform}:${architecture}:${version}`;
  
  const metadata = await cache.get<ChecksumMetadata>(key);
  
  if (metadata) {
    console.log(`[CacheOps] ✅ Retrieved cached checksum: ${platform}/${architecture}/${version}`);
  }
  
  return metadata;
}

/**
 * Invalidate checksum cache for a specific binary
 * 
 * @param platform - Platform name
 * @param architecture - Architecture
 * @param version - Binary version
 * @returns true if deleted, false if not found
 */
export async function invalidateChecksum(
  platform: string,
  architecture: string,
  version: string
): Promise<boolean> {
  const cache = getCacheService();
  const key = `checksum:${platform}:${architecture}:${version}`;
  
  const deleted = await cache.delete(key);
  
  if (deleted) {
    console.log(`[CacheOps] 🗑️  Invalidated checksum: ${platform}/${architecture}/${version}`);
  }
  
  return deleted;
}

// ============================================
// DPA PROVIDER STATUS CACHING (GDPR Art. 28)
// ============================================

export interface DPAProviderStatus {
  name: string;
  status: 'signed' | 'expired' | 'unsigned' | 'pending_renewal';
  dpa_signed_at: string | null;
  dpa_expires_at: string | null;
  dpa_version: string | null;
  dpa_document_url: string | null;
  cached_at: string;
}

/**
 * Cache DPA provider status (O(1) lookup)
 * 
 * @param providerName - Provider name (e.g., 'sendgrid', 'stripe', 'cloudflare')
 * @param status - DPA status object
 * @param ttlSeconds - TTL in seconds (default: 300 = 5 minutes)
 */
export async function cacheDPAStatus(
  providerName: string,
  status: Omit<DPAProviderStatus, 'cached_at'>,
  ttlSeconds: number = 300
): Promise<void> {
  const cache = getCacheService();
  const key = `dpa:status:${providerName}`;
  
  const fullStatus: DPAProviderStatus = {
    ...status,
    cached_at: new Date().toISOString(),
  };

  await cache.set(key, fullStatus, ttlSeconds);
  console.log(`[CacheOps] ✅ Cached DPA status: ${providerName} = ${status.status}`);
}

/**
 * Get cached DPA provider status
 * 
 * @param providerName - Provider name
 * @returns DPA status or null if not cached
 */
export async function getCachedDPAStatus(
  providerName: string
): Promise<DPAProviderStatus | null> {
  const cache = getCacheService();
  const key = `dpa:status:${providerName}`;
  
  return cache.get<DPAProviderStatus>(key);
}

/**
 * Invalidate DPA cache for a provider (after status update)
 * 
 * @param providerName - Provider name
 * @returns true if deleted, false if not found
 */
export async function invalidateDPACache(providerName: string): Promise<boolean> {
  const cache = getCacheService();
  const key = `dpa:status:${providerName}`;
  
  const deleted = await cache.delete(key);
  
  if (deleted) {
    console.log(`[CacheOps] 🗑️  Invalidated DPA cache: ${providerName}`);
  }
  
  return deleted;
}

// ============================================
// ED25519 PUBLIC KEY CACHING (Device Security)
// ============================================

export interface PublicKeyMetadata {
  public_key: string;
  device_id: string;
  cached_at: string;
  expires_at: string;
}

/**
 * Cache Ed25519 public key for device
 * 
 * @param deviceId - Device identifier
 * @param publicKey - Ed25519 public key (hex or base64)
 * @param ttlSeconds - TTL in seconds (default: 7776000 = 90 days)
 */
export async function cachePublicKey(
  deviceId: string,
  publicKey: string,
  ttlSeconds: number = 7776000
): Promise<void> {
  const cache = getCacheService();
  const key = `ed25519:pubkey:${deviceId}`;
  
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
  
  const metadata: PublicKeyMetadata = {
    public_key: publicKey,
    device_id: deviceId,
    cached_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
  };

  await cache.set(key, metadata, ttlSeconds);
  console.log(`[CacheOps] ✅ Cached public key: ${deviceId}`);
}

/**
 * Get cached Ed25519 public key
 * 
 * @param deviceId - Device identifier
 * @returns Public key metadata or null if not cached
 */
export async function getCachedPublicKey(
  deviceId: string
): Promise<PublicKeyMetadata | null> {
  const cache = getCacheService();
  const key = `ed25519:pubkey:${deviceId}`;
  
  return cache.get<PublicKeyMetadata>(key);
}

/**
 * Invalidate public key cache (after rotation or device reboot)
 * 
 * @param deviceId - Device identifier
 * @returns true if deleted, false if not found
 */
export async function invalidatePublicKey(deviceId: string): Promise<boolean> {
  const cache = getCacheService();
  const key = `ed25519:pubkey:${deviceId}`;
  
  const deleted = await cache.delete(key);
  
  if (deleted) {
    console.log(`[CacheOps] 🗑️  Invalidated public key cache: ${deviceId}`);
  }
  
  return deleted;
}

// ============================================
// CACHE HEALTH AND METRICS
// ============================================

/**
 * Get cache health status
 */
export async function getCacheHealthStatus() {
  const cache = getCacheService();
  return cache.healthCheck();
}

/**
 * Get cache metrics and statistics
 */
export function getCacheMetrics() {
  const cache = getCacheService();
  return {
    metrics: cache.getMetrics(),
    hitRate: cache.getHitRate(),
  };
}

/**
 * Clear all cache entries (for testing or manual cleanup)
 */
export async function clearAllCache(): Promise<void> {
  const cache = getCacheService();
  await cache.clear();
  console.log('[CacheOps] 🗑️  All cache cleared');
}

// ============================================
// EXPORTS
// ============================================

export default {
  // Nonce operations
  storeWebhookNonce,
  hasWebhookNonce,
  deleteWebhookNonce,
  
  // Checksum operations
  cacheChecksum,
  getCachedChecksum,
  invalidateChecksum,
  
  // DPA operations
  cacheDPAStatus,
  getCachedDPAStatus,
  invalidateDPACache,
  
  // Public key operations
  cachePublicKey,
  getCachedPublicKey,
  invalidatePublicKey,
  
  // Health and metrics
  getCacheHealthStatus,
  getCacheMetrics,
  clearAllCache,
};

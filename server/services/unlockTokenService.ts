/**
 * ByeBut Backend - Unlock Token Service
 *
 * Manages short-lived unlock tokens for heartbeat-based device enforcement.
 * Tokens are stored as SHA-256 hashes only (never plaintext).
 *
 * Security features:
 * - Short TTL (45-90 seconds default)
 * - Token hash only (never plaintext)
 * - One valid token per device at a time
 * - Automatic cleanup of expired tokens
 * - Audit logging for all operations
 */

import crypto from 'crypto';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { auditLog, extractIp } from './auditLogger.js';
import { deviceRepository } from '../repositories/index.js';

export interface UnlockToken {
  id: string;
  device_id: string;
  token_hash: string;
  expires_at: string;
  created_at: string;
  last_heartbeat_at: string;
}

export interface HeartbeatResponse {
  status: 'allowed' | 'locked';
  token?: string;
  expires_at?: string;
  reason?: string;
  last_heartbeat_at?: string;
}

export interface TokenVerificationResult {
  allowed: boolean;
  reason?: string;
  token?: UnlockToken;
}

// Default TTL for unlock tokens (60 seconds)
const DEFAULT_TTL_SECONDS = 60;
const MAX_TTL_SECONDS = 90;
const MIN_TTL_SECONDS = 45;



/**
 * Generate a cryptographically secure random token
 */
function generateSecureToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Hash a token using SHA-256
 */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Issue a new unlock token for a device
 * @param deviceId - The device UUID (id from devices_unified, NOT device_id TEXT)
 * @param ttlSeconds - Time-to-live in seconds (default: 60, max: 90)
 * @param userId - User ID for audit logging (optional)
 * @param ipAddress - IP address for audit logging (optional)
 * @param userAgent - User agent for audit logging (optional)
 * @returns The plaintext token (only returned once, on issuance)
 * 
 * IMPORTANT: Pass device.id (UUID), not device.device_id (TEXT).
 * This function inserts into device_unlock_tokens.device_id which is UUID FK to devices_unified.id
 */
export async function issueUnlockToken(
  deviceId: string,
  ttlSeconds: number = DEFAULT_TTL_SECONDS,
  userId?: string,
  ipAddress?: string,
  userAgent?: string
): Promise<string> {
  // Validate TTL
  if (ttlSeconds < MIN_TTL_SECONDS || ttlSeconds > MAX_TTL_SECONDS) {
    throw new Error(`TTL must be between ${MIN_TTL_SECONDS} and ${MAX_TTL_SECONDS} seconds`);
  }

  // Generate secure token
  const token = generateSecureToken();
  const tokenHash = hashToken(token);
  
  // Calculate expiration
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

  // Delete any existing tokens for this device (one token per device)
  await supabaseAdmin
    .from('device_unlock_tokens')
    .delete()
    .eq('device_id', deviceId);

  // Insert new token
  const { error } = await supabaseAdmin
    .from('device_unlock_tokens')
    .insert({
      device_id: deviceId,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

  if (error) {
    logger.error('[UnlockTokenService] Failed to issue token', {
      error,
      errorCode: (error as any).code,
      errorMessage: (error as any).message,
      errorDetails: process.env.NODE_ENV !== 'production' ? (error as any).details : undefined,
    }, { deviceId });
    throw new Error('Failed to issue unlock token');
  }

  // Update enforcement status to unlocked
  try {
    await deviceRepository.updateEnforcementStatus(deviceId, 'unlocked');
    logger.info('[UnlockTokenService] Enforcement status updated to unlocked', { deviceId });
  } catch (err) {
    logger.error('[UnlockTokenService] Failed to update enforcement status', err, { deviceId });
    // Don't throw - token issuance is the critical part
  }

  // Audit log
  if (userId) {
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'unlock_token_issued',
      ipAddress: ipAddress || null,
      userAgent: userAgent || null,
      success: true,
      additionalMetadata: {
        device_id: deviceId,
        ttl_seconds: ttlSeconds,
        expires_at: expiresAt,
      },
    });
  }

  logger.info('[UnlockTokenService] Token issued', { deviceId, ttlSeconds, expiresAt });

  // Return plaintext token (only once)
  return token;
}

/**
 * Verify if a device is allowed (has valid, non-expired token)
 * @param deviceId - The device UUID
 * @returns Verification result
 */
export async function isDeviceAllowed(deviceId: string): Promise<TokenVerificationResult> {
  // Get the most recent token for this device
  const { data: token, error } = await supabaseAdmin
    .from('device_unlock_tokens')
    .select('*')
    .eq('device_id', deviceId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !token) {
    logger.debug('[UnlockTokenService] No token found for device', { deviceId });
    return {
      allowed: false,
      reason: 'No valid unlock token exists',
    };
  }

  // Check if token is expired
  const now = new Date();
  const expiresAt = new Date(token.expires_at);
  
  if (now > expiresAt) {
    logger.debug('[UnlockTokenService] Token expired', { deviceId, expiresAt: token.expires_at });
    
    // Clean up expired token
    await supabaseAdmin
      .from('device_unlock_tokens')
      .delete()
      .eq('id', token.id);
    
    return {
      allowed: false,
      reason: 'Unlock token has expired',
    };
  }

  logger.debug('[UnlockTokenService] Token valid', { deviceId, expiresAt: token.expires_at });
  
  return {
    allowed: true,
    token,
  };
}

/**
 * Invalidate (delete) the unlock token for a device
 * @param deviceId - The device ID (VARCHAR in database)
 * @param userId - User ID for audit logging (optional)
 * @param reason - Reason for invalidation (optional)
 */
export async function invalidateToken(
  deviceId: string,
  userId?: string,
  reason: string = 'manual_invalidation'
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('device_unlock_tokens')
    .delete()
    .eq('device_id', deviceId);

  if (error) {
    logger.error('[UnlockTokenService] Failed to invalidate token', error, { deviceId });
    throw new Error('Failed to invalidate unlock token');
  }

  // Update enforcement status to locked
  try {
    await deviceRepository.updateEnforcementStatus(deviceId, 'locked');
    logger.info('[UnlockTokenService] Enforcement status updated to locked', { deviceId });
  } catch (err) {
    logger.error('[UnlockTokenService] Failed to update enforcement status', err, { deviceId });
    // Don't throw - token invalidation is the critical part
  }

  // Audit log
  if (userId) {
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'unlock_token_invalidated',
      ipAddress: null,
      userAgent: null,
      success: true,
      additionalMetadata: {
        device_id: deviceId,
        reason,
      },
    });
  }

  logger.info('[UnlockTokenService] Token invalidated', { deviceId, reason });
}

/**
 * Process heartbeat and renew token if device is allowed
 * @param deviceId - The device UUID
 * @param currentTokenHash - Hash of the current token being presented
 * @param deviceStatus - Current device status (active/paused)
 * @param hasLockDecision - Whether device has an active LOCK_DEVICE decision
 * @returns Heartbeat response
 */
export async function processHeartbeat(
  deviceId: string,
  currentTokenHash: string,
  deviceStatus: 'active' | 'paused' = 'active',
  hasLockDecision: boolean = false
): Promise<HeartbeatResponse> {
  // Check if device is paused or has lock decision
  if (deviceStatus === 'paused' || hasLockDecision) {
    const reason = deviceStatus === 'paused' 
      ? 'Device is paused by parent' 
      : 'Device has active LOCK_DEVICE decision from Swarm';
    
    logger.info('[UnlockTokenService] Heartbeat rejected - device locked', { 
      deviceId, 
      deviceStatus, 
      hasLockDecision,
      reason 
    });
    
    // Invalidate any existing token
    await invalidateToken(deviceId);
    
    return {
      status: 'locked',
      reason,
    };
  }

  // Get current token from database
  const { data: existingToken, error } = await supabaseAdmin
    .from('device_unlock_tokens')
    .select('*')
    .eq('device_id', deviceId)
    .single();

  // If no token exists or token doesn't match, issue a new one
  const storedHash = (!error && existingToken) ? existingToken.token_hash : null;
  if (!storedHash || storedHash !== currentTokenHash) {
    logger.info('[UnlockTokenService] Issuing new token on heartbeat', { deviceId });
    
    try {
      const newToken = await issueUnlockToken(deviceId, DEFAULT_TTL_SECONDS);
      const expiresAt = new Date(Date.now() + DEFAULT_TTL_SECONDS * 1000).toISOString();
      
      return {
        status: 'allowed',
        token: newToken,
        expires_at: expiresAt,
        last_heartbeat_at: new Date().toISOString(),
      };
    } catch (err) {
      logger.error('[UnlockTokenService] Failed to issue token on heartbeat', err, { deviceId });
      return {
        status: 'locked',
        reason: 'Failed to issue unlock token',
      };
    }
  }

  // Check if existing token is expired
  const now = new Date();
  let tokenExpired = false;
  if (!error && existingToken) {
    const expiresAt = new Date(existingToken.expires_at);
    tokenExpired = now > expiresAt;
  }

  if (tokenExpired) {
    logger.info('[UnlockTokenService] Existing token expired, issuing new one', { deviceId });
    
    // Delete expired token
    if (!error && existingToken) {
      await supabaseAdmin
        .from('device_unlock_tokens')
        .delete()
        .eq('id', existingToken.id);
    }
    
    // Issue new token
    try {
      const newToken = await issueUnlockToken(deviceId, DEFAULT_TTL_SECONDS);
      const newExpiresAt = new Date(Date.now() + DEFAULT_TTL_SECONDS * 1000).toISOString();
      
      return {
        status: 'allowed',
        token: newToken,
        expires_at: newExpiresAt,
        last_heartbeat_at: new Date().toISOString(),
      };
    } catch (err) {
      logger.error('[UnlockTokenService] Failed to issue new token after expiration', err, { deviceId });
      return {
        status: 'locked',
        reason: 'Failed to renew expired token',
      };
    }
  }

  // Update last heartbeat timestamp (only if Supabase record exists)
  if (!error && existingToken) {
    await supabaseAdmin
      .from('device_unlock_tokens')
      .update({ last_heartbeat_at: new Date().toISOString() })
      .eq('id', existingToken.id);
  }

  // Renew token (issue new one) to maintain short TTL
  logger.debug('[UnlockTokenService] Renewing token on heartbeat', { deviceId });
  
  try {
    const newToken = await issueUnlockToken(deviceId, DEFAULT_TTL_SECONDS);
    const newExpiresAt = new Date(Date.now() + DEFAULT_TTL_SECONDS * 1000).toISOString();
    
    return {
      status: 'allowed',
      token: newToken,
      expires_at: newExpiresAt,
      last_heartbeat_at: new Date().toISOString(),
    };
  } catch (err) {
    logger.error('[UnlockTokenService] Failed to renew token on heartbeat', err, { deviceId });
    
    return {
      status: 'locked',
      reason: 'Failed to renew token',
    };
  }
}

/**
 * Clean up expired tokens (should be called periodically)
 * @returns Number of tokens deleted
 */
export async function cleanupExpiredTokens(): Promise<number> {
  const { data, error } = await supabaseAdmin.rpc('cleanup_expired_unlock_tokens');
  
  if (error) {
    logger.error('[UnlockTokenService] Failed to cleanup expired tokens', error);
    return 0;
  }
  
  const deletedCount = data || 0;
  if (deletedCount > 0) {
    logger.info('[UnlockTokenService] Cleaned up expired tokens', { count: deletedCount });
  }
  
  return deletedCount;
}

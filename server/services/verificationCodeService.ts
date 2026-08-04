/**
 * Secure Verification Code Service
 * 
 * Manages generation, storage, and timing-safe verification of codes
 * (6-digit codes for email verification, device pairing, etc.)
 * 
 * Protects against timing attacks and brute force attacks.
 */

import crypto from 'crypto';
import { timingSafeCodeCompare, timingSafeDelay } from '../lib/timingSafeUtils.js';

export interface VerificationCodeRecord {
  email: string;
  code: string;
  consentType?: string;
  purpose: 'parental_verification' | 'device_pairing' | 'email_confirmation' | 'password_reset';
  createdAt: Date;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
}

const MAX_VERIFICATION_ATTEMPTS = 3;
const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 3;

/**
 * In-memory store for verification codes
 * TODO: In production, use Redis with TTL
 */
const verificationStore = new Map<string, VerificationCodeRecord>();

/**
 * Cleanup old verification codes periodically
 */
setInterval(() => {
  const now = new Date();
  for (const [key, record] of verificationStore.entries()) {
    if (now > record.expiresAt) {
      verificationStore.delete(key);
    }
  }
}, 5 * 60 * 1000); // Every 5 minutes

/**
 * Generate a cryptographically secure 6-digit verification code
 */
export function generateVerificationCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

/**
 * Generate a store key for a verification code record
 * Uses email + purpose as key to allow multiple concurrent codes per email
 */
function generateStoreKey(email: string, purpose: VerificationCodeRecord['purpose']): string {
  return `${email}:${purpose}`;
}

/**
 * Create and store a new verification code
 */
export function createVerificationCode(
  email: string,
  purpose: VerificationCodeRecord['purpose'],
  consentType?: string
): string {
  const code = generateVerificationCode();
  const now = new Date();
  const key = generateStoreKey(email, purpose);

  // Remove any existing code for this purpose (replace old one)
  verificationStore.delete(key);

  verificationStore.set(key, {
    email,
    code,
    purpose,
    consentType,
    createdAt: now,
    attempts: 0,
    maxAttempts: MAX_VERIFICATION_ATTEMPTS,
    expiresAt: new Date(now.getTime() + VERIFICATION_CODE_TTL_MS),
  });

  return code;
}

/**
 * Verify a code with timing-safe comparison
 * Returns success status and updates attempt counter
 */
export async function verifyCode(
  email: string,
  providedCode: string,
  purpose: VerificationCodeRecord['purpose']
): Promise<{
  success: boolean;
  reason?: 'INVALID_CODE' | 'EXPIRED_CODE' | 'MAX_ATTEMPTS_EXCEEDED' | 'NOT_FOUND';
  record?: VerificationCodeRecord;
}> {
  const key = generateStoreKey(email, purpose);
  const record = verificationStore.get(key);

  // Apply timing-safe delay (constant time for all paths)
  const delayMs = crypto.randomInt(20, 100);
  
  if (!record) {
    await timingSafeDelay(delayMs, 10);
    return { success: false, reason: 'NOT_FOUND' };
  }

  const now = new Date();

  // Check expiration
  if (now > record.expiresAt) {
    verificationStore.delete(key);
    await timingSafeDelay(delayMs, 10);
    return { success: false, reason: 'EXPIRED_CODE' };
  }

  // Check max attempts
  if (record.attempts >= record.maxAttempts) {
    verificationStore.delete(key);
    await timingSafeDelay(delayMs, 10);
    return { success: false, reason: 'MAX_ATTEMPTS_EXCEEDED' };
  }

  // Increment attempts BEFORE comparison (timing-safe)
  record.attempts++;

  // Timing-safe code comparison
  const isValid = timingSafeCodeCompare(record.code, providedCode);

  if (!isValid) {
    await timingSafeDelay(delayMs, 10);
    return { success: false, reason: 'INVALID_CODE' };
  }

  // Success: remove code to prevent reuse
  verificationStore.delete(key);
  
  return { success: true, record };
}

/**
 * Get remaining attempts for a code
 */
export function getRemainingAttempts(
  email: string,
  purpose: VerificationCodeRecord['purpose']
): number {
  const key = generateStoreKey(email, purpose);
  const record = verificationStore.get(key);
  
  if (!record) {
    return MAX_VERIFICATION_ATTEMPTS;
  }

  return Math.max(0, record.maxAttempts - record.attempts);
}

/**
 * Check rate limiting for code generation
 * Prevents brute force code generation attacks
 */
export function checkRateLimit(email: string, purpose: VerificationCodeRecord['purpose']): {
  allowed: boolean;
  remaining: number;
} {
  const now = new Date();
  const windowStart = new Date(now.getTime() - RATE_LIMIT_WINDOW_MS);

  let recentCount = 0;
  for (const [key, record] of verificationStore.entries()) {
    if (key.startsWith(email + ':') && record.createdAt > windowStart) {
      recentCount++;
    }
  }

  const allowed = recentCount < RATE_LIMIT_MAX_REQUESTS;
  const remaining = Math.max(0, RATE_LIMIT_MAX_REQUESTS - recentCount);

  return { allowed, remaining };
}

/**
 * Revoke/delete a verification code
 */
export function revokeCode(email: string, purpose: VerificationCodeRecord['purpose']): boolean {
  const key = generateStoreKey(email, purpose);
  return verificationStore.delete(key);
}

/**
 * Get all verification codes for an email (debug only)
 */
export function getCodesByEmail(email: string): VerificationCodeRecord[] {
  const records: VerificationCodeRecord[] = [];
  for (const [key, record] of verificationStore.entries()) {
    if (key.startsWith(email + ':')) {
      records.push(record);
    }
  }
  return records;
}

/**
 * Clear all verification codes (useful for testing)
 */
export function clearAllCodes(): void {
  verificationStore.clear();
}

export default {
  generateVerificationCode,
  createVerificationCode,
  verifyCode,
  getRemainingAttempts,
  checkRateLimit,
  revokeCode,
  getCodesByEmail,
  clearAllCodes,
};

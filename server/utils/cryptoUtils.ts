/**
 * Cryptography Utilities
 * 
 * Purpose:
 * - Ed25519 signature verification for device agent commands
 * - SHA-256 checksum computation for binary integrity
 * - Timing-safe comparison utilities
 * 
 * Requirements: P0 - Device Agent Security
 */

import crypto from 'crypto';
import { Readable } from 'stream';

// ============================================
// TIMING-SAFE COMPARISON (P1 - Webhook Security)
// ============================================

/**
 * Timing-safe string comparison
 * Prevents timing attacks by ensuring constant-time comparison
 */
export function timingSafeEqual(a: string, b: string): boolean {
  // Pad strings to same length to prevent length-based timing attacks
  const maxLen = Math.max(a.length, b.length);
  const bufferA = Buffer.from(a.padEnd(maxLen, '\0'), 'utf8');
  const bufferB = Buffer.from(b.padEnd(maxLen, '\0'), 'utf8');

  try {
    // crypto.timingSafeEqual throws if lengths differ (shouldn't happen with padding)
    const result = crypto.timingSafeEqual(bufferA, bufferB);
    // Also check original lengths match
    return result && a.length === b.length;
  } catch (error) {
    // If comparison fails, return false
    return false;
  }
}

/**
 * Add random timing delay to prevent timing analysis
 * Adds 20-100ms random jitter
 */
export async function addTimingDelay(minMs: number = 20, maxMs: number = 100): Promise<void> {
  const delay = crypto.randomInt(minMs, maxMs + 1);
  await new Promise(resolve => setTimeout(resolve, delay));
}

/**
 * Timing-safe code comparison with automatic delay
 * Used for verification code validation
 */
export async function timingSafeCodeCompare(
  provided: string,
  expected: string
): Promise<boolean> {
  const result = timingSafeEqual(provided, expected);
  
  // Add random delay regardless of result to prevent timing attacks
  await addTimingDelay();
  
  return result;
}

// ============================================
// SHA-256 CHECKSUM (P0 - Binary Integrity)
// ============================================

/**
 * Compute SHA-256 hash of a string
 */
export function sha256(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

/**
 * Compute SHA-256 hash of a buffer
 */
export function sha256Buffer(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Compute SHA-256 checksum of a file stream or buffer
 * Returns promise with hex-encoded hash
 * 
 * @param input - Readable stream or Buffer
 * @returns Promise<string> - SHA-256 hash as hex string
 */
export async function computeFileChecksum(
  input: Readable | Buffer
): Promise<string> {
  // If it's a buffer, hash directly
  if (Buffer.isBuffer(input)) {
    return sha256Buffer(input);
  }

  // Otherwise, it's a stream
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    
    input.on('data', (chunk) => {
      hash.update(chunk);
    });
    
    input.on('end', () => {
      resolve(hash.digest('hex'));
    });
    
    input.on('error', (error) => {
      reject(error);
    });
  });
}

/**
 * Verify checksum matches expected value (timing-safe)
 */
export function verifyChecksum(computed: string, expected: string): boolean {
  return timingSafeEqual(computed.toLowerCase(), expected.toLowerCase());
}

// ============================================
// ED25519 SIGNATURE VERIFICATION (P0 - Device Agent Security)
// ============================================

/**
 * Verify Ed25519 signature using crypto.verify
 * 
 * Note: Node.js crypto module supports Ed25519 natively since v12
 * For older versions or additional features, consider using tweetnacl or @stablelib/ed25519
 */
export function verifyEd25519Signature(
  publicKeyHex: string,
  message: string | Buffer,
  signatureHex: string
): boolean {
  try {
    // Convert hex strings to buffers
    const publicKeyBuffer = Buffer.from(publicKeyHex, 'hex');
    const signatureBuffer = Buffer.from(signatureHex, 'hex');
    const messageBuffer = Buffer.isBuffer(message) ? message : Buffer.from(message, 'utf8');

    // Create public key object
    const publicKey = crypto.createPublicKey({
      key: publicKeyBuffer,
      format: 'der',
      type: 'spki',
    });

    // Verify signature (constant-time)
    const isValid = crypto.verify(
      null, // Ed25519 doesn't use hash algorithm
      messageBuffer,
      publicKey,
      signatureBuffer
    );

    return isValid;
  } catch (error: any) {
    console.error('[Crypto] ❌ Ed25519 verification failed:', error.message);
    return false;
  }
}

/**
 * Alternative Ed25519 verification using raw key format
 * More suitable for device agent keys stored as raw 32-byte public keys
 * Uses tweetnacl for raw key format verification
 */
export function verifyEd25519SignatureRaw(
  publicKeyRaw: Buffer | string,
  message: string | Buffer,
  signatureRaw: Buffer | string
): boolean {
  try {
    // Convert to buffers if needed
    const publicKey = Buffer.isBuffer(publicKeyRaw) 
      ? publicKeyRaw 
      : Buffer.from(publicKeyRaw, 'hex');
    
    const signature = Buffer.isBuffer(signatureRaw)
      ? signatureRaw
      : Buffer.from(signatureRaw, 'hex');
    
    const msg = Buffer.isBuffer(message)
      ? message
      : Buffer.from(message, 'utf8');

    // Ed25519 public keys are 32 bytes
    if (publicKey.length !== 32) {
      throw new Error(`Invalid Ed25519 public key length: ${publicKey.length} (expected 32)`);
    }

    // Ed25519 signatures are 64 bytes
    if (signature.length !== 64) {
      throw new Error(`Invalid Ed25519 signature length: ${signature.length} (expected 64)`);
    }

    // Use tweetnacl for raw format verification
    // Lazy-load to avoid bundle bloat if not needed
    try {
      // @ts-ignore - tweetnacl doesn't have official types
      const nacl = require('tweetnacl');
      
      // Convert buffers to Uint8Arrays (tweetnacl requires Uint8Array)
      const publicKeyArray = new Uint8Array(publicKey);
      const signatureArray = new Uint8Array(signature);
      const messageArray = new Uint8Array(msg);
      
      // Verify signature (constant-time)
      const isValid = nacl.sign.detached.verify(messageArray, signatureArray, publicKeyArray);
      
      return isValid;
    } catch (importError) {
      console.error('[Crypto] ❌ tweetnacl not available - install with: npm install tweetnacl');
      throw new Error('tweetnacl dependency missing for raw Ed25519 verification');
    }
  } catch (error: any) {
    console.error('[Crypto] ❌ Ed25519 raw verification failed:', error.message);
    return false;
  }
}

// ============================================
// HMAC UTILITIES (Webhook Signature Verification)
// ============================================

/**
 * Compute HMAC-SHA256 signature
 */
export function computeHmacSha256(secret: string, data: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(data, 'utf8')
    .digest('hex');
}

/**
 * Verify HMAC-SHA256 signature (timing-safe)
 */
export function verifyHmacSha256(
  secret: string,
  data: string,
  providedSignature: string
): boolean {
  const computed = computeHmacSha256(secret, data);
  return timingSafeEqual(computed, providedSignature);
}

// ============================================
// RANDOM UTILITIES
// ============================================

/**
 * Generate cryptographically secure random bytes
 */
export function generateRandomBytes(length: number): Buffer {
  return crypto.randomBytes(length);
}

/**
 * Generate cryptographically secure random hex string
 */
export function generateRandomHex(length: number): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate cryptographically secure random integer
 */
export function generateRandomInt(min: number, max: number): number {
  return crypto.randomInt(min, max);
}

// ============================================
// UTILITIES FOR TESTING
// ============================================

/**
 * Measure timing of a function (for testing timing-safe operations)
 */
export async function measureTiming<T>(
  fn: () => T | Promise<T>
): Promise<{ result: T; durationMs: number }> {
  const start = process.hrtime.bigint();
  const result = await fn();
  const end = process.hrtime.bigint();
  const durationMs = Number(end - start) / 1_000_000;
  
  return { result, durationMs };
}

export default {
  // Timing-safe comparison
  timingSafeEqual,
  addTimingDelay,
  timingSafeCodeCompare,
  
  // SHA-256
  sha256,
  sha256Buffer,
  computeFileChecksum,
  verifyChecksum,
  
  // Ed25519
  verifyEd25519Signature,
  verifyEd25519SignatureRaw,
  
  // HMAC
  computeHmacSha256,
  verifyHmacSha256,
  
  // Random
  generateRandomBytes,
  generateRandomHex,
  generateRandomInt,
  
  // Testing
  measureTiming,
};

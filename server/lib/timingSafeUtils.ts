/**
 * Timing-Safe Comparison Utilities
 * 
 * Protects against timing attacks by using constant-time comparisons.
 * Timing attacks work by measuring response time differences when comparing
 * user-supplied values (like passwords, tokens, codes) with stored values.
 */

import crypto from 'crypto';

/**
 * Timing-safe string comparison
 * 
 * Prevents timing attacks by always comparing full lengths and using
 * crypto.timingSafeEqual for buffer comparison.
 * 
 * @param a - First string to compare
 * @param b - Second string to compare
 * @returns true if strings are equal, false otherwise
 */
export function timingSafeStringCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  
  // If lengths don't match, still perform a comparison with a dummy buffer
  // to avoid leaking information about string lengths
  if (bufA.length !== bufB.length) {
    const dummyBuffer = Buffer.alloc(bufA.length);
    try {
      crypto.timingSafeEqual(bufA, dummyBuffer);
    } catch {
      // Expected to fail, just preventing timing leaks
    }
    return false;
  }
  
  try {
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Timing-safe numeric string comparison (e.g., verification codes)
 * 
 * @param code1 - First code (string of digits)
 * @param code2 - Second code (string of digits)
 * @returns true if codes are equal, false otherwise
 */
export function timingSafeCodeCompare(code1: string, code2: string): boolean {
  return timingSafeStringCompare(code1, code2);
}

/**
 * Timing-safe hash comparison
 * 
 * Used for comparing password hashes or other digest outputs
 * 
 * @param hash1 - First hash (hex string or buffer)
 * @param hash2 - Second hash (hex string or buffer)
 * @returns true if hashes are equal, false otherwise
 */
export function timingSafeHashCompare(hash1: string | Buffer, hash2: string | Buffer): boolean {
  const buf1 = typeof hash1 === 'string' ? Buffer.from(hash1, 'hex') : hash1;
  const buf2 = typeof hash2 === 'string' ? Buffer.from(hash2, 'hex') : hash2;
  
  if (buf1.length !== buf2.length) {
    // Constant-time comparison even for different lengths
    const dummyBuffer = Buffer.alloc(buf1.length);
    try {
      crypto.timingSafeEqual(buf1, dummyBuffer);
    } catch {
      // Expected to fail
    }
    return false;
  }
  
  try {
    return crypto.timingSafeEqual(buf1, buf2);
  } catch {
    return false;
  }
}

/**
 * Generate a timing-safe delay to make failed authentication attempts
 * take consistent time (defense in depth)
 * 
 * @param baseMs - Base delay in milliseconds
 * @param variance - Variance range in milliseconds (will add random 0-variance)
 * @returns Promise that resolves after delay
 */
export async function timingSafeDelay(baseMs: number = 50, variance: number = 50): Promise<void> {
  const jitter = crypto.randomInt(0, variance);
  return new Promise(resolve => setTimeout(resolve, baseMs + jitter));
}

/**
 * Check if string looks like it could be a valid format for constant-time comparison
 * (e.g., only digits for codes, hex for hashes, etc.)
 */
export function isValidComparisonFormat(value: string, format: 'hex' | 'numeric' | 'alphanumeric' = 'alphanumeric'): boolean {
  switch (format) {
    case 'hex':
      return /^[0-9a-fA-F]+$/.test(value);
    case 'numeric':
      return /^\d+$/.test(value);
    case 'alphanumeric':
      return /^[a-zA-Z0-9]+$/.test(value);
    default:
      return true;
  }
}

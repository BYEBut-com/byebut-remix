/**
 * Ed25519 Signature Verification using TweetNaCl
 * 
 * Purpose:
 * - Verify Ed25519 signatures for device agent commands
 * - Constant-time verification to prevent timing attacks
 * - Support for raw 32-byte public keys
 * 
 * Requirements: P0 - Device Agent Security
 */

import nacl from 'tweetnacl';

/**
 * Verify Ed25519 signature using TweetNaCl (constant-time)
 * 
 * @param publicKeyHex - Ed25519 public key as hex string (64 chars = 32 bytes)
 * @param message - Message that was signed (string or Buffer)
 * @param signatureHex - Ed25519 signature as hex string (128 chars = 64 bytes)
 * @returns true if signature is valid, false otherwise
 */
export function verifyEd25519Signature(
  publicKeyHex: string,
  message: string | Buffer,
  signatureHex: string
): boolean {
  try {
    // Convert hex strings to Uint8Array
    const publicKey = hexToUint8Array(publicKeyHex);
    const signature = hexToUint8Array(signatureHex);
    const messageBytes = typeof message === 'string' 
      ? Buffer.from(message, 'utf8')
      : message;

    // Validate lengths
    if (publicKey.length !== nacl.sign.publicKeyLength) {
      throw new Error(
        `Invalid public key length: ${publicKey.length} (expected ${nacl.sign.publicKeyLength})`
      );
    }

    if (signature.length !== nacl.sign.signatureLength) {
      throw new Error(
        `Invalid signature length: ${signature.length} (expected ${nacl.sign.signatureLength})`
      );
    }

    // Verify signature (constant-time)
    const isValid = nacl.sign.detached.verify(
      new Uint8Array(messageBytes),
      signature,
      publicKey
    );

    return isValid;
  } catch (error: any) {
    console.error('[Ed25519] ❌ Signature verification failed:', error.message);
    return false;
  }
}

/**
 * Verify Ed25519 signature with timeout protection
 * 
 * @param publicKeyHex - Ed25519 public key as hex string
 * @param message - Message that was signed
 * @param signatureHex - Ed25519 signature as hex string
 * @param timeoutMs - Maximum time allowed for verification (default: 500ms)
 * @returns Promise<boolean> - true if signature is valid within timeout
 */
export async function verifyEd25519SignatureWithTimeout(
  publicKeyHex: string,
  message: string | Buffer,
  signatureHex: string,
  timeoutMs: number = 500
): Promise<{ valid: boolean; timedOut: boolean; durationMs: number }> {
  const start = Date.now();

  try {
    // Race between verification and timeout
    const result = await Promise.race([
      // Verification promise
      new Promise<{ valid: boolean; timedOut: boolean }>((resolve) => {
        const valid = verifyEd25519Signature(publicKeyHex, message, signatureHex);
        resolve({ valid, timedOut: false });
      }),
      
      // Timeout promise
      new Promise<{ valid: boolean; timedOut: boolean }>((resolve) => {
        setTimeout(() => {
          resolve({ valid: false, timedOut: true });
        }, timeoutMs);
      }),
    ]);

    const durationMs = Date.now() - start;

    if (result.timedOut) {
      console.warn(`[Ed25519] ⏱️  Verification timed out after ${timeoutMs}ms`);
    }

    return {
      ...result,
      durationMs,
    };
  } catch (error: any) {
    console.error('[Ed25519] ❌ Verification error:', error.message);
    return {
      valid: false,
      timedOut: false,
      durationMs: Date.now() - start,
    };
  }
}

/**
 * Generate Ed25519 key pair (for testing purposes)
 * In production, keys are generated on the device
 */
export function generateKeyPair(): {
  publicKey: string;
  secretKey: string;
} {
  const keyPair = nacl.sign.keyPair();
  
  return {
    publicKey: uint8ArrayToHex(keyPair.publicKey),
    secretKey: uint8ArrayToHex(keyPair.secretKey),
  };
}

/**
 * Sign message with Ed25519 private key (for testing purposes)
 * In production, signing happens on the device
 */
export function signMessage(
  secretKeyHex: string,
  message: string | Buffer
): string {
  const secretKey = hexToUint8Array(secretKeyHex);
  const messageBytes = typeof message === 'string'
    ? Buffer.from(message, 'utf8')
    : message;

  const signature = nacl.sign.detached(
    new Uint8Array(messageBytes),
    secretKey
  );

  return uint8ArrayToHex(signature);
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Convert hex string to Uint8Array
 */
function hexToUint8Array(hex: string): Uint8Array {
  // Remove '0x' prefix if present
  const cleanHex = hex.startsWith('0x') ? hex.slice(2) : hex;
  
  // Validate hex string
  if (!/^[0-9a-fA-F]*$/.test(cleanHex)) {
    throw new Error('Invalid hex string');
  }

  if (cleanHex.length % 2 !== 0) {
    throw new Error('Hex string must have even length');
  }

  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
  }

  return bytes;
}

/**
 * Convert Uint8Array to hex string
 */
function uint8ArrayToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Validate Ed25519 public key format
 */
export function isValidPublicKey(publicKeyHex: string): boolean {
  try {
    const bytes = hexToUint8Array(publicKeyHex);
    return bytes.length === nacl.sign.publicKeyLength;
  } catch {
    return false;
  }
}

/**
 * Validate Ed25519 signature format
 */
export function isValidSignature(signatureHex: string): boolean {
  try {
    const bytes = hexToUint8Array(signatureHex);
    return bytes.length === nacl.sign.signatureLength;
  } catch {
    return false;
  }
}

export default {
  verifyEd25519Signature,
  verifyEd25519SignatureWithTimeout,
  generateKeyPair,
  signMessage,
  isValidPublicKey,
  isValidSignature,
};

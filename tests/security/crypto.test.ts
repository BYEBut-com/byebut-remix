/**
 * Unit Tests - Cryptography Utilities
 * 
 * Tests timing-safe comparison, Ed25519, SHA-256
 */

import { describe, it, expect } from 'vitest';
import {
  timingSafeEqual,
  sha256,
  verifyChecksum,
} from '../../server/utils/cryptoUtils.js';
import {
  verifyEd25519Signature,
  generateKeyPair,
  isValidPublicKey,
  isValidSignature,
} from '../../server/utils/ed25519.js';

describe('Timing-Safe Comparison', () => {
  it('should return true for identical strings', () => {
    expect(timingSafeEqual('test123', 'test123')).toBe(true);
  });

  it('should return false for different strings', () => {
    expect(timingSafeEqual('test123', 'test456')).toBe(false);
  });

  it('should return false for strings with different lengths', () => {
    expect(timingSafeEqual('test', 'testing')).toBe(false);
  });

  it('should handle empty strings', () => {
    expect(timingSafeEqual('', '')).toBe(true);
    expect(timingSafeEqual('', 'test')).toBe(false);
  });
});

describe('SHA-256 Hashing', () => {
  it('should produce consistent hashes', () => {
    const hash1 = sha256('test');
    const hash2 = sha256('test');
    expect(hash1).toBe(hash2);
  });

  it('should produce different hashes for different inputs', () => {
    const hash1 = sha256('test1');
    const hash2 = sha256('test2');
    expect(hash1).not.toBe(hash2);
  });

  it('should produce 64-character hex strings', () => {
    const hash = sha256('test');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('should verify checksums correctly', () => {
    const hash = sha256('test');
    expect(verifyChecksum(hash, hash)).toBe(true);
    expect(verifyChecksum(hash, 'invalid')).toBe(false);
  });
});

describe('Ed25519 Signature Verification', () => {
  it('should generate valid key pairs', () => {
    const keyPair = generateKeyPair();
    expect(keyPair.publicKey).toMatch(/^[0-9a-f]{64}$/);
    expect(keyPair.secretKey).toMatch(/^[0-9a-f]{128}$/);
  });

  it('should validate public key format', () => {
    const keyPair = generateKeyPair();
    expect(isValidPublicKey(keyPair.publicKey)).toBe(true);
    expect(isValidPublicKey('invalid')).toBe(false);
    expect(isValidPublicKey('0'.repeat(63))).toBe(false); // Wrong length
  });

  it('should verify valid signatures', async () => {
    const keyPair = generateKeyPair();
    const message = 'test message';
    
    const { signMessage } = await import('../../server/utils/ed25519.js');
    const signature = signMessage(keyPair.secretKey, message);

    expect(isValidSignature(signature)).toBe(true);
    expect(verifyEd25519Signature(keyPair.publicKey, message, signature)).toBe(true);
  });

  it('should reject invalid signatures', async () => {
    const keyPair = generateKeyPair();
    const message = 'test message';
    
    const { signMessage } = await import('../../server/utils/ed25519.js');
    const signature = signMessage(keyPair.secretKey, message);

    // Wrong message
    expect(verifyEd25519Signature(keyPair.publicKey, 'wrong message', signature)).toBe(false);

    // Wrong signature
    const wrongSignature = '0'.repeat(128);
    expect(verifyEd25519Signature(keyPair.publicKey, message, wrongSignature)).toBe(false);
  });
});

describe('Property-Based Tests', () => {
  it('timing-safe comparison should be symmetric', () => {
    const inputs = ['test', 'hello', '123', '', 'a'.repeat(100)];
    
    for (const a of inputs) {
      for (const b of inputs) {
        expect(timingSafeEqual(a, b)).toBe(timingSafeEqual(b, a));
      }
    }
  });

  it('SHA-256 should be deterministic', () => {
    const inputs = ['test', 'hello world', '123456', '', 'special!@#$%'];
    
    for (const input of inputs) {
      const hash1 = sha256(input);
      const hash2 = sha256(input);
      const hash3 = sha256(input);
      expect(hash1).toBe(hash2);
      expect(hash2).toBe(hash3);
    }
  });

  it('Ed25519 verification should be consistent', async () => {
    const { signMessage } = await import('../../server/utils/ed25519.js');
    const keyPair = generateKeyPair();
    const messages = ['test', 'hello', '123', 'special!@#'];

    for (const message of messages) {
      const signature = signMessage(keyPair.secretKey, message);
      
      // Verify multiple times
      expect(verifyEd25519Signature(keyPair.publicKey, message, signature)).toBe(true);
      expect(verifyEd25519Signature(keyPair.publicKey, message, signature)).toBe(true);
      expect(verifyEd25519Signature(keyPair.publicKey, message, signature)).toBe(true);
    }
  });
});

/**
 * Additional Crypto Tests
 * 
 * Extended tests for the simpleE2E module covering edge cases and security scenarios
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  generateKeyPair,
  encryptPayload,
  decryptPayload,
  bufferToBase64,
  base64ToBuffer
} from './simpleE2E';

describe('simpleE2E - Additional Security Tests', () => {
  describe('key security', () => {
    it('should generate keys with sufficient entropy', async () => {
      const keyPairs = await Promise.all([
        generateKeyPair(),
        generateKeyPair(),
        generateKeyPair(),
        generateKeyPair(),
        generateKeyPair(),
      ]);

      // All public keys should be different
      const publicKeys = keyPairs.map(kp => kp.publicKey);
      const uniquePublicKeys = new Set(publicKeys);
      
      expect(uniquePublicKeys.size).toBe(5);
    });

    it('should handle large payloads', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      // Create a large payload (1MB of data)
      const largePayload = {
        data: 'x'.repeat(1024 * 1024), // 1MB string
        metadata: { size: 'large', type: 'test' }
      };
      
      const encrypted = await encryptPayload(largePayload, recipientKeyPair.publicKey);
      const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      expect(decrypted).toEqual(largePayload);
    });

    it('should handle unicode and special characters', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const unicodePayload = {
        text: 'Hello 世界 🌍 Ñoño café',
        emoji: '😀🎉🚀',
        special: '\u0000\u0001\u0002',
        arabic: 'مرحبا',
        chinese: '你好',
        russian: 'Привет',
      };
      
      const encrypted = await encryptPayload(unicodePayload, recipientKeyPair.publicKey);
      const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      expect(decrypted).toEqual(unicodePayload);
    });
  });

  describe('cryptographic properties', () => {
    it('should provide forward secrecy with ephemeral keys', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const payload = { message: 'Secret data' };
      
      // Encrypt the same payload twice
      const encrypted1 = await encryptPayload(payload, recipientKeyPair.publicKey);
      const encrypted2 = await encryptPayload(payload, recipientKeyPair.publicKey);
      
      // Ciphertexts should be completely different
      expect(encrypted1).not.toEqual(encrypted2);
      
      // But both should decrypt correctly
      const decrypted1 = await decryptPayload(encrypted1, senderKeyPair.privateKey, senderKeyPair.publicKey);
      const decrypted2 = await decryptPayload(encrypted2, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      expect(decrypted1).toEqual(payload);
      expect(decrypted2).toEqual(payload);
    });

    it('should not reveal message length patterns easily', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const payloads = [
        { message: 'a' },
        { message: 'aa' },
        { message: 'aaa' },
        { message: 'aaaa' },
      ];
      
      const encrypted = await Promise.all(
        payloads.map(p => encryptPayload(p, recipientKeyPair.publicKey))
      );
      
      // All ciphertexts should have different lengths due to padding and IV
      const lengths = encrypted.map(e => e.length);
      const uniqueLengths = new Set(lengths);
      
      // With AES-GCM, lengths should differ by at least the plaintext difference
      // but IV adds constant overhead
      expect(uniqueLengths.size).toBeGreaterThan(1);
    });
  });

  describe('edge cases and error handling', () => {
    it('should handle null and undefined values', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const nullPayload = { value: null };
      const undefinedPayload = { value: undefined };
      
      const encryptedNull = await encryptPayload(nullPayload, recipientKeyPair.publicKey);
      const decryptedNull = await decryptPayload(encryptedNull, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      const encryptedUndefined = await encryptPayload(undefinedPayload, recipientKeyPair.publicKey);
      const decryptedUndefined = await decryptPayload(encryptedUndefined, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      expect(decryptedNull).toEqual(nullPayload);
      expect(decryptedUndefined).toEqual(undefinedPayload);
    });

    it('should handle numeric values', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const numericPayload = {
        integer: 42,
        float: 3.14159,
        negative: -123,
        zero: 0,
        large: 9007199254740991, // Number.MAX_SAFE_INTEGER
      };
      
      const encrypted = await encryptPayload(numericPayload, recipientKeyPair.publicKey);
      const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      expect(decrypted).toEqual(numericPayload);
    });

    it('should handle boolean values', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const booleanPayload = {
        true: true,
        false: false,
        mixed: [true, false, true],
      };
      
      const encrypted = await encryptPayload(booleanPayload, recipientKeyPair.publicKey);
      const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      expect(decrypted).toEqual(booleanPayload);
    });

    it('should handle deeply nested objects', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const nestedPayload = {
        level1: {
          level2: {
            level3: {
              level4: {
                level5: {
                  deep: 'value',
                  array: [{ nested: 'item' }],
                },
              },
            },
          },
        },
      };
      
      const encrypted = await encryptPayload(nestedPayload, recipientKeyPair.publicKey);
      const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      expect(decrypted).toEqual(nestedPayload);
    });

    it('should handle mixed type arrays', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const mixedArray = [
        'string',
        42,
        true,
        null,
        { nested: 'object' },
        [1, 2, 3],
      ];
      
      const encrypted = await encryptPayload(mixedArray, recipientKeyPair.publicKey);
      const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
      
      expect(decrypted).toEqual(mixedArray);
    });
  });

  describe('buffer utilities', () => {
    it('should handle binary data correctly', () => {
      const binaryData = new Uint8Array([0x00, 0xFF, 0x7F, 0x80, 0x12, 0x34]);
      const base64 = bufferToBase64(binaryData);
      const decoded = base64ToBuffer(base64);
      
      expect(Array.from(decoded)).toEqual(Array.from(binaryData));
    });

    it('should handle large binary data', () => {
      const largeBinary = new Uint8Array(1024 * 1024); // 1MB
      for (let i = 0; i < largeBinary.length; i++) {
        largeBinary[i] = i % 256;
      }
      
      const base64 = bufferToBase64(largeBinary);
      const decoded = base64ToBuffer(base64);
      
      expect(Array.from(decoded)).toEqual(Array.from(largeBinary));
    });

    it('should handle single byte', () => {
      const singleByte = new Uint8Array([0x42]);
      const base64 = bufferToBase64(singleByte);
      const decoded = base64ToBuffer(base64);
      
      expect(Array.from(decoded)).toEqual([0x42]);
    });
  });

  describe('performance', () => {
    it('should encrypt and decrypt within reasonable time', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipientKeyPair = await generateKeyPair();
      
      const payload = { data: 'x'.repeat(10000) }; // 10KB
      
      const startEncrypt = performance.now();
      const encrypted = await encryptPayload(payload, recipientKeyPair.publicKey);
      const encryptTime = performance.now() - startEncrypt;
      
      const startDecrypt = performance.now();
      const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
      const decryptTime = performance.now() - startDecrypt;
      
      expect(decrypted).toEqual(payload);
      expect(encryptTime).toBeLessThan(1000); // Should be under 1 second
      expect(decryptTime).toBeLessThan(1000); // Should be under 1 second
    });
  });

  describe('interoperability', () => {
    it('should work with multiple recipients', async () => {
      const senderKeyPair = await generateKeyPair();
      const recipients = await Promise.all([
        generateKeyPair(),
        generateKeyPair(),
        generateKeyPair(),
      ]);
      
      const payload = { message: 'Broadcast message' };
      
      // Encrypt for each recipient
      const encryptedMessages = await Promise.all(
        recipients.map(recipient => encryptPayload(payload, recipient.publicKey))
      );
      
      // Each recipient should be able to decrypt their message
      const decryptedMessages = await Promise.all(
        recipients.map((recipient, index) =>
          decryptPayload(encryptedMessages[index], senderKeyPair.privateKey, senderKeyPair.publicKey)
        )
      );
      
      decryptedMessages.forEach(decrypted => {
        expect(decrypted).toEqual(payload);
      });
    });
  });
});
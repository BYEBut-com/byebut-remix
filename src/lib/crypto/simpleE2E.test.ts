/**
 * ByeBut Remix - E2E Encryption Tests
 * 
 * Tests for the simpleE2E module which provides end-to-end encryption
 * using ECDH (P-256) for key exchange and AES-256-GCM for encryption.
 */

import { describe, it, expect } from 'vitest';
import {
  generateKeyPair,
  encryptPayload,
  decryptPayload,
  bufferToBase64,
  base64ToBuffer
} from './simpleE2E';

describe('simpleE2E - Utility Functions', () => {
  it('should convert buffer to base64 and back', () => {
    const original = new Uint8Array([1, 2, 3, 4, 5]);
    const base64 = bufferToBase64(original);
    const decoded = base64ToBuffer(base64);
    
    expect(Array.from(decoded)).toEqual(Array.from(original));
  });

  it('should handle empty buffer', () => {
    const empty = new Uint8Array([]);
    const base64 = bufferToBase64(empty);
    const decoded = base64ToBuffer(base64);
    
    expect(decoded.length).toBe(0);
  });
});

describe('simpleE2E - Key Generation', () => {
  it('should generate a valid key pair', async () => {
    const keyPair = await generateKeyPair();
    
    expect(keyPair).toHaveProperty('publicKey');
    expect(keyPair).toHaveProperty('privateKey');
    expect(keyPair.publicKey).toBeTruthy();
    expect(keyPair.privateKey).toBeTruthy();
    expect(typeof keyPair.publicKey).toBe('string');
    expect(typeof keyPair.privateKey).toBe('string');
  });

  it('should generate different key pairs each time', async () => {
    const keyPair1 = await generateKeyPair();
    const keyPair2 = await generateKeyPair();
    
    expect(keyPair1.publicKey).not.toBe(keyPair2.publicKey);
    expect(keyPair1.privateKey).not.toBe(keyPair2.privateKey);
  });

  it('should generate valid base64 keys', async () => {
    const keyPair = await generateKeyPair();
    
    // Should be valid base64
    const isValidBase64 = (str: string) => {
      try {
        return btoa(atob(str)) === str;
      } catch {
        return false;
      }
    };
    
    expect(isValidBase64(keyPair.publicKey)).toBe(true);
    expect(isValidBase64(keyPair.privateKey)).toBe(true);
  });
});

describe('simpleE2E - Encryption/Decryption with ECDH', () => {
  it('should encrypt and decrypt payload successfully', async () => {
    const senderKeyPair = await generateKeyPair();
    const recipientKeyPair = await generateKeyPair();
    
    const payload = { message: 'Hello, World!', timestamp: Date.now() };
    const encrypted = await encryptPayload(payload, recipientKeyPair.publicKey);
    const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
    
    expect(decrypted).toEqual(payload);
  });

  it('should handle complex objects', async () => {
    const senderKeyPair = await generateKeyPair();
    const recipientKeyPair = await generateKeyPair();
    
    const payload = {
      user: { id: 123, name: 'Test User', roles: ['admin', 'user'] },
      data: { items: [1, 2, 3], nested: { value: 42 } },
      timestamp: Date.now()
    };
    const encrypted = await encryptPayload(payload, recipientKeyPair.publicKey);
    const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
    
    expect(decrypted).toEqual(payload);
  });

  it('should handle empty objects', async () => {
    const senderKeyPair = await generateKeyPair();
    const recipientKeyPair = await generateKeyPair();
    
    const payload = {};
    const encrypted = await encryptPayload(payload, recipientKeyPair.publicKey);
    const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
    
    expect(decrypted).toEqual(payload);
  });

  it('should handle arrays', async () => {
    const senderKeyPair = await generateKeyPair();
    const recipientKeyPair = await generateKeyPair();
    
    const payload = [1, 2, 3, 'four', { five: 5 }];
    const encrypted = await encryptPayload(payload, recipientKeyPair.publicKey);
    const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
    
    expect(decrypted).toEqual(payload);
  });

  it('should produce different ciphertext for same payload (forward secrecy)', async () => {
    const senderKeyPair = await generateKeyPair();
    const recipientKeyPair = await generateKeyPair();
    
    const payload = { message: 'Test message' };
    const encrypted1 = await encryptPayload(payload, recipientKeyPair.publicKey);
    const encrypted2 = await encryptPayload(payload, recipientKeyPair.publicKey);
    
    // Ciphertext should be different due to ephemeral key and random IV
    expect(Array.from(encrypted1)).not.toEqual(Array.from(encrypted2));
    
    // But both should decrypt to the same payload
    const decrypted1 = await decryptPayload(encrypted1, senderKeyPair.privateKey, senderKeyPair.publicKey);
    const decrypted2 = await decryptPayload(encrypted2, senderKeyPair.privateKey, senderKeyPair.publicKey);
    
    expect(decrypted1).toEqual(payload);
    expect(decrypted2).toEqual(payload);
  });
});

describe('simpleE2E - Fallback to raw key encryption', () => {
  it('should fallback to raw key encryption for invalid public key', async () => {
    const senderKeyPair = await generateKeyPair();
    const invalidPublicKey = 'invalid-key';
    
    const payload = { message: 'Fallback test' };
    const encrypted = await encryptPayload(payload, invalidPublicKey);
    const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
    
    expect(decrypted).toEqual(payload);
  });

  it('should handle short raw keys', async () => {
    const senderKeyPair = await generateKeyPair();
    const shortKey = 'short';
    
    const payload = { message: 'Short key test' };
    const encrypted = await encryptPayload(payload, shortKey);
    const decrypted = await decryptPayload(encrypted, senderKeyPair.privateKey, senderKeyPair.publicKey);
    
    expect(decrypted).toEqual(payload);
  });
});

describe('simpleE2E - Error Handling', () => {
  it('should fail to decrypt with wrong private key', async () => {
    const senderKeyPair = await generateKeyPair();
    const recipientKeyPair = await generateKeyPair();
    const wrongKeyPair = await generateKeyPair();
    
    const payload = { message: 'Secret message' };
    const encrypted = await encryptPayload(payload, recipientKeyPair.publicKey);
    
    await expect(
      decryptPayload(encrypted, wrongKeyPair.privateKey, wrongKeyPair.publicKey)
    ).rejects.toThrow();
  });

  it('should fail to decrypt corrupted ciphertext', async () => {
    const senderKeyPair = await generateKeyPair();
    const recipientKeyPair = await generateKeyPair();
    
    const payload = { message: 'Secret message' };
    const encrypted = await encryptPayload(payload, recipientKeyPair.publicKey);
    
    // Corrupt the ciphertext
    const corrupted = new Uint8Array(encrypted);
    corrupted[0] = corrupted[0] ^ 0xFF;
    
    await expect(
      decryptPayload(corrupted, senderKeyPair.privateKey, senderKeyPair.publicKey)
    ).rejects.toThrow();
  });

  it('should fail to decrypt empty ciphertext', async () => {
    const senderKeyPair = await generateKeyPair();
    
    await expect(
      decryptPayload(new Uint8Array([]), senderKeyPair.privateKey, senderKeyPair.publicKey)
    ).rejects.toThrow();
  });
});

describe('simpleE2E - Integration Scenarios', () => {
  it('should support bidirectional communication', async () => {
    const aliceKeyPair = await generateKeyPair();
    const bobKeyPair = await generateKeyPair();
    
    // Alice sends to Bob
    const aliceToBob = { from: 'Alice', to: 'Bob', message: 'Hello Bob!' };
    const encryptedForBob = await encryptPayload(aliceToBob, bobKeyPair.publicKey);
    const decryptedByBob = await decryptPayload(encryptedForBob, aliceKeyPair.privateKey, aliceKeyPair.publicKey);
    
    expect(decryptedByBob).toEqual(aliceToBob);
    
    // Bob sends to Alice
    const bobToAlice = { from: 'Bob', to: 'Alice', message: 'Hi Alice!' };
    const encryptedForAlice = await encryptPayload(bobToAlice, aliceKeyPair.publicKey);
    const decryptedByAlice = await decryptPayload(encryptedForAlice, bobKeyPair.privateKey, bobKeyPair.publicKey);
    
    expect(decryptedByAlice).toEqual(bobToAlice);
  });

  it('should support multiple recipients with same sender', async () => {
    const senderKeyPair = await generateKeyPair();
    const recipient1 = await generateKeyPair();
    const recipient2 = await generateKeyPair();
    const recipient3 = await generateKeyPair();
    
    const payload = { broadcast: 'Hello everyone!' };
    
    const encrypted1 = await encryptPayload(payload, recipient1.publicKey);
    const encrypted2 = await encryptPayload(payload, recipient2.publicKey);
    const encrypted3 = await encryptPayload(payload, recipient3.publicKey);
    
    const decrypted1 = await decryptPayload(encrypted1, senderKeyPair.privateKey, senderKeyPair.publicKey);
    const decrypted2 = await decryptPayload(encrypted2, senderKeyPair.privateKey, senderKeyPair.publicKey);
    const decrypted3 = await decryptPayload(encrypted3, senderKeyPair.privateKey, senderKeyPair.publicKey);
    
    expect(decrypted1).toEqual(payload);
    expect(decrypted2).toEqual(payload);
    expect(decrypted3).toEqual(payload);
  });
});

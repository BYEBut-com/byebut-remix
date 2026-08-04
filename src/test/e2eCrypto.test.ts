import { describe, it, expect } from 'vitest';
import { generateKeyPair, encryptPayload, decryptPayload } from '../lib/crypto/simpleE2E';

describe('WebCrypto E2E Engine', () => {
  it('should generate valid ECDH P-256 key pairs', async () => {
    const keyPair = await generateKeyPair();

    expect(keyPair).toBeDefined();
    expect(keyPair.publicKey).toBeTypeOf('string');
    expect(keyPair.privateKey).toBeTypeOf('string');
    expect(keyPair.publicKey.length).toBeGreaterThan(50);
    expect(keyPair.privateKey.length).toBeGreaterThan(50);
  });

  it('should encrypt and decrypt payloads correctly with forward secrecy', async () => {
    const aliceKeys = await generateKeyPair();
    const bobKeys = await generateKeyPair();

    const originalMessage = {
      action: 'CURFEW_LOCK',
      user_id: 'child_mateo_123',
      device_id: 'dev_android_999',
      metadata: {
        reason: 'Bedtime limit reached',
        timestamp: new Date().toISOString(),
      },
    };

    // Alice encrypts for Bob using Bob's public key
    const encryptedBytes = await encryptPayload(originalMessage, bobKeys.publicKey);

    expect(encryptedBytes).toBeInstanceOf(Uint8Array);
    expect(encryptedBytes.length).toBeGreaterThan(16);

    // Bob decrypts using his private key and Alice's public key
    const decryptedData = await decryptPayload(encryptedBytes, bobKeys.privateKey, aliceKeys.publicKey);

    expect(decryptedData).toEqual(originalMessage);
    expect(decryptedData.user_id).toBe('child_mateo_123');
  });

  it('should fail decryption if wrong private key is used', async () => {
    const aliceKeys = await generateKeyPair();
    const bobKeys = await generateKeyPair();
    const eveKeys = await generateKeyPair();

    const secretPayload = { sensitiveData: 'Top Secret Family Policy' };

    const encryptedBytes = await encryptPayload(secretPayload, bobKeys.publicKey);

    // Eve attempts to decrypt Bob's message
    await expect(decryptPayload(encryptedBytes, eveKeys.privateKey, aliceKeys.publicKey)).rejects.toThrow();
  });
});

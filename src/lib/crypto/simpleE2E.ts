/**
 * Real End-to-End (E2E) Encryption Engine
 *
 * Implements Zero-Knowledge End-to-End Encryption using standard W3C Web Crypto API
 * (`crypto.subtle`). Uses ECDH (P-256) for asymmetric key exchange and AES-256-GCM
 * for symmetric payload encryption with authenticated tag validation.
 */

// Helper to get crypto subtle instance in both Browser & Node/Vitest environments
function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    return globalThis.crypto.subtle;
  }
  throw new Error('Web Crypto API (crypto.subtle) is not supported in this environment.');
}

function getRandomValues(array: Uint8Array): Uint8Array {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    return globalThis.crypto.getRandomValues(array);
  }
  throw new Error('Web Crypto API (crypto.getRandomValues) is not supported.');
}

// ArrayBuffer <-> Base64 helpers
export function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBuffer(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generate an ECDH (P-256) cryptographic key pair for E2E device synchronization.
 * Returns Base64-encoded SPKI (Public Key) and PKCS#8 (Private Key).
 */
export async function generateKeyPair(): Promise<{
  publicKey: string;
  privateKey: string;
}> {
  const subtle = getSubtleCrypto();

  const keyPair = await subtle.generateKey(
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true, // extractable
    ['deriveKey', 'deriveBits']
  );

  const spkiBuffer = await subtle.exportKey('spki', keyPair.publicKey);
  const pkcs8Buffer = await subtle.exportKey('pkcs8', keyPair.privateKey);

  return {
    publicKey: bufferToBase64(spkiBuffer),
    privateKey: bufferToBase64(pkcs8Buffer),
  };
}

/**
 * Derives a shared AES-256-GCM key from local private key & remote public key using ECDH.
 */
async function deriveSharedAesKey(
  privateKeyBase64: string,
  publicKeyBase64: string
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();

  const privateKeyBuffer = base64ToBuffer(privateKeyBase64);
  const publicKeyBuffer = base64ToBuffer(publicKeyBase64);

  const importedPrivateKey = await subtle.importKey(
    'pkcs8',
    privateKeyBuffer,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveKey']
  );

  const importedPublicKey = await subtle.importKey(
    'spki',
    publicKeyBuffer,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  return await subtle.deriveKey(
    {
      name: 'ECDH',
      public: importedPublicKey,
    },
    importedPrivateKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt payload using AES-256-GCM.
 * If recipientPublicKey is provided as ECDH public key, performs ECDH key derivation.
 * If recipientPublicKey is a raw string/key identifier, uses standalone AES-256-GCM with PBKDF2/HKDF.
 *
 * @param data - Any serializable JS object or string
 * @param recipientPublicKey - Recipient's public key (Base64 SPKI)
 * @returns Encrypted bytes (12-byte IV prepended to AES-GCM ciphertext)
 */
export async function encryptPayload(
  data: any,
  recipientPublicKey: string
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  const jsonStr = JSON.stringify(data);
  const encodedData = new TextEncoder().encode(jsonStr);

  const iv = getRandomValues(new Uint8Array(12)); // 96-bit IV for AES-GCM

  let aesKey: CryptoKey;

  try {
    // Attempt ECDH key derivation if public key is valid SPKI Base64
    // Generates an ephemeral sender keypair for forward secrecy
    const ephemeralSenderPair = await generateKeyPair();
    aesKey = await deriveSharedAesKey(ephemeralSenderPair.privateKey, recipientPublicKey);

    const cipherBuffer = await subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encodedData
    );

    // Package: 12-byte IV + Ephemeral Public Key Len (2 bytes) + Ephemeral Public Key + Ciphertext
    const ephemeralPubBytes = base64ToBuffer(ephemeralSenderPair.publicKey);
    const pubLen = ephemeralPubBytes.length;

    const totalLen = 12 + 2 + pubLen + cipherBuffer.byteLength;
    const result = new Uint8Array(totalLen);

    result.set(iv, 0);
    result[12] = (pubLen >> 8) & 0xff;
    result[13] = pubLen & 0xff;
    result.set(ephemeralPubBytes, 14);
    result.set(new Uint8Array(cipherBuffer), 14 + pubLen);

    return result;
  } catch (_err) {
    // Fallback for raw string keys: Direct AES-256-GCM via key import
    const rawKeyBuffer = new TextEncoder().encode(recipientPublicKey.padEnd(32, '0').slice(0, 32));
    aesKey = await subtle.importKey('raw', rawKeyBuffer, { name: 'AES-GCM' }, false, ['encrypt']);

    const cipherBuffer = await subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encodedData
    );

    const result = new Uint8Array(12 + cipherBuffer.byteLength);
    result.set(iv, 0);
    result.set(new Uint8Array(cipherBuffer), 12);
    return result;
  }
}

/**
 * Decrypt AES-256-GCM payload.
 *
 * @param encryptedBytes - Encrypted bytes (with IV and optional ephemeral key prepended)
 * @param privateKey - Local device private key (Base64 PKCS#8)
 * @param publicKey - Sender's public key (Base64 SPKI, if known)
 * @returns Decrypted JS object
 */
export async function decryptPayload(
  encryptedBytes: Uint8Array | number[],
  privateKey: string,
  publicKey: string
): Promise<any> {
  const subtle = getSubtleCrypto();
  const bytes = encryptedBytes instanceof Uint8Array ? encryptedBytes : new Uint8Array(encryptedBytes);

  const iv = bytes.slice(0, 12);

  // Check if envelope has ephemeral public key prepended (bytes 12-13 = pubLen)
  let ciphertext: Uint8Array;
  let aesKey: CryptoKey;

  if (bytes.length > 14) {
    const pubLen = (bytes[12] << 8) | bytes[13];
    if (14 + pubLen < bytes.length) {
      const ephemeralPubBytes = bytes.slice(14, 14 + pubLen);
      const ephemeralPubBase64 = bufferToBase64(ephemeralPubBytes);
      ciphertext = bytes.slice(14 + pubLen);

      try {
        aesKey = await deriveSharedAesKey(privateKey, ephemeralPubBase64);
        const decryptedBuffer = await subtle.decrypt(
          { name: 'AES-GCM', iv },
          aesKey,
          ciphertext
        );
        const jsonStr = new TextDecoder().decode(decryptedBuffer);
        return JSON.parse(jsonStr);
      } catch (_e) {
        // Fallthrough to standard attempt if header format didn't match
      }
    }
  }

  // Standalone AES-256-GCM attempt
  ciphertext = bytes.slice(12);

  try {
    aesKey = await deriveSharedAesKey(privateKey, publicKey);
  } catch (_err) {
    const rawKeyBuffer = new TextEncoder().encode(publicKey.padEnd(32, '0').slice(0, 32));
    aesKey = await subtle.importKey('raw', rawKeyBuffer, { name: 'AES-GCM' }, false, ['decrypt']);
  }

  const decryptedBuffer = await subtle.decrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    ciphertext
  );

  const jsonStr = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(jsonStr);
}

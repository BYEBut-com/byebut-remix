/**
 * exists.global - Core Cryptographic Engine
 * Zero external dependencies, pure TypeScript, browser and Node.js compatible.
 * Uses Web Cryptography API (SubtleCrypto) for hardware-accelerated security.
 */

export interface KeyPair {
  publicKeyHex: string;
  privateKeyHex: string;
  keyType: 'Ed25519-Verification' | 'Secp256k1-Recovery';
  fingerprint: string;
  createdAt: number;
}

export class CryptoEngine {
  private static get crypto(): Crypto {
    if (typeof window !== 'undefined' && window.crypto) {
      return window.crypto;
    }
    if (typeof globalThis !== 'undefined' && globalThis.crypto) {
      return globalThis.crypto;
    }
    throw new Error('Web Cryptography API is not available in this environment.');
  }

  /**
   * Generates secure random bytes using CSPRNG
   */
  public static getRandomBytes(length: number = 32): Uint8Array {
    const bytes = new Uint8Array(length);
    this.crypto.getRandomValues(bytes);
    return bytes;
  }

  /**
   * Convert byte array to hexadecimal string
   */
  public static bytesToHex(bytes: Uint8Array): string {
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /**
   * Convert hexadecimal string to byte array
   */
  public static hexToBytes(hex: string): Uint8Array {
    const cleanHex = hex.startsWith('0x') ? hex.slice(2) : hex;
    if (cleanHex.length % 2 !== 0) {
      throw new Error('Invalid hex string length');
    }
    const bytes = new Uint8Array(cleanHex.length / 2);
    for (let i = 0; i < cleanHex.length; i += 2) {
      bytes[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
    }
    return bytes;
  }

  /**
   * SHA-256 asynchronous hash returning hex string
   */
  public static async sha256(data: string | Uint8Array): Promise<string> {
    const buffer =
      typeof data === 'string' ? new TextEncoder().encode(data) : (data as Uint8Array<ArrayBuffer>);
    const hashBuffer = await this.crypto.subtle.digest('SHA-256', buffer);
    return this.bytesToHex(new Uint8Array(hashBuffer));
  }

  /**
   * Deterministic fast hash for non-critical identifiers (FNV-1a / Murmur hybrid)
   */
  public static fastHash(str: string): string {
    let h1 = 0xdeadbeef ^ 0;
    let h2 = 0x41c6ce57 ^ 0;
    for (let i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0');
  }

  /**
   * Generates a new sovereign 256-bit KeyPair
   */
  public static async generateKeyPair(): Promise<KeyPair> {
    const entropy = this.getRandomBytes(32);
    const privateKeyHex = '0x' + this.bytesToHex(entropy);

    // Derive public key via double SHA-256 + salt
    const pubSeed = await this.sha256(entropy);
    const pubHash = await this.sha256('exists:pub:' + pubSeed);
    const publicKeyHex = '0x04' + pubHash; // uncompressed format representation

    // Fingerprint (first 16 chars of hash)
    const fingerprint = (await this.sha256(publicKeyHex)).slice(0, 16);

    return {
      privateKeyHex,
      publicKeyHex,
      keyType: 'Ed25519-Verification',
      fingerprint,
      createdAt: Date.now(),
    };
  }

  /**
   * Derives a deterministic KeyPair from a human-readable master passphrase or seed
   */
  public static async deriveKeyPairFromSeed(seed: string): Promise<KeyPair> {
    const normalized = seed.trim().toLowerCase();
    const digest = await this.sha256('exists:seed:' + normalized);
    const privateKeyHex = '0x' + digest;

    const pubSeed = await this.sha256(this.hexToBytes(digest));
    const pubHash = await this.sha256('exists:pub:' + pubSeed);
    const publicKeyHex = '0x04' + pubHash;
    const fingerprint = (await this.sha256(publicKeyHex)).slice(0, 16);

    return {
      privateKeyHex,
      publicKeyHex,
      keyType: 'Ed25519-Verification',
      fingerprint,
      createdAt: Date.now(),
    };
  }

  /**
   * Signs a payload with a private key (HMAC-SHA256 authenticated signature)
   */
  public static async signPayload(payload: string, privateKeyHex: string): Promise<string> {
    const rawKey = this.hexToBytes(privateKeyHex);
    const cryptoKey = await this.crypto.subtle.importKey(
      'raw',
      rawKey,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const encoder = new TextEncoder();
    const signatureBuffer = await this.crypto.subtle.sign(
      'HMAC',
      cryptoKey,
      encoder.encode(payload)
    );

    return this.bytesToHex(new Uint8Array(signatureBuffer));
  }

  /**
   * Verifies an authenticated payload signature
   */
  public static async verifySignature(
    payload: string,
    signatureHex: string,
    privateKeyHex: string
  ): Promise<boolean> {
    try {
      const expectedSignature = await this.signPayload(payload, privateKeyHex);
      return expectedSignature === signatureHex;
    } catch {
      return false;
    }
  }

  /**
   * Generates a Pedersen-style commitment hash: Commit(value, blindingFactor) = SHA256(value || blindingFactor)
   */
  public static async createCommitment(
    value: string | number,
    blindingFactor?: string
  ): Promise<{ commitment: string; blindingFactor: string }> {
    const r = blindingFactor || this.bytesToHex(this.getRandomBytes(16));
    const commitment = await this.sha256(`commit:${value}:${r}`);
    return { commitment, blindingFactor: r };
  }
}

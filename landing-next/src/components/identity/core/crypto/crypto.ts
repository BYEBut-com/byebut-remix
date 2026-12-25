/**
 * exists.global - Core Cryptographic Engine
 * Zero external dependencies, pure TypeScript, browser and Node.js compatible.
 * Uses Web Cryptography API (SubtleCrypto) for hardware-accelerated security.
 *
 * ⚠ DEMO / SIMULATION ONLY — not production cryptography.
 * This module only powers the /identity-dev playground. It implements REAL
 * asymmetric ECDSA P-256 signatures (non-repudiation: verification needs only
 * the public key), but it is NOT a certified wallet/custody implementation —
 * keys live in memory/localStorage of the playground. Production E2E crypto
 * lives in rust-sidecar-core (modules/crypto_envelope.rs + blind_relay.rs).
 *
 * Key formats (kept hex/`0x` for backwards compatibility with stored state):
 *   privateKeyHex = "0x" + 64 hex  → raw 32-byte scalar `d` (P-256 order)
 *   publicKeyHex  = "0x04" + 256 hex → uncompressed SEC1 point (0x04‖x‖y)
 *   signatureHex  = hex of the DER-encoded ECDSA/SHA-256 signature
 */

export interface KeyPair {
  publicKeyHex: string;
  privateKeyHex: string;
  keyType: 'ECDSA-P256-SHA256';
  fingerprint: string;
  createdAt: number;
}

// ── base64url helpers (JWK encoding) ────────────────────────────────────

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const b64std = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64std.length % 4 === 0 ? '' : '='.repeat(4 - (b64std.length % 4));
  const bin = atob(b64std + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function hexToBase64Url(hex: string): string {
  return bytesToBase64Url(CryptoEngine.hexToBytes(hex));
}

function base64UrlToHex(b64: string): string {
  return CryptoEngine.bytesToHex(base64UrlToBytes(b64));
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

  // ── ECDSA P-256 internals ─────────────────────────────────────────────

  /** JWK EC private key from a raw 32-byte scalar `d` (hex, con o sin 0x). */
  private static ecPrivateJwk(dHex: string): JsonWebKey {
    const clean = dHex.startsWith('0x') ? dHex.slice(2) : dHex;
    if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
      throw new Error('ECDSA private scalar must be 32 bytes (64 hex chars)');
    }
    return {
      kty: 'EC',
      crv: 'P-256',
      d: hexToBase64Url(clean),
      key_ops: ['sign'],
      ext: true,
    };
  }

  /**
   * Construye un KeyPair ECDSA P-256 real a partir del scalar privado `d`.
   * `dHex` = 64 hex chars (con o sin 0x). La pública se deriva con WebCrypto
   * (export JWK de la private key → x,y → punto SEC1 0x04‖x‖y).
   */
  public static async importKeyPairFromScalar(dHex: string): Promise<KeyPair> {
    const clean = dHex.startsWith('0x') ? dHex.slice(2) : dHex;
    if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
      throw new Error('Invalid private scalar: expected 0x + 64 hex chars');
    }

    const privateKey = await this.crypto.subtle.importKey(
      'jwk',
      this.ecPrivateJwk(clean),
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign']
    );

    // Exportar la parte pública: importKey con solo `d` deriva la pública en
    // los runtimes spec-compliant; si no, exportamos el par desde la private.
    let pubJwk: JsonWebKey;
    try {
      const pubOnly = await this.crypto.subtle.importKey(
        'jwk',
        { kty: 'EC', crv: 'P-256', d: hexToBase64Url(clean) },
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['verify']
      );
      pubJwk = (await this.crypto.subtle.exportKey('jwk', pubOnly)) as JsonWebKey;
    } catch {
      // Fallback: la private key exportable también revela la pública.
      const pair = (await this.crypto.subtle.exportKey('jwk', privateKey)) as JsonWebKey;
      pubJwk = { kty: pair.kty, crv: pair.crv, x: pair.x, y: pair.y };
    }
    if (!pubJwk.x || !pubJwk.y) {
      throw new Error('Failed to derive ECDSA public key from scalar');
    }

    const publicKeyHex = '0x04' + base64UrlToHex(pubJwk.x!) + base64UrlToHex(pubJwk.y!);
    const fingerprint = (await this.sha256(publicKeyHex)).slice(0, 16);

    return {
      privateKeyHex: '0x' + clean.toLowerCase(),
      publicKeyHex,
      keyType: 'ECDSA-P256-SHA256',
      fingerprint,
      createdAt: Date.now(),
    };
  }

  /**
   * Generates a new ECDSA P-256 keypair (real asymmetric crypto).
   * privateKeyHex = scalar `d` (32 bytes). publicKeyHex = punto SEC1
   * 0x04‖x‖y (65 bytes). fingerprint = SHA-256(publicKeyHex)[0:16].
   */
  public static async generateKeyPair(): Promise<KeyPair> {
    const pair = await this.crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );
    const privJwk = (await this.crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
    const pubJwk = (await this.crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey;
    if (!privJwk.d || !pubJwk.x || !pubJwk.y) {
      throw new Error('WebCrypto failed to export ECDSA key material');
    }
    const privateKeyHex = '0x' + base64UrlToHex(privJwk.d).toLowerCase();
    const publicKeyHex = '0x04' + base64UrlToHex(pubJwk.x) + base64UrlToHex(pubJwk.y);
    const fingerprint = (await this.sha256(publicKeyHex)).slice(0, 16);

    return {
      privateKeyHex,
      publicKeyHex,
      keyType: 'ECDSA-P256-SHA256',
      fingerprint,
      createdAt: Date.now(),
    };
  }

  /**
   * Derives a deterministic ECDSA P-256 KeyPair from a human-readable
   * master passphrase or seed (SHA-256(seed) → scalar d, con rehash si el
   * scalar cae fuera del orden del grupo — probabilidad ~2^-32).
   */
  public static async deriveKeyPairFromSeed(seed: string): Promise<KeyPair> {
    const normalized = seed.trim().toLowerCase();
    for (let i = 0; i < 4; i++) {
      const candidate =
        i === 0
          ? await this.sha256('exists:seed:' + normalized)
          : await this.sha256(`exists:seed:${normalized}:${i}`);
      try {
        return await this.importKeyPairFromScalar(candidate);
      } catch {
        // scalar inválido (0 o ≥ n) → probar siguiente derivación
      }
    }
    throw new Error('Could not derive a valid ECDSA scalar from seed');
  }

  /**
   * Signs a payload with real ECDSA P-256/SHA-256.
   * `privateKeyHex` = "0x" + 64 hex (scalar d). Returns hex of the
   * DER-encoded signature. NON-REPUDIATION: anyone can verify with the
   * public key; only the holder of `d` can produce a valid signature.
   */
  public static async signPayload(payload: string, privateKeyHex: string): Promise<string> {
    const privateKey = await this.crypto.subtle.importKey(
      'jwk',
      this.ecPrivateJwk(privateKeyHex),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign']
    );
    const signatureBuffer = await this.crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      privateKey,
      new TextEncoder().encode(payload)
    );
    return this.bytesToHex(new Uint8Array(signatureBuffer));
  }

  /**
   * Verifies an ECDSA P-256/SHA-256 signature.
   * `signatureHex` = hex DER signature (salida de signPayload).
   * `publicKeyHex` = "0x04" + 256 hex (punto SEC1). A diferencia del viejo
   * esquema HMAC, verificar NO requiere la clave privada.
   */
  public static async verifySignature(
    payload: string,
    signatureHex: string,
    publicKeyHex: string
  ): Promise<boolean> {
    try {
      const clean = publicKeyHex.startsWith('0x') ? publicKeyHex.slice(2) : publicKeyHex;
      if (clean.length !== 130 || !clean.startsWith('04')) return false;
      const x = base64UrlFromHex(clean.slice(2, 66));
      const y = base64UrlFromHex(clean.slice(66, 130));
      const publicKey = await this.crypto.subtle.importKey(
        'jwk',
        { kty: 'EC', crv: 'P-256', x, y, key_ops: ['verify'], ext: true },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify']
      );
      const signatureBytes = this.hexToBytes(signatureHex);
      return await this.crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        publicKey,
        signatureBytes,
        new TextEncoder().encode(payload)
      );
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

/** hex → base64url (para JWK x/y). */
function base64UrlFromHex(hex: string): string {
  const bytes = CryptoEngine.hexToBytes(hex);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

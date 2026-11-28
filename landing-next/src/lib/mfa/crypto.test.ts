import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  base32Decode,
  decryptSecret,
  generateSmsCode,
  hashMfaCode,
  verifyTotpCode,
} from './crypto';

describe('base32Decode', () => {
  it('decodifica el vector RFC4648 conocido', () => {
    // "Hello!\xDE\xAD\xBE\xEF" en base32 (RFC 4648)
    const decoded = base32Decode('JBSWY3DPEHPK3PXP');
    expect(decoded.toString('latin1')).toBe('Hello!Þ­¾ï');
    expect([...decoded.subarray(6)]).toEqual([0xde, 0xad, 0xbe, 0xef]);
  });

  it('rechaza caracteres inválidos', () => {
    expect(() => base32Decode('!!!')).toThrow();
  });
});

describe('verifyTotpCode (RFC 6238 vectors, ventana ±1)', () => {
  // Secreto ASCII "12345678901234567890" → base32 RFC6238.
  const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

  it('acepta el código válido en T=59s (counter=1 → 287082)', () => {
    expect(verifyTotpCode('287082', SECRET, 59)).toBe(true);
  });

  it('acepta ventana de drift ±30s', () => {
    // counter=1 sigue en ventana para t=59+30=89? floor(89/30)=2 → window 1..3 incluye counter=1.
    expect(verifyTotpCode('287082', SECRET, 89)).toBe(true);
    // t=29 → window 0..1 incluye counter=1? floor(29/30)=0 → -1..1 → 0,1 sí (i=-1 da -1, i=0 da 0, i=1 da 1)
    expect(verifyTotpCode('287082', SECRET, 29)).toBe(true);
  });

  it('rechaza código incorrecto y formato inválido', () => {
    expect(verifyTotpCode('000000', SECRET, 59)).toBe(false);
    expect(verifyTotpCode('12345', SECRET, 59)).toBe(false);
    expect(verifyTotpCode('abcdef', SECRET, 59)).toBe(false);
  });
});

describe('hashMfaCode / generateSmsCode', () => {
  it('hashMfaCode es sha256 hex estable', () => {
    expect(hashMfaCode('123456')).toBe(
      '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92'
    );
  });

  it('generateSmsCode devuelve 6 dígitos', () => {
    for (let i = 0; i < 20; i++) {
      expect(generateSmsCode()).toMatch(/^\d{6}$/);
    }
  });
});

describe('decryptSecret (formato compartido con Express)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('descifra el formato iv:authTag:cipher de mfaService', async () => {
    vi.stubEnv('ENCRYPTION_KEY', 'test-encryption-key-with-at-least-32-chars!');
    const crypto = await import('crypto');

    // Reproducir encryptSecret() de mfaService.ts
    const secret = 'JBSWY3DPEHPK3PXP';
    const iv = crypto.randomBytes(16);
    const key = crypto.scryptSync(process.env.ENCRYPTION_KEY!, 'salt', 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(secret, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    const stored = `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;

    expect(decryptSecret(stored)).toBe(secret);
  });

  it('falla con formato inválido', () => {
    vi.stubEnv('ENCRYPTION_KEY', 'test-encryption-key-with-at-least-32-chars!');
    expect(() => decryptSecret('not-a-valid-format')).toThrow(
      'Invalid encrypted MFA secret format'
    );
  });

  it('falla sin ENCRYPTION_KEY', () => {
    vi.stubEnv('ENCRYPTION_KEY', '');
    expect(() => decryptSecret('aa:bb:cc')).toThrow(/ENCRYPTION_KEY/);
  });
});

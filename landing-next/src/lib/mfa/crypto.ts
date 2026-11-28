/**
 * Primitivas criptográficas del MFA — port fiel de
 * server/services/mfaService.ts para que los secretos TOTP y los
 * códigos SMS/recovery escritos por Express validen igual acá.
 *
 * Formatos compartidos (NO cambiar sin coordinar con Express):
 *  - totp_secret en mfa_settings: "ivHex:authTagHex:cipherHex",
 *    AES-256-GCM, clave = scryptSync(ENCRYPTION_KEY, 'salt', 32).
 *  - sms_code / backup_codes: sha256 hex del código en plano.
 *  - TOTP: HMAC-SHA1, 6 dígitos, período 30s, ventana ±1 (clock drift).
 *  - Base32 secret: alfabeto RFC4648 (mismo que otplib/thirty-two).
 */

import * as crypto from 'crypto';

// ─── Base32 (RFC4648, sin padding) ──────────────────────────────────────────

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) throw new Error(`Invalid base32 character: ${char}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

// ─── TOTP ───────────────────────────────────────────────────────────────────

function hotp(secretBuffer: Buffer, counterHex: string): string {
  const hmac = crypto.createHmac('sha1', secretBuffer);
  hmac.update(Buffer.from(counterHex, 'hex'));
  const hmacResult = hmac.digest();

  const offset = (hmacResult[hmacResult.length - 1] ?? 0) & 0x0f;
  const code =
    (((hmacResult[offset] ?? 0) & 0x7f) << 24) |
    (((hmacResult[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmacResult[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmacResult[offset + 3] ?? 0) & 0xff);

  return (code % 1000000).toString().padStart(6, '0');
}

/**
 * Verifica un código TOTP de 6 dígitos contra el secreto base32.
 * Acepta ventana ±1 período (30s) por clock drift — igual que Express.
 * `nowSeconds` es inyectable solo para tests (default: Date.now()).
 */
export function verifyTotpCode(
  token: string,
  base32Secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  if (!/^\d{6}$/.test(token)) return false;
  const secretBuffer = base32Decode(base32Secret);
  const time = Math.floor(nowSeconds / 30);

  for (let i = -1; i <= 1; i++) {
    const counter = (time + i).toString(16).padStart(16, '0');
    if (hotp(secretBuffer, counter) === token) return true;
  }
  return false;
}

// ─── Cifrado de secretos en reposo (AES-256-GCM + scrypt) ───────────────────

const ALGORITHM = 'aes-256-gcm';

function getEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY;
  if (!key || key.length < 32) {
    throw new Error('ENCRYPTION_KEY environment variable is required (min 32 chars)');
  }
  return key;
}

export function isMfaEncryptionConfigured(): boolean {
  const key = process.env.ENCRYPTION_KEY;
  return Boolean(key && key.length >= 32);
}

/** Descifra "ivHex:authTagHex:cipherHex" → secreto TOTP en plano. */
export function decryptSecret(encrypted: string): string {
  const [ivHex, authTagHex, encryptedData] = encrypted.split(':');
  if (!ivHex || !authTagHex || !encryptedData) {
    throw new Error('Invalid encrypted MFA secret format');
  }

  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const key = crypto.scryptSync(getEncryptionKey(), 'salt', 32);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  return decipher.update(encryptedData, 'hex', 'utf8') + decipher.final('utf8');
}

// ─── Hash de códigos (sms_code y backup_codes) ──────────────────────────────

/** sha256 hex — mismo hashBackupCode de mfaService.ts. */
export function hashMfaCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

/** Código SMS de 6 dígitos vía CSPRNG (crypto.randomInt, no Math.random). */
export function generateSmsCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

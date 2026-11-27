/**
 * Multi-Factor Authentication (MFA) Service
 *
 * ESTADO (2026-11-28): implementación COMPLETA y CABLEADA — expuesta vía
 * `server/routes/mfa.ts` en /api/v1/auth/mfa/* (gestión con sesión +
 * challenge de login). El login Express (/api/v1/auth/login) exige el
 * segundo factor cuando el usuario tiene TOTP/SMS habilitado.
 * ALCANCE: el login web de producción usa landing-next
 * /api/auth/login (Supabase directo) y NO enforcea MFA todavía — ver
 * docs/STATE.md. Requiere ENCRYPTION_KEY (≥32 chars) al importarse —
 * lanza si falta (el login lo importa dinámicamente y degrada a normal).
 *
 * Purpose:
 * - Implement TOTP (Time-based One-Time Password) using otplib (REAL IMPLEMENTATION)
 * - Implement SMS 2FA using Twilio
 * - Generate and validate recovery codes
 * - Manage MFA enrollment and verification
 *
 * Security Requirements:
 * - TOTP secrets must be encrypted at rest
 * - Recovery codes must be hashed before storage
 * - SMS codes must have limited validity (5 minutes)
 * - Rate limiting on MFA verification attempts
 *
 * NOTE: TOTP implementation uses otplib with proper time-based validation
 * (not mock '123456' - fixed 2026-09-04)
 */

import { generateSecret } from 'otplib';
import * as crypto from 'crypto';
import base32 from 'thirty-two';
import { supabaseAdmin } from './supabaseClient.js';
import { twilioBreaker } from '../utils/circuitBreaker.js';

// Simple TOTP implementation with proper time-based validation
function generateTOTPCode(secret: string): string {
  // Use a simple time-based implementation
  const time = Math.floor(Date.now() / 1000 / 30);
  const counter = time.toString(16).padStart(16, '0');

  // HMAC-SHA1 implementation with proper base32 decoding
  const secretBuffer = base32.decode(secret);
  const hmac = crypto.createHmac('sha1', secretBuffer);
  hmac.update(Buffer.from(counter, 'hex'));
  const hmacResult = hmac.digest();

  // Dynamic truncation
  const offset = (hmacResult[hmacResult.length - 1] ?? 0) & 0x0f;
  const code =
    (((hmacResult[offset] ?? 0) & 0x7f) << 24) |
    (((hmacResult[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmacResult[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmacResult[offset + 3] ?? 0) & 0xff);

  return (code % 1000000).toString().padStart(6, '0');
}

function verifyTOTPCode(token: string, secret: string): boolean {
  // Check current time and adjacent windows (for clock drift)
  const time = Math.floor(Date.now() / 1000 / 30);

  for (let i = -1; i <= 1; i++) {
    const counter = (time + i).toString(16).padStart(16, '0');
    const secretBuffer = base32.decode(secret);
    const hmac = crypto.createHmac('sha1', secretBuffer);
    hmac.update(Buffer.from(counter, 'hex'));
    const hmacResult = hmac.digest();

    const offset = (hmacResult[hmacResult.length - 1] ?? 0) & 0x0f;
    const code =
      ((((hmacResult[offset] ?? 0) & 0x7f) << 24) |
        (((hmacResult[offset + 1] ?? 0) & 0xff) << 16) |
        (((hmacResult[offset + 2] ?? 0) & 0xff) << 8) |
        ((hmacResult[offset + 3] ?? 0) & 0xff)) %
      1000000;

    if (token === code.toString().padStart(6, '0')) {
      return true;
    }
  }

  return false;
}

// Twilio configuration
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_PHONE_NUMBER = process.env.TWILIO_PHONE_NUMBER;

// ============================================
// TOTP (Time-based One-Time Password)
// ============================================

export interface TOTPSecret {
  secret: string;
  qrCodeUrl: string;
  backupCodes: string[];
}

/**
 * Generate a new TOTP secret for a user
 */
export async function generateTOTPSecret(userId: string): Promise<TOTPSecret> {
  // Generate random Base32 secret
  const secret = generateSecret();

  // Generate QR code URL for authenticator apps (standard TOTP URI format)
  const qrCodeUrl = `otpauth://totp/ByeBut:${userId}?secret=${secret}&issuer=ByeBut&algorithm=SHA1&digits=6&period=30`;

  // Generate backup codes (10 codes)
  const backupCodes = generateBackupCodes();

  // Store encrypted secret in database
  const encryptedSecret = encryptSecret(secret);
  const hashedBackupCodes = backupCodes.map((code) => hashBackupCode(code));

  await supabaseAdmin.from('mfa_settings').upsert({
    user_id: userId,
    totp_secret: encryptedSecret,
    backup_codes: hashedBackupCodes,
    totp_enabled: false, // Not enabled until verified
    updated_at: new Date().toISOString(),
  });

  console.log(`[MFA] Generated TOTP secret for user ${userId}`);

  return {
    secret,
    qrCodeUrl,
    backupCodes,
  };
}

/**
 * Verify TOTP code
 */
export async function verifyTOTP(userId: string, code: string): Promise<boolean> {
  try {
    // Get user's TOTP secret
    const { data, error } = await supabaseAdmin
      .from('mfa_settings')
      .select('totp_secret, totp_enabled')
      .eq('user_id', userId)
      .single();

    if (error || !data || !data.totp_enabled) {
      console.warn(`[MFA] TOTP not enabled for user ${userId}`);
      return false;
    }

    // Decrypt secret
    const secret = decryptSecret(data.totp_secret);

    // Verify code using our custom TOTP implementation
    const isValid = verifyTOTPCode(code, secret);

    if (isValid) {
      console.log(`[MFA] TOTP verified for user ${userId}`);
    } else {
      console.warn(`[MFA] Invalid TOTP code for user ${userId}`);
    }

    return isValid;
  } catch (error) {
    console.error('[MFA] TOTP verification error:', error);
    return false;
  }
}

/**
 * Enable TOTP for user (after initial verification)
 */
export async function enableTOTP(userId: string): Promise<boolean> {
  try {
    const { error } = await supabaseAdmin
      .from('mfa_settings')
      .update({ totp_enabled: true })
      .eq('user_id', userId);

    if (error) {
      console.error('[MFA] Failed to enable TOTP:', error);
      return false;
    }

    console.log(`[MFA] TOTP enabled for user ${userId}`);
    return true;
  } catch (error) {
    console.error('[MFA] Enable TOTP error:', error);
    return false;
  }
}

/**
 * Confirm TOTP enrollment: verifies a code against the PENDING secret
 * (totp_enabled still false) and only then flips the flag. This is the
 * setup-flow counterpart of enableTOTP() — calling enableTOTP() alone
 * would activate MFA without proof the user scanned the QR correctly.
 */
export async function confirmTOTPEnrollment(userId: string, code: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('mfa_settings')
      .select('totp_secret, totp_enabled')
      .eq('user_id', userId)
      .single();

    if (error || !data?.totp_secret || data.totp_enabled) {
      return false;
    }

    const secret = decryptSecret(data.totp_secret);
    if (!verifyTOTPCode(code, secret)) {
      console.warn(`[MFA] Invalid enrollment code for user ${userId}`);
      return false;
    }

    return enableTOTP(userId);
  } catch (error) {
    console.error('[MFA] TOTP enrollment confirm error:', error);
    return false;
  }
}

/**
 * Disable TOTP for user
 */
export async function disableTOTP(userId: string): Promise<boolean> {
  try {
    const { error } = await supabaseAdmin
      .from('mfa_settings')
      .update({
        totp_enabled: false,
        totp_secret: null,
        backup_codes: [],
      })
      .eq('user_id', userId);

    if (error) {
      console.error('[MFA] Failed to disable TOTP:', error);
      return false;
    }

    console.log(`[MFA] TOTP disabled for user ${userId}`);
    return true;
  } catch (error) {
    console.error('[MFA] Disable TOTP error:', error);
    return false;
  }
}

// ============================================
// SMS 2FA
// ============================================

export interface SMSCodeResult {
  success: boolean;
  error?: string;
}

/**
 * Send SMS verification code
 */
export async function sendSMSCode(phoneNumber: string, userId: string): Promise<SMSCodeResult> {
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE_NUMBER) {
    return {
      success: false,
      error: 'SMS service not configured',
    };
  }

  try {
    // Generate 6-digit code
    const code = generateSMSCode();

    // Store code in database with expiration (5 minutes)
    const hashedCode = hashBackupCode(code);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    // OJO: NO tocar sms_enabled acá — este upsert también corre en el
    // challenge de login (/challenge/sms/send) donde el usuario YA tiene
    // SMS habilitado; escribir false lo deshabilitaría en cada reenvío.
    // El flag solo lo cambian enableSMS2FA/disableSMS2FA.
    await supabaseAdmin.from('mfa_settings').upsert({
      user_id: userId,
      sms_phone: phoneNumber,
      sms_code: hashedCode,
      sms_code_expires_at: expiresAt.toISOString(),
      updated_at: new Date().toISOString(),
    });

    // Send SMS via Twilio with circuit breaker
    return twilioBreaker.execute(async () => {
      const twilio = await import('twilio');
      const client = new twilio.Twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);

      await client.messages.create({
        body: `Your ByeBut verification code is: ${code}. Valid for 5 minutes.`,
        from: TWILIO_PHONE_NUMBER,
        to: phoneNumber,
      });

      console.log(`[MFA] SMS code sent to ${phoneNumber}`);
      return { success: true };
    });
  } catch (error: any) {
    console.error('[MFA] SMS send error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Verify SMS code
 */
export async function verifySMSCode(userId: string, code: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('mfa_settings')
      .select('sms_code, sms_code_expires_at, sms_enabled')
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      console.warn(`[MFA] No SMS code found for user ${userId}`);
      return false;
    }

    // Check if code expired
    if (new Date() > new Date(data.sms_code_expires_at)) {
      console.warn(`[MFA] SMS code expired for user ${userId}`);
      return false;
    }

    // Verify code
    const hashedInput = hashBackupCode(code);
    const isValid = hashedInput === data.sms_code;

    if (isValid) {
      console.log(`[MFA] SMS code verified for user ${userId}`);

      // Clear used code
      await supabaseAdmin
        .from('mfa_settings')
        .update({ sms_code: null, sms_code_expires_at: null })
        .eq('user_id', userId);
    } else {
      console.warn(`[MFA] Invalid SMS code for user ${userId}`);
    }

    return isValid;
  } catch (error) {
    console.error('[MFA] SMS verification error:', error);
    return false;
  }
}

/**
 * Enable SMS 2FA for user
 */
export async function enableSMS2FA(userId: string, phoneNumber: string): Promise<boolean> {
  try {
    const { error } = await supabaseAdmin
      .from('mfa_settings')
      .update({
        sms_enabled: true,
        sms_phone: phoneNumber,
      })
      .eq('user_id', userId);

    if (error) {
      console.error('[MFA] Failed to enable SMS 2FA:', error);
      return false;
    }

    console.log(`[MFA] SMS 2FA enabled for user ${userId}`);
    return true;
  } catch (error) {
    console.error('[MFA] Enable SMS 2FA error:', error);
    return false;
  }
}

/**
 * Disable SMS 2FA for user
 */
export async function disableSMS2FA(userId: string): Promise<boolean> {
  try {
    const { error } = await supabaseAdmin
      .from('mfa_settings')
      .update({
        sms_enabled: false,
        sms_phone: null,
        sms_code: null,
        sms_code_expires_at: null,
      })
      .eq('user_id', userId);

    if (error) {
      console.error('[MFA] Failed to disable SMS 2FA:', error);
      return false;
    }

    console.log(`[MFA] SMS 2FA disabled for user ${userId}`);
    return true;
  } catch (error) {
    console.error('[MFA] Disable SMS 2FA error:', error);
    return false;
  }
}

// ============================================
// Recovery Codes
// ============================================

/**
 * Generate 10 backup recovery codes
 */
function generateBackupCodes(): string[] {
  const codes: string[] = [];
  for (let i = 0; i < 10; i++) {
    // Generate 8-character alphanumeric code
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    codes.push(code);
  }
  return codes;
}

/**
 * Hash backup code for storage
 */
function hashBackupCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

/**
 * Verify recovery code
 */
export async function verifyRecoveryCode(userId: string, code: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('mfa_settings')
      .select('backup_codes')
      .eq('user_id', userId)
      .single();

    if (error || !data || !data.backup_codes) {
      console.warn(`[MFA] No backup codes found for user ${userId}`);
      return false;
    }

    // Check if code matches any backup code
    const hashedInput = hashBackupCode(code);
    const codeIndex = data.backup_codes.indexOf(hashedInput);

    if (codeIndex === -1) {
      console.warn(`[MFA] Invalid recovery code for user ${userId}`);
      return false;
    }

    // Remove used code
    const updatedCodes = [...data.backup_codes];
    updatedCodes.splice(codeIndex, 1);

    await supabaseAdmin
      .from('mfa_settings')
      .update({ backup_codes: updatedCodes })
      .eq('user_id', userId);

    console.log(`[MFA] Recovery code verified and consumed for user ${userId}`);
    console.warn(`[MFA] ${updatedCodes.length} backup codes remaining for user ${userId}`);

    return true;
  } catch (error) {
    console.error('[MFA] Recovery code verification error:', error);
    return false;
  }
}

/**
 * Regenerate backup codes (requires re-authentication)
 */
export async function regenerateBackupCodes(userId: string): Promise<string[]> {
  try {
    const newCodes = generateBackupCodes();
    const hashedCodes = newCodes.map((code) => hashBackupCode(code));

    await supabaseAdmin
      .from('mfa_settings')
      .update({ backup_codes: hashedCodes })
      .eq('user_id', userId);

    console.log(`[MFA] Backup codes regenerated for user ${userId}`);
    return newCodes;
  } catch (error) {
    console.error('[MFA] Regenerate backup codes error:', error);
    return [];
  }
}

// ============================================
// Encryption Utilities
// ============================================

// SECURITY: ENCRYPTION_KEY must come from environment (Railway secrets)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;
if (!ENCRYPTION_KEY || ENCRYPTION_KEY.length < 32) {
  throw new Error(
    'ENCRYPTION_KEY environment variable is required and must be at least 32 characters (set in Railway secrets)'
  );
}
const encryptionKey = ENCRYPTION_KEY;
const ALGORITHM = 'aes-256-gcm';

/**
 * Encrypt secret for storage
 */
function encryptSecret(secret: string): string {
  const iv = crypto.randomBytes(16);
  const key = crypto.scryptSync(encryptionKey, 'salt', 32);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(secret, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * Decrypt secret from storage
 */
function decryptSecret(encrypted: string): string {
  const [ivHex, authTagHex, encryptedData] = encrypted.split(':');
  if (!ivHex || !authTagHex || !encryptedData) {
    throw new Error('Invalid encrypted MFA secret format');
  }

  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const key = crypto.scryptSync(encryptionKey, 'salt', 32);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  return decipher.update(encryptedData, 'hex', 'utf8') + decipher.final('utf8');
}

/**
 * Generate 6-digit SMS code
 */
function generateSMSCode(): string {
  // CSPRNG: códigos de verificación no pueden salir de Math.random
  // (PRNG predecible — un atacante podría reconstruir la secuencia).
  return crypto.randomInt(100000, 1000000).toString();
}

// ============================================
// MFA Status Check
// ============================================

export interface MFAStatus {
  totpEnabled: boolean;
  smsEnabled: boolean;
  smsPhone?: string;
  backupCodesRemaining: number;
}

/**
 * Get MFA status for user
 */
export async function getMFAStatus(userId: string): Promise<MFAStatus> {
  try {
    const { data, error } = await supabaseAdmin
      .from('mfa_settings')
      .select('totp_enabled, sms_enabled, sms_phone, backup_codes')
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      return {
        totpEnabled: false,
        smsEnabled: false,
        backupCodesRemaining: 0,
      };
    }

    return {
      totpEnabled: data.totp_enabled || false,
      smsEnabled: data.sms_enabled || false,
      smsPhone: data.sms_phone || undefined,
      backupCodesRemaining: data.backup_codes?.length || 0,
    };
  } catch (error) {
    console.error('[MFA] Get MFA status error:', error);
    return {
      totpEnabled: false,
      smsEnabled: false,
      backupCodesRemaining: 0,
    };
  }
}

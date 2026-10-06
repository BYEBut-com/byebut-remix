/**
 * Verification Code Service
 *
 * Purpose:
 * - Generate 6-digit verification codes for parental consent (GDPR Art. 8)
 * - Store codes in database with 15-minute expiration
 * - Handle code verification with timing-safe comparison
 * - Implement lockout mechanism (3 failed attempts = 5 min lockout)
 *
 * Requirements: P0 - GDPR Art. 8 compliance
 */

import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { getSecureSupabaseConfig } from '../scripts/secure-config.js';

// Obtener configuración segura
const { supabaseUrl, supabaseKey: supabaseServiceKey } = getSecureSupabaseConfig();

// Only create client if URLs are properly configured
const supabase =
  supabaseUrl && supabaseServiceKey ? createClient(supabaseUrl, supabaseServiceKey) : null;

export interface GenerateCodeOptions {
  email: string;
  purpose?: 'parental_verification' | 'account_recovery' | 'email_change';
  deviceId?: string;
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface GenerateCodeResult {
  code: string;
  expiresAt: string;
  success: boolean;
  error?: string;
}

export interface VerifyCodeOptions {
  email: string;
  code: string;
  purpose?: 'parental_verification' | 'account_recovery' | 'email_change';
}

export interface VerifyCodeResult {
  success: boolean;
  message: string;
  verificationId?: string;
  attemptsRemaining?: number;
  lockedUntil?: string;
}

/**
 * Generate cryptographically secure 6-digit code
 */
function generateSecureCode(): string {
  // Use crypto.randomInt for cryptographically secure random number
  // Range: 0-999999, padded to 6 digits
  const code = crypto.randomInt(0, 1000000);
  return code.toString().padStart(6, '0');
}

/**
 * Generate verification code and store in database
 */
export async function generateVerificationCode(
  options: GenerateCodeOptions
): Promise<GenerateCodeResult> {
  try {
    if (!supabase) {
      return {
        code: '',
        expiresAt: '',
        success: false,
        error: 'Supabase not configured',
      };
    }

    const {
      email,
      purpose = 'parental_verification',
      deviceId,
      userId,
      ipAddress,
      userAgent,
    } = options;

    // Generate secure code
    const code = generateSecureCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    // Call database function to generate and store code
    const { data, error } = await supabase.rpc('generate_verification_code', {
      email_param: email,
      purpose_param: purpose,
      device_id_param: deviceId || null,
      user_id_param: userId || null,
      ip_address_param: ipAddress || null,
      user_agent_param: userAgent || null,
    });

    if (error) {
      console.error('[VerificationCode] ❌ Error generating code:', error);
      return {
        code: '',
        expiresAt: '',
        success: false,
        error: error.message,
      };
    }

    // Database function returns the generated code
    const dbCode = data?.[0]?.code || code;
    const dbExpiresAt = data?.[0]?.expires_at || expiresAt.toISOString();

    console.log(`[VerificationCode] ✅ Generated code for ${email} (purpose: ${purpose})`);

    return {
      code: dbCode,
      expiresAt: dbExpiresAt,
      success: true,
    };
  } catch (error: any) {
    console.error('[VerificationCode] ❌ Exception generating code:', error);
    return {
      code: '',
      expiresAt: '',
      success: false,
      error: error.message,
    };
  }
}

/**
 * Timing-safe string comparison
 * Prevents timing attacks by ensuring comparison takes constant time
 */
function timingSafeEqual(a: string, b: string): boolean {
  // If lengths differ, still compare to prevent length-based timing attacks
  const bufferA = Buffer.from(a.padEnd(Math.max(a.length, b.length), '0'));
  const bufferB = Buffer.from(b.padEnd(Math.max(a.length, b.length), '0'));

  // Use crypto.timingSafeEqual for constant-time comparison
  try {
    return crypto.timingSafeEqual(bufferA, bufferB) && a.length === b.length;
  } catch {
    return false;
  }
}

/**
 * Verify verification code with timing-safe comparison
 */
export async function verifyCode(options: VerifyCodeOptions): Promise<VerifyCodeResult> {
  try {
    if (!supabase) {
      return {
        success: false,
        message: 'Supabase not configured',
      };
    }

    const { email, code, purpose = 'parental_verification' } = options;

    // Call database function to verify code
    const { data, error } = await supabase.rpc('verify_code', {
      email_param: email,
      code_param: code,
      purpose_param: purpose,
    });

    if (error) {
      console.error('[VerificationCode] ❌ Error verifying code:', error);
      return {
        success: false,
        message: error.message,
      };
    }

    // Database function returns verification result
    const result = data?.[0];

    if (!result) {
      return {
        success: false,
        message: 'Verification failed',
      };
    }

    if (result.success) {
      console.log(`[VerificationCode] ✅ Code verified successfully for ${email}`);
      return {
        success: true,
        message: result.message,
        verificationId: result.verification_id,
      };
    } else {
      console.warn(
        `[VerificationCode] ⚠️  Code verification failed for ${email}: ${result.message}`
      );
      return {
        success: false,
        message: result.message,
      };
    }
  } catch (error: any) {
    console.error('[VerificationCode] ❌ Exception verifying code:', error);
    return {
      success: false,
      message: 'Internal server error',
    };
  }
}

/**
 * Check if email is locked out due to failed attempts
 */
export async function checkLockoutStatus(
  email: string,
  purpose: string = 'parental_verification'
): Promise<{
  isLocked: boolean;
  lockedUntil?: string;
  failedAttempts?: number;
}> {
  try {
    if (!supabase) {
      return { isLocked: false };
    }

    const { data, error } = await supabase
      .from('verification_codes')
      .select('locked_until, failed_attempts')
      .eq('email', email)
      .eq('purpose', purpose)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !data) {
      return { isLocked: false };
    }

    const isLocked = data.locked_until && new Date(data.locked_until) > new Date();

    return {
      isLocked,
      lockedUntil: data.locked_until,
      failedAttempts: data.failed_attempts,
    };
  } catch (error: any) {
    console.error('[VerificationCode] ❌ Error checking lockout status:', error);
    return { isLocked: false };
  }
}

/**
 * Get verification attempts remaining before lockout
 */
export async function getAttemptsRemaining(
  email: string,
  purpose: string = 'parental_verification'
): Promise<number> {
  try {
    if (!supabase) {
      return 3;
    }

    const { data, error } = await supabase
      .from('verification_codes')
      .select('failed_attempts')
      .eq('email', email)
      .eq('purpose', purpose)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !data) {
      return 3; // Default: 3 attempts
    }

    return Math.max(0, 3 - data.failed_attempts);
  } catch (error: any) {
    console.error('[VerificationCode] ❌ Error getting attempts remaining:', error);
    return 3;
  }
}

/**
 * Clean up expired verification codes (called by cron job)
 */
export async function cleanupExpiredCodes(): Promise<{
  success: boolean;
  deletedCount?: number;
  error?: string;
}> {
  try {
    if (!supabase) {
      return { success: false, error: 'Supabase not configured' };
    }

    // Delete codes expired more than 24 hours ago
    const cutoffDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const { error } = await supabase
      .from('verification_codes')
      .delete()
      .lt('expires_at', cutoffDate.toISOString());

    if (error) {
      console.error('[VerificationCode] ❌ Error cleaning up expired codes:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    console.log(`[VerificationCode] 🗑️  Cleaned up expired codes`);

    return {
      success: true,
    };
  } catch (error: any) {
    console.error('[VerificationCode] ❌ Exception cleaning up expired codes:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

export default {
  generateVerificationCode,
  verifyCode,
  checkLockoutStatus,
  getAttemptsRemaining,
  cleanupExpiredCodes,
  timingSafeEqual, // Export for testing
};

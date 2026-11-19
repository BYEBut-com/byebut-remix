/**
 * ByeBut Backend - OTP Service
 *
 * Handles One-Time Password (OTP) generation and verification for phone-based authentication.
 * Integrates with Twilio for SMS delivery and Supabase verification_codes table.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Usage:
 *   import { sendOtp, verifyOtp } from '../services/otpService.js';
 */

import twilio from 'twilio';
import { supabaseAdmin } from './supabaseClient.js';
import { randomInt, randomUUID } from 'crypto';

// Constants
const TWILIO_ACCOUNT_SID_ENV = 'TWILIO_ACCOUNT_SID';
const TWILIO_AUTH_TOKEN_ENV = 'TWILIO_AUTH_TOKEN';
const TWILIO_FROM_NUMBER_ENV = 'TWILIO_FROM_NUMBER';
const OTP_LENGTH = 6;
const OTP_MIN = 100000;
const OTP_MAX = 999999;
const OTP_EXPIRY_MINUTES = 10;
const VERIFICATION_CODES_TABLE = 'verification_codes';

const TWILIO_ACCOUNT_SID = process.env[TWILIO_ACCOUNT_SID_ENV];
const TWILIO_AUTH_TOKEN = process.env[TWILIO_AUTH_TOKEN_ENV];
const TWILIO_FROM_NUMBER = process.env[TWILIO_FROM_NUMBER_ENV];

export interface OtpPurpose {
  phone_verification: string;
  password_reset: string;
  device_pairing: string;
  parental_consent: string;
}

export type OtpPurposeKey = keyof OtpPurpose;

export interface SendOtpResult {
  success: boolean;
  message: string;
  verificationId?: string;
  expiresAt?: string;
  error?: string;
}

export interface VerifyOtpResult {
  success: boolean;
  message: string;
  userId?: string;
  error?: string;
}

/**
 * Generate a 6-digit OTP code
 */
function generateOtpCode(): string {
  return randomInt(OTP_MIN, OTP_MAX + 1).toString();
}

function formatPhoneNumber(phone: string): string {
  // Remove all non-numeric characters
  const cleaned = phone.replace(/\D/g, '');

  // If starts with 0, replace with country code (Uruguay: +598)
  if (cleaned.startsWith('0') && cleaned.length === 9) {
    return '+598' + cleaned.substring(1);
  }

  // If already has country code format
  if (cleaned.startsWith('598') && cleaned.length === 11) {
    return '+' + cleaned;
  }

  // Default: assume Uruguay if no country code
  if (cleaned.length === 8) {
    return '+598' + cleaned;
  }

  // Return as-is if already has + prefix
  if (phone.startsWith('+')) {
    return phone;
  }

  // Fallback: add + if missing
  return '+' + cleaned;
}

/**
 * Send OTP via SMS using Twilio
 */
async function sendSmsOtp(
  phoneNumber: string,
  code: string,
  purpose: OtpPurposeKey
): Promise<boolean> {
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM_NUMBER) {
    console.error('[OTP Service] Twilio credentials not configured');
    return false;
  }

  try {
    const client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);

    const message =
      purpose === 'phone_verification'
        ? `Tu código de verificación ByeBut es: ${code}. Expira en 15 minutos. No lo compartas con nadie.`
        : purpose === 'password_reset'
          ? `Tu código de restablecimiento ByeBut es: ${code}. Expira en 15 minutos. Si no solicitaste esto, ignora este mensaje.`
          : `Tu código ByeBut es: ${code}. Expira en 15 minutos.`;

    await client.messages.create({
      body: message,
      from: TWILIO_FROM_NUMBER,
      to: phoneNumber,
    });

    console.log(`[OTP Service] SMS sent to ${phoneNumber} for purpose: ${purpose}`);
    return true;
  } catch (error: any) {
    console.error('[OTP Service] Failed to send SMS:', error.message);

    // For trial accounts, log the code instead of failing
    if (error.message.includes('template') || error.message.includes('Trial')) {
      console.log(`[OTP Service] Trial account - OTP code for ${phoneNumber}: ${code}`);
      return true; // Continue with flow for development
    }

    return false;
  }
}

/**
 * Send OTP to phone number
 */
export async function sendOtp(
  phoneNumber: string,
  purpose: OtpPurposeKey = 'phone_verification',
  userId?: string,
  deviceId?: string
): Promise<SendOtpResult> {
  try {
    const formattedPhone = formatPhoneNumber(phoneNumber);
    const code = generateOtpCode();
    const email = `${formattedPhone}@byebut.sms`; // Use phone as email identifier for verification_codes table

    // Invalidate previous unused codes for the same phone/purpose
    await supabaseAdmin
      .from('verification_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('email', email)
      .eq('purpose', purpose)
      .is('used_at', null);

    // Insert new verification code directly
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes

    const { data, error } = await supabaseAdmin
      .from('verification_codes')
      .insert({
        email,
        code,
        purpose,
        user_id: userId || null,
        device_id: deviceId || null,
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (error) {
      console.error('[OTP Service] Failed to generate verification code:', error);
      return {
        success: false,
        message: 'Failed to generate verification code',
        error: error.message,
      };
    }

    // Send SMS with the code
    const smsSent = await sendSmsOtp(formattedPhone, code, purpose);

    if (!smsSent) {
      return {
        success: false,
        message: 'Failed to send SMS. Please try again.',
        error: 'SMS_SEND_FAILED',
      };
    }

    return {
      success: true,
      message: 'OTP sent successfully',
      verificationId: data?.id,
      expiresAt: data?.expires_at,
    };
  } catch (error: any) {
    console.error('[OTP Service] Error sending OTP:', error);
    return {
      success: false,
      message: 'Failed to send OTP',
      error: error.message,
    };
  }
}

/**
 * Verify OTP code
 */
export async function verifyOtp(
  phoneNumber: string,
  code: string,
  purpose: OtpPurposeKey = 'phone_verification'
): Promise<VerifyOtpResult> {
  try {
    const formattedPhone = formatPhoneNumber(phoneNumber);
    const email = `${formattedPhone}@byebut.sms`;

    // Find active verification code
    const { data: verification, error: fetchError } = await supabaseAdmin
      .from('verification_codes')
      .select('*')
      .eq('email', email)
      .eq('purpose', purpose)
      .eq('code', code)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (fetchError || !verification) {
      console.error('[OTP Service] Failed to find verification code:', fetchError);
      return {
        success: false,
        message: 'Invalid or expired code',
        error: 'INVALID_CODE',
      };
    }

    // Check if locked due to failed attempts
    if (verification.locked_until && new Date(verification.locked_until) > new Date()) {
      return {
        success: false,
        message: 'Too many failed attempts. Please try again later.',
        error: 'LOCKED',
      };
    }

    // Mark code as used
    const { error: updateError } = await supabaseAdmin
      .from('verification_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', verification.id);

    if (updateError) {
      console.error('[OTP Service] Failed to mark code as used:', updateError);
    }

    return {
      success: true,
      message: 'Code verified successfully',
      userId: verification.user_id,
    };
  } catch (error: any) {
    console.error('[OTP Service] Error verifying OTP:', error);
    return {
      success: false,
      message: 'Failed to verify code',
      error: error.message,
    };
  }
}

/**
 * Resend OTP (rate limited)
 */
export async function resendOtp(
  phoneNumber: string,
  purpose: OtpPurposeKey = 'phone_verification',
  userId?: string,
  deviceId?: string
): Promise<SendOtpResult> {
  // Check if there's a recent code (within 60 seconds) to prevent spam
  const formattedPhone = formatPhoneNumber(phoneNumber);
  const email = `${formattedPhone}@byebut.sms`;

  const { data: existingCodes, error: checkError } = await supabaseAdmin
    .from('verification_codes')
    .select('*')
    .eq('email', email)
    .eq('purpose', purpose)
    .eq('used_at', null)
    .gt('created_at', new Date(Date.now() - 60000).toISOString())
    .order('created_at', { ascending: false })
    .limit(1);

  if (checkError) {
    console.error('[OTP Service] Error checking recent codes:', checkError);
  }

  if (existingCodes && existingCodes.length > 0) {
    return {
      success: false,
      message: 'Please wait 60 seconds before requesting a new code',
      error: 'RATE_LIMITED',
    };
  }

  // Send new OTP
  return sendOtp(phoneNumber, purpose, userId, deviceId);
}

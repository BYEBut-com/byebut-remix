/**
 * MFA service para el login web — port de server/services/mfaService.ts
 * limitado a lo que el challenge de login necesita:
 *
 *  - getMfaStatus: factores habilitados en mfa_settings (misma tabla que
 *    Express — TOTP/SMS habilitados desde /api/v1/auth/mfa/* aplican
 *    también al login web).
 *  - verifyMfaCode: dispatch totp | sms | recovery (mismos hashes y
 *    mismos formatos que Express).
 *  - sendLoginSmsCode: genera código, lo guarda hasheado con expiración
 *    5min y lo envía por Twilio REST (mismo provider/env vars que
 *    mfaService: TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_PHONE_NUMBER).
 *
 * Degradación honesta:
 *  - Sin ENCRYPTION_KEY → TOTP devuelve false (el usuario puede usar
 *    SMS/recovery si están habilitados).
 *  - Sin credenciales Twilio → sendLoginSmsCode devuelve error claro.
 *  - Cualquier fallo de DB → false/error, nunca excepción al caller.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { MfaMethod } from './challenge';
import {
  decryptSecret,
  generateSmsCode,
  hashMfaCode,
  isMfaEncryptionConfigured,
  verifyTotpCode,
} from './crypto';

export interface MfaStatus {
  totpEnabled: boolean;
  smsEnabled: boolean;
  smsPhone?: string;
}

/** Factores habilitados del usuario (misma semántica que getMFAStatus Express). */
export async function getMfaStatus(admin: SupabaseClient, userId: string): Promise<MfaStatus> {
  try {
    const { data, error } = await admin
      .from('mfa_settings')
      .select('totp_enabled, sms_enabled, sms_phone')
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      return { totpEnabled: false, smsEnabled: false };
    }

    // totp_enabled/sms_enabled son boolean tras type_alignment, pero la
    // migración batch2 los creó text — aceptar ambos por las dudas.
    const truthy = (v: unknown) => v === true || v === 'true';
    return {
      totpEnabled: truthy(data.totp_enabled),
      smsEnabled: truthy(data.sms_enabled),
      smsPhone: data.sms_phone || undefined,
    };
  } catch (error) {
    console.error('[MFA Next] getMfaStatus error:', error);
    return { totpEnabled: false, smsEnabled: false };
  }
}

/** Métodos ofrecidos en el challenge — mismo criterio que auth.ts Express. */
export function methodsForStatus(status: MfaStatus): MfaMethod[] {
  const methods: MfaMethod[] = [];
  if (status.totpEnabled) methods.push('totp', 'recovery');
  if (status.smsEnabled) methods.push('sms');
  return methods;
}

/** Verifica TOTP contra el secreto cifrado en mfa_settings. */
export async function verifyTotp(
  admin: SupabaseClient,
  userId: string,
  code: string
): Promise<boolean> {
  try {
    if (!isMfaEncryptionConfigured()) {
      console.warn('[MFA Next] ENCRYPTION_KEY ausente — TOTP no verificable');
      return false;
    }

    const { data, error } = await admin
      .from('mfa_settings')
      .select('totp_secret, totp_enabled')
      .eq('user_id', userId)
      .single();

    if (error || !data || !data.totp_secret) {
      return false;
    }
    if (data.totp_enabled !== true && data.totp_enabled !== 'true') {
      return false;
    }

    const secret = decryptSecret(data.totp_secret);
    return verifyTotpCode(code, secret);
  } catch (error) {
    console.error('[MFA Next] TOTP verification error:', error);
    return false;
  }
}

/** Verifica código SMS: hash sha256 + expiración 5min + un solo uso. */
export async function verifySmsCode(
  admin: SupabaseClient,
  userId: string,
  code: string
): Promise<boolean> {
  try {
    const { data, error } = await admin
      .from('mfa_settings')
      .select('sms_code, sms_code_expires_at')
      .eq('user_id', userId)
      .single();

    if (error || !data) return false;

    if (!data.sms_code_expires_at || new Date() > new Date(data.sms_code_expires_at)) {
      return false;
    }

    const isValid = hashMfaCode(code) === data.sms_code;
    if (isValid) {
      // Un solo uso: limpiar el código consumido.
      await admin
        .from('mfa_settings')
        .update({ sms_code: null, sms_code_expires_at: null })
        .eq('user_id', userId);
    }
    return isValid;
  } catch (error) {
    console.error('[MFA Next] SMS verification error:', error);
    return false;
  }
}

/** Verifica y consume un backup/recovery code (sha256, un solo uso). */
export async function verifyRecoveryCode(
  admin: SupabaseClient,
  userId: string,
  code: string
): Promise<boolean> {
  try {
    const { data, error } = await admin
      .from('mfa_settings')
      .select('backup_codes')
      .eq('user_id', userId)
      .single();

    if (error || !data) return false;

    // backup_codes es jsonb tras type_alignment; si la migración aún no
    // corrió puede venir como string JSON — parsear en ese caso.
    let codes: unknown = data.backup_codes;
    if (typeof codes === 'string') {
      try {
        codes = JSON.parse(codes);
      } catch {
        return false;
      }
    }
    if (!Array.isArray(codes)) return false;

    const hashedInput = hashMfaCode(code);
    const codeList = codes as string[];
    const idx = codeList.indexOf(hashedInput);
    if (idx === -1) return false;

    const updated = [...codeList];
    updated.splice(idx, 1);
    await admin.from('mfa_settings').update({ backup_codes: updated }).eq('user_id', userId);
    return true;
  } catch (error) {
    console.error('[MFA Next] Recovery code verification error:', error);
    return false;
  }
}

/** Dispatch por método — mismas reglas de formato que routes/mfa.ts Express. */
export async function verifyMfaCode(
  admin: SupabaseClient,
  userId: string,
  method: MfaMethod,
  code: string
): Promise<boolean> {
  if (method === 'totp') {
    return /^\d{6}$/.test(code) && (await verifyTotp(admin, userId, code));
  }
  if (method === 'sms') {
    return /^\d{6}$/.test(code) && (await verifySmsCode(admin, userId, code));
  }
  if (method === 'recovery') {
    return code.length > 0 && (await verifyRecoveryCode(admin, userId, code));
  }
  return false;
}

// ─── SMS send (Twilio REST — sin dependencia del SDK) ───────────────────────

export interface SmsSendResult {
  success: boolean;
  error?: string;
}

/**
 * Envía el código SMS del challenge de login al teléfono ya registrado
 * (sms_phone de mfa_settings — el usuario NO puede cambiarlo acá, igual
 * que /challenge/sms/send de Express).
 */
export async function sendLoginSmsCode(
  admin: SupabaseClient,
  userId: string
): Promise<SmsSendResult> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    return { success: false, error: 'SMS service not configured' };
  }

  try {
    const status = await getMfaStatus(admin, userId);
    if (!status.smsEnabled || !status.smsPhone) {
      return { success: false, error: 'SMS 2FA is not enabled for this account' };
    }

    const code = generateSmsCode();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    // OJO: no tocar sms_enabled — el usuario ya lo tiene habilitado.
    const { error: upsertError } = await admin.from('mfa_settings').upsert({
      user_id: userId,
      sms_phone: status.smsPhone,
      sms_code: hashMfaCode(code),
      sms_code_expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    });
    if (upsertError) {
      return { success: false, error: upsertError.message };
    }

    const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
    const body = new URLSearchParams({
      To: status.smsPhone,
      From: fromNumber,
      Body: `Your ByeBut verification code is: ${code}. Valid for 5 minutes.`,
    });

    const res = await fetch(twilioUrl, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error('[MFA Next] Twilio send failed:', res.status, detail.slice(0, 300));
      return { success: false, error: `SMS provider error (${res.status})` };
    }

    return { success: true };
  } catch (error) {
    console.error('[MFA Next] SMS send error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'SMS send failed' };
  }
}

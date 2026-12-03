/**
 * POST /api/auth/mfa/challenge/sms
 *
 * Reenvía el código SMS del challenge de login activo.
 * Espejo del endpoint Express POST /api/v1/auth/mfa/challenge/sms/send.
 *
 * Body: { mfa_token: string }
 * El teléfono destino es el sms_phone ya registrado en mfa_settings —
 * el usuario no puede redirigir el código a otro número desde acá.
 */

import { NextResponse } from 'next/server';
import { getMfaAdminClient } from '@/lib/mfa/admin';
import { verifyMfaChallengeToken } from '@/lib/mfa/challenge';
import { sendLoginSmsCode } from '@/lib/mfa/service';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const mfaToken = typeof body?.mfa_token === 'string' ? body.mfa_token : '';

    const challenge = mfaToken ? verifyMfaChallengeToken(mfaToken) : null;
    if (!challenge) {
      return NextResponse.json(
        {
          success: false,
          error: 'INVALID_MFA_TOKEN',
          message: 'Login challenge expired — sign in again',
        },
        { status: 401 }
      );
    }

    const admin = getMfaAdminClient();
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'MFA_UNAVAILABLE', message: 'MFA service not configured' },
        { status: 503 }
      );
    }

    const result = await sendLoginSmsCode(admin, challenge.userId);
    if (!result.success) {
      const isConfig = result.error === 'SMS service not configured';
      return NextResponse.json(
        {
          success: false,
          error: isConfig ? 'SMS_NOT_CONFIGURED' : 'SMS_SEND_FAILED',
          message: result.error,
        },
        { status: isConfig ? 503 : 502 }
      );
    }

    return NextResponse.json({ success: true, smsCodeSent: true });
  } catch (err) {
    console.error('[MFA Challenge SMS] Error:', err);
    return NextResponse.json(
      { success: false, error: 'INTERNAL_ERROR', message: 'Error sending SMS code' },
      { status: 500 }
    );
  }
}

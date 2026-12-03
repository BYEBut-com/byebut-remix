/**
 * POST /api/auth/mfa/challenge
 *
 * Canjea un `mfa_token` (emitido por /api/auth/login cuando el usuario
 * tiene MFA habilitado) + código del segundo factor por la sesión real.
 *
 * Body: { mfa_token: string, method: 'totp' | 'sms' | 'recovery', code: string }
 *
 * Espejo del endpoint Express POST /api/v1/auth/mfa/challenge/verify —
 * mismo mfa_settings, mismos secretos TOTP, mismos hashes de códigos.
 * La sesión Supabase retenida en memoria se consume una sola vez y se
 * emite con la MISMA cookie byebut_session que el login normal.
 *
 * Seguridad: código inválido NO quema el challenge (peek, no consume) —
 * el usuario puede reintentar dentro de los 5 minutos.
 */

import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { getMfaAdminClient } from '@/lib/mfa/admin';
import {
  consumePendingSession,
  peekPendingSession,
  verifyMfaChallengeToken,
  type MfaMethod,
} from '@/lib/mfa/challenge';
import { verifyMfaCode } from '@/lib/mfa/service';
import { buildLoginSuccessResponse } from '@/lib/mfa/loginResponse';

export const runtime = 'nodejs';

function challengeError(status: number, code: string, message: string) {
  return NextResponse.json({ success: false, error: code, message }, { status });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const mfaToken = typeof body?.mfa_token === 'string' ? body.mfa_token : '';
    const method = body?.method as MfaMethod | undefined;
    const code = typeof body?.code === 'string' ? body.code.trim() : '';

    const challenge = mfaToken ? verifyMfaChallengeToken(mfaToken) : null;
    if (!challenge) {
      return challengeError(401, 'INVALID_MFA_TOKEN', 'Login challenge expired — sign in again');
    }

    // Peek (no consume): un código inválido no quema el challenge.
    const pending = peekPendingSession(challenge.jti);
    if (!pending) {
      return challengeError(401, 'CHALLENGE_EXPIRED', 'Login challenge expired — sign in again');
    }

    const admin = getMfaAdminClient();
    if (!admin) {
      console.error('[MFA Challenge] admin client no configurado');
      return challengeError(503, 'MFA_UNAVAILABLE', 'MFA service not configured');
    }

    const validMethod =
      method === 'totp' || method === 'sms' || method === 'recovery' ? method : null;
    if (!validMethod || !code) {
      return challengeError(
        400,
        'VALIDATION_ERROR',
        "method must be 'totp' | 'sms' | 'recovery' and code is required"
      );
    }

    const ok = await verifyMfaCode(admin, challenge.userId, validMethod, code);
    if (!ok) {
      console.warn(`[MFA Challenge] Invalid ${validMethod} code for user ${challenge.userId}`);
      return challengeError(401, 'INVALID_CODE', 'Invalid or expired verification code');
    }

    // Éxito: consumir el pending (una sola vez) y emitir la sesión.
    const session = consumePendingSession(challenge.jti);
    if (!session) {
      return challengeError(401, 'CHALLENGE_EXPIRED', 'Login challenge expired — sign in again');
    }

    const meta = (session.user as { user_metadata?: Record<string, unknown> } | null)
      ?.user_metadata;
    const displayName =
      session.displayName ??
      (meta?.['displayName'] as string | undefined) ??
      (meta?.['full_name'] as string | undefined) ??
      (session.email ? session.email.split('@')[0] : 'Usuario');

    return buildLoginSuccessResponse({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      expiresAt: session.expiresAt ?? Math.floor(Date.now() / 1000) + 3600,
      user: session.user as User,
      userId: session.userId,
      email: session.email,
      displayName,
      userType: (meta?.['user_type'] as string | undefined) || 'family',
    });
  } catch (err) {
    console.error('[MFA Challenge] Error:', err);
    return challengeError(500, 'INTERNAL_ERROR', 'Error verifying second factor');
  }
}

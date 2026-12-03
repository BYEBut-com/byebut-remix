/**
 * POST /api/auth/oauth/complete
 *
 * Gate MFA para OAuth (Google/Facebook). El code exchange PKCE de
 * Supabase ocurre client-side (el code_verifier vive en el browser),
 * así que /auth/callback recibe una sesión ya creada y la envía acá
 * antes de considerar el login completo.
 *
 * Body: { accessToken, refreshToken, expiresAt? }
 *
 * - Valida el access_token server-side (auth.getUser) — el user id
 *   NUNCA se confía del body.
 * - Si el usuario tiene TOTP/SMS habilitado en mfa_settings → NO se
 *   emite sesión: se retiene en el mismo challenge store que usa
 *   /api/auth/login y se devuelve mfa_required + mfa_token (el
 *   client debe descartar su sesión local y mostrar MfaChallengeStep).
 * - Si no tiene MFA → buildLoginSuccessResponse (misma cookie
 *   byebut_session que el login por password).
 *
 * Degradación idéntica a /api/auth/login: sin service-role key, sin
 * secreto de challenge o error de DB → login normal con warn.
 */

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getMfaAdminClient } from '@/lib/mfa/admin';
import { createMfaChallenge, isMfaChallengeConfigured } from '@/lib/mfa/challenge';
import { getMfaStatus, methodsForStatus } from '@/lib/mfa/service';
import { buildLoginSuccessResponse } from '@/lib/mfa/loginResponse';

export const runtime = 'nodejs';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function oauthError(status: number, message: string) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const accessToken = typeof body?.accessToken === 'string' ? body.accessToken : '';
    const refreshToken = typeof body?.refreshToken === 'string' ? body.refreshToken : '';
    const expiresAtBody =
      typeof body?.expiresAt === 'number' && Number.isFinite(body.expiresAt)
        ? body.expiresAt
        : null;

    if (!accessToken || !refreshToken) {
      return oauthError(400, 'Se requiere una sesión OAuth válida para completar el login');
    }

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error('[OAuth Complete] Supabase configuration is missing');
      return oauthError(503, 'El servicio de autenticación no está configurado');
    }

    // Usuario autoritativo: validar el access_token contra Supabase Auth.
    // Nunca confiar en un user/id enviado por el cliente.
    const client = createClient(supabaseUrl, supabaseAnonKey);
    const { data: userData, error: userError } = await client.auth.getUser(accessToken);
    if (userError || !userData.user) {
      return oauthError(401, 'La sesión OAuth no pudo verificarse');
    }
    const user = userData.user;

    const expiresAt = expiresAtBody ?? Math.floor(Date.now() / 1000) + 3600;

    // ─── MFA challenge (idéntico a /api/auth/login) ────────────────────────
    // La sesión OAuth queda retenida en memoria (misma PendingAuthSession
    // del flow password) hasta que POST /api/auth/mfa/challenge verifique
    // el segundo factor y la consuma una sola vez.
    // Fail-closed (paridad con /api/auth/login): si CONFIRMAMOS que el
    // usuario tiene MFA pero el challenge no puede emitirse, se rechaza —
    // nunca se emite sesión sin segundo factor a quien lo tiene habilitado.
    // Solo degrada con warn cuando NO podemos saber (sin admin client o
    // error transitorio consultando mfa_settings).
    try {
      const admin = getMfaAdminClient();
      if (!admin) {
        console.warn(
          '[OAuth Complete] MFA admin client no configurado (SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SECRET_KEY) — no se puede determinar MFA; login OAuth sin challenge (degradado)'
        );
      } else {
        const mfaStatus = await getMfaStatus(admin, user.id);
        const methods = methodsForStatus(mfaStatus);
        if (methods.length > 0) {
          if (!isMfaChallengeConfigured()) {
            console.error(
              '[OAuth Complete] Usuario con MFA habilitado pero MFA_CHALLENGE_SECRET/DEVICE_JWT_SECRET ausente — login rechazado (fail-closed)'
            );
            return oauthError(
              503,
              'El inicio de sesión con segundo factor no está disponible. Intentá más tarde o contactá soporte.'
            );
          }
          let challenge: ReturnType<typeof createMfaChallenge>;
          try {
            challenge = createMfaChallenge({
              session: {
                access_token: accessToken,
                refresh_token: refreshToken,
                expires_at: expiresAt,
              },
              user,
              methods,
            });
          } catch (challengeErr) {
            console.error(
              '[OAuth Complete] No se pudo crear el challenge MFA para usuario con MFA habilitado — login rechazado (fail-closed):',
              challengeErr
            );
            return oauthError(
              503,
              'El inicio de sesión con segundo factor no está disponible. Intentá más tarde o contactá soporte.'
            );
          }
          // La respuesta NO setea byebut_session: la sesión Supabase ya
          // existía client-side (el exchange PKCE es client-side). Peor
          // aún, onAuthStateChange pudo haber disparado syncSessionCookie
          // y seteado la cookie con el access token — se limpia acá para
          // que el gate MFA no quede bypasseado por la cookie.
          const mfaResponse = NextResponse.json({
            success: true,
            mfa_required: true,
            mfa_token: challenge.mfaToken,
            methods: challenge.methods,
            message: 'Se requiere verificación de segundo factor',
          });
          mfaResponse.cookies.set('byebut_session', '', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 0,
          });
          return mfaResponse;
        }
      }
    } catch (mfaErr) {
      console.warn(
        '[OAuth Complete] MFA check falló, no se pudo determinar si el usuario tiene MFA; login continúa sin segundo factor:',
        mfaErr
      );
    }
    // ──────────────────────────────────────────────────────────────────────

    const meta = user.user_metadata ?? {};
    const displayName =
      (meta['displayName'] as string | undefined) ??
      (meta['full_name'] as string | undefined) ??
      (user.email ? user.email.split('@')[0] : 'Usuario');
    const userType = (meta['user_type'] as string | undefined) || 'family';

    return buildLoginSuccessResponse({
      accessToken,
      refreshToken,
      expiresAt,
      user,
      userId: user.id,
      email: user.email,
      displayName,
      userType,
    });
  } catch (err: any) {
    console.error('[OAuth Complete] Error:', err);
    return oauthError(500, 'Error interno del servidor al completar el inicio de sesión');
  }
}

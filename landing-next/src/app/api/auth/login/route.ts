import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getMfaAdminClient } from '@/lib/mfa/admin';
import { createMfaChallenge, isMfaChallengeConfigured } from '@/lib/mfa/challenge';
import { getMfaStatus, methodsForStatus } from '@/lib/mfa/service';
import { buildLoginSuccessResponse } from '@/lib/mfa/loginResponse';
import { verifyTurnstileToken } from '@/lib/turnstile';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * POST /api/auth/login
 * Autenticación con Supabase Auth.
 * Retorna sesión, token y metadata completa del usuario.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { success: false, message: 'Email y contraseña son requeridos' },
        { status: 400 }
      );
    }

    // Cloudflare Turnstile — anti-bots en login (obligatorio si hay secret configurado)
    const turnstile = await verifyTurnstileToken(
      body?.cfTurnstileToken,
      request.headers.get('cf-connecting-ip')
    );
    if (!turnstile.ok) {
      return NextResponse.json(
        {
          success: false,
          message:
            turnstile.reason === 'missing'
              ? 'Verificación anti-bots requerida. Recargá la página e intentá de nuevo.'
              : 'Verificación anti-bots fallida. Intentá de nuevo.',
        },
        { status: 403 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error('[Login Route] Supabase configuration is missing');
      return NextResponse.json(
        { success: false, message: 'El servicio de autenticación no está configurado' },
        { status: 503 }
      );
    }

    const client = createClient(supabaseUrl, supabaseAnonKey);
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      let userMessage = error.message;
      if (error.message.toLowerCase().includes('invalid login credentials')) {
        userMessage = 'Credenciales inválidas. Verifica tu correo y contraseña.';
      } else if (error.message.toLowerCase().includes('email not confirmed')) {
        userMessage = 'Por favor confirma tu correo electrónico antes de ingresar.';
      }

      return NextResponse.json({ success: false, message: userMessage }, { status: 401 });
    }

    const user = data.user;
    const session = data.session;
    const expiresAt = session.expires_at ?? Math.floor(Date.now() / 1000) + session.expires_in;

    // ─── MFA challenge (mismo criterio que Express /api/auth/login) ────────
    // Si el usuario tiene TOTP/SMS habilitado en mfa_settings (misma tabla
    // que usa Express), NO se emite sesión: se devuelve mfa_required +
    // mfa_token y la sesión Supabase queda retenida en memoria hasta que
    // POST /api/auth/mfa/challenge verifique el segundo factor.
    //
    // Fail-closed (paridad con Express): si CONFIRMAMOS que el usuario tiene
    // MFA pero el challenge no puede emitirse (falta MFA_CHALLENGE_SECRET /
    // DEVICE_JWT_SECRET o falla createMfaChallenge), se rechaza el login —
    // nunca se emite sesión sin segundo factor a quien lo tiene habilitado.
    //
    // Degradación documentada (solo cuando NO podemos saber): sin
    // service-role key no hay forma de consultar mfa_settings; en ese caso
    // se hace warn y login normal — bloquear a TODOS los usuarios por una
    // env var ausente sería peor. Un error transitorio de getMfaStatus
    // (DB caída) también degrada con warn, igual que Express.
    try {
      const admin = getMfaAdminClient();
      if (!admin) {
        console.warn(
          '[Login Route] MFA admin client no configurado (SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SECRET_KEY) — no se puede determinar MFA; login sin challenge (degradado)'
        );
      } else {
        const mfaStatus = await getMfaStatus(admin, user.id);
        const methods = methodsForStatus(mfaStatus);
        if (methods.length > 0) {
          if (!isMfaChallengeConfigured()) {
            console.error(
              '[Login Route] Usuario con MFA habilitado pero MFA_CHALLENGE_SECRET/DEVICE_JWT_SECRET ausente — login rechazado (fail-closed)'
            );
            return NextResponse.json(
              {
                success: false,
                message:
                  'El inicio de sesión con segundo factor no está disponible. Intentá más tarde o contactá soporte.',
              },
              { status: 503 }
            );
          }

          let challenge: ReturnType<typeof createMfaChallenge>;
          try {
            challenge = createMfaChallenge({
              session: {
                access_token: session.access_token,
                refresh_token: session.refresh_token,
                expires_at: session.expires_at ?? expiresAt,
              },
              user,
              methods,
            });
          } catch (challengeErr) {
            console.error(
              '[Login Route] No se pudo crear el challenge MFA para usuario con MFA habilitado — login rechazado (fail-closed):',
              challengeErr
            );
            return NextResponse.json(
              {
                success: false,
                message:
                  'El inicio de sesión con segundo factor no está disponible. Intentá más tarde o contactá soporte.',
              },
              { status: 503 }
            );
          }

          return NextResponse.json({
            success: true,
            mfa_required: true,
            mfa_token: challenge.mfaToken,
            methods: challenge.methods,
            message: 'Se requiere verificación de segundo factor',
          });
        }
      }
    } catch (mfaErr) {
      console.warn(
        '[Login Route] MFA check falló (no se pudo determinar si el usuario tiene MFA); login continúa sin segundo factor:',
        mfaErr
      );
    }
    // ──────────────────────────────────────────────────────────────────────

    const displayName =
      user.user_metadata?.displayName || user.user_metadata?.full_name || cleanEmail.split('@')[0];
    const userType = user.user_metadata?.user_type || 'family';

    return buildLoginSuccessResponse({
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt,
      user,
      userId: user.id,
      email: user.email,
      displayName,
      userType,
    });
  } catch (err: any) {
    console.error('[Login Route] Error:', err);
    return NextResponse.json(
      {
        success: false,
        message: err?.message || 'Error interno del servidor al procesar el inicio de sesión',
      },
      { status: 500 }
    );
  }
}

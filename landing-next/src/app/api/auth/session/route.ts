import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export async function POST(request: Request) {
  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      { success: false, message: 'El servicio de autenticación no está configurado' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: 'El cuerpo de la solicitud no es JSON válido' },
      { status: 400 }
    );
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    !('accessToken' in body) ||
    typeof body.accessToken !== 'string' ||
    body.accessToken.length === 0 ||
    !('expiresAt' in body) ||
    typeof body.expiresAt !== 'number' ||
    !Number.isFinite(body.expiresAt)
  ) {
    return NextResponse.json(
      { success: false, message: 'La sesión proporcionada no es válida' },
      { status: 400 }
    );
  }

  const maxAge = Math.floor(body.expiresAt - Date.now() / 1000);
  if (maxAge <= 0 || maxAge > 60 * 60 * 24 * 7) {
    return NextResponse.json(
      { success: false, message: 'La sesión proporcionada expiró o tiene una duración inválida' },
      { status: 400 }
    );
  }

  try {
    const client = createClient(supabaseUrl, supabaseAnonKey);
    const { data, error } = await client.auth.getUser(body.accessToken);
    if (error || !data.user) {
      return NextResponse.json(
        { success: false, message: 'La sesión proporcionada no pudo verificarse' },
        { status: 401 }
      );
    }

    const response = NextResponse.json({ success: true });
    response.cookies.set('byebut_session', body.accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge,
    });
    return response;
  } catch (error) {
    console.error('[Auth Session Route] Session synchronization failed:', error);
    return NextResponse.json(
      { success: false, message: 'No se pudo sincronizar la sesión' },
      { status: 502 }
    );
  }
}

/**
 * DELETE /api/auth/session
 * Limpia la cookie byebut_session SIN revocar tokens en Supabase.
 *
 * Uso: el callback OAuth limpia la cookie cuando el gate MFA retiene la
 * sesión (syncSessionCookie la pudo haber seteado durante el exchange
 * PKCE, antes de que /api/auth/oauth/complete respondiera
 * mfa_required). No confundir con logout: acá no se invalida nada
 * server-side — los tokens retenidos en el challenge MFA siguen vivos.
 */
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set('byebut_session', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

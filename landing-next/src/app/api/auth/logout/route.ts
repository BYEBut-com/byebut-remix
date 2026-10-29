import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

/**
 * POST /api/auth/logout
 * Cierre de sesión seguro en Supabase.
 */
export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1];
    const cookieToken = request.headers
      .get('cookie')
      ?.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith('byebut_session='))
      ?.slice('byebut_session='.length);
    const token = bearerToken || cookieToken;
    let sessionRevoked = false;

    if (token && supabaseUrl && supabaseServiceKey) {
      const client = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error } = await client.auth.admin.signOut(token);
      if (error) {
        console.error('[Logout Route] Session revocation failed:', error);
        const response = NextResponse.json(
          { success: false, sessionRevoked: false, message: 'No se pudo revocar la sesión' },
          { status: 502 }
        );
        response.cookies.set('byebut_session', '', { path: '/', maxAge: 0 });
        return response;
      }
      sessionRevoked = true;
    } else if (token && (!supabaseUrl || !supabaseServiceKey)) {
      const response = NextResponse.json(
        {
          success: false,
          sessionRevoked: false,
          message: 'La revocación del servidor no está configurada',
        },
        { status: 503 }
      );
      response.cookies.set('byebut_session', '', { path: '/', maxAge: 0 });
      return response;
    }

    const logoutResponse = NextResponse.json({
      success: true,
      message: 'Sesión cerrada correctamente',
      sessionRevoked,
    });

    // Eliminar la cookie de sesión del browser
    logoutResponse.cookies.set('byebut_session', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });

    return logoutResponse;
  } catch (err: any) {
    console.error('[Logout Route] Error:', err);
    const errResponse = NextResponse.json(
      { success: false, sessionRevoked: false, message: 'No se pudo cerrar la sesión' },
      { status: 500 }
    );
    errResponse.cookies.set('byebut_session', '', { path: '/', maxAge: 0 });
    return errResponse;
  }
}

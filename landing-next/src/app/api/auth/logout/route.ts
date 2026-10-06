import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * POST /api/auth/logout
 * Cierre de sesión seguro en Supabase.
 */
export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');

    if (token && supabaseUrl && supabaseAnonKey) {
      const client = createClient(supabaseUrl, supabaseAnonKey);
      await client.auth.signOut();
    }

    const logoutResponse = NextResponse.json({
      success: true,
      message: 'Sesión cerrada correctamente',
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
    const errResponse = NextResponse.json({
      success: true,
      message: 'Sesión finalizada localmente',
    });
    errResponse.cookies.set('byebut_session', '', { path: '/', maxAge: 0 });
    return errResponse;
  }
}

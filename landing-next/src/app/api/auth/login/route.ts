import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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
      password: password.trim(),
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
    const displayName =
      user.user_metadata?.displayName || user.user_metadata?.full_name || cleanEmail.split('@')[0];
    const userType = user.user_metadata?.user_type || 'family';

    const loginResponse = NextResponse.json({
      success: true,
      message: 'Sesión iniciada correctamente',
      userId: user.id,
      email: user.email,
      displayName,
      userType,
      token: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      user,
    });

    // Fijar cookie HTTP para que el middleware y los layouts del dashboard la lean server-side
    loginResponse.cookies.set('byebut_session', session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: Math.max(0, expiresAt - Math.floor(Date.now() / 1000)),
    });

    return loginResponse;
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

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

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

    // Autenticar con cliente Supabase
    if (supabaseUrl && supabaseAnonKey) {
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

        return NextResponse.json(
          { success: false, message: userMessage },
          { status: 401 }
        );
      }

      const user = data.user;
      const session = data.session;
      const displayName = user.user_metadata?.displayName || user.user_metadata?.full_name || cleanEmail.split('@')[0];
      const userType = user.user_metadata?.user_type || 'family';

      return NextResponse.json({
        success: true,
        message: 'Sesión iniciada correctamente',
        userId: user.id,
        email: user.email,
        displayName,
        userType,
        token: session.access_token,
        refreshToken: session.refresh_token,
        expiresAt: new Date(session.expires_at! * 1000).toISOString(),
        user,
      });
    }

    // Fallback de demostración si Supabase no está configurado
    return NextResponse.json({
      success: true,
      message: 'Inicio de sesión exitoso (Modo Demostración Local)',
      userId: 'demo-user-1',
      email: cleanEmail,
      displayName: cleanEmail.split('@')[0] || 'Usuario Demo',
      userType: 'family',
      token: `demo-jwt-token-${Date.now()}`,
      demo: true,
    });

  } catch (err: any) {
    console.error('[Login Route] Error:', err);
    return NextResponse.json(
      { success: false, message: err?.message || 'Error interno del servidor al procesar el inicio de sesión' },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * POST /api/auth/reset-password
 * Envía correo de recuperación de contraseña con enlace seguro de Supabase.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email } = body;

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { success: false, message: 'Por favor ingresa un correo electrónico válido' },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    if (supabaseUrl && supabaseAnonKey) {
      const client = createClient(supabaseUrl, supabaseAnonKey);
      const origin =
        request.headers.get('origin') ||
        process.env.NEXT_PUBLIC_SITE_URL ||
        'http://localhost:3000';

      const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${origin}/auth/callback?mode=recovery`,
      });

      if (error) {
        return NextResponse.json({ success: false, message: error.message }, { status: 400 });
      }
    }

    return NextResponse.json({
      success: true,
      message:
        'Si existe una cuenta asociada a este correo, recibirás un enlace de recuperación en los próximos minutos.',
    });
  } catch (err: any) {
    console.error('[Reset Password Route] Error:', err);
    return NextResponse.json(
      { success: false, message: 'Error al enviar correo de recuperación' },
      { status: 500 }
    );
  }
}

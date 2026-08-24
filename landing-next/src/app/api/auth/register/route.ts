import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * POST /api/auth/register (y alias /api/auth/signup)
 * Registro seguro con Supabase Auth.
 * Guarda metadata completa: displayName, user_type, plan, country, created_at.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, fullName, displayName, userType = 'family', country, plan = 'trial-30' } = body;

    const name = fullName || displayName || email?.split('@')[0] || 'Usuario';

    if (!email || !password) {
      return NextResponse.json(
        { success: false, message: 'Email y contraseña son requeridos' },
        { status: 400 }
      );
    }

    if (!email.includes('@') || !email.includes('.')) {
      return NextResponse.json(
        { success: false, message: 'Formato de email inválido' },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { success: false, message: 'La contraseña debe tener al menos 8 caracteres' },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Si tenemos Supabase con service role, creamos usuario con confirmación automática
    if (supabaseUrl && supabaseServiceKey) {
      const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false }
      });

      const { data: adminData, error: adminError } = await supabaseAdmin.auth.admin.createUser({
        email: cleanEmail,
        password: password.trim(),
        email_confirm: true,
        user_metadata: {
          displayName: name,
          full_name: name,
          user_type: userType,
          plan,
          country: country || 'AR',
          onboarding_completed: false,
        },
      });

      if (adminError) {
        if (adminError.message?.toLowerCase().includes('already') || adminError.message?.toLowerCase().includes('exists')) {
          return NextResponse.json(
            { success: false, message: 'Este correo electrónico ya está registrado. Por favor inicia sesión.' },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { success: false, message: adminError.message || 'Error al crear la cuenta en Supabase' },
          { status: 400 }
        );
      }

      // Generar sesión de login inmediata
      if (supabaseAnonKey) {
        const client = createClient(supabaseUrl, supabaseAnonKey);
        const { data: sessionData } = await client.auth.signInWithPassword({
          email: cleanEmail,
          password: password.trim(),
        });

        return NextResponse.json({
          success: true,
          message: 'Cuenta creada exitosamente',
          userId: adminData.user.id,
          email: cleanEmail,
          displayName: name,
          userType,
          token: sessionData?.session?.access_token || null,
          refreshToken: sessionData?.session?.refresh_token || null,
          expiresAt: sessionData?.session?.expires_at ? new Date(sessionData.session.expires_at * 1000).toISOString() : null,
          user: adminData.user,
        }, { status: 201 });
      }

      return NextResponse.json({
        success: true,
        message: 'Cuenta creada exitosamente',
        userId: adminData.user.id,
        email: cleanEmail,
        displayName: name,
        userType,
        user: adminData.user,
      }, { status: 201 });
    }

    // 2. Si solo tenemos client anon key
    if (supabaseUrl && supabaseAnonKey) {
      const client = createClient(supabaseUrl, supabaseAnonKey);
      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password: password.trim(),
        options: {
          data: {
            displayName: name,
            full_name: name,
            user_type: userType,
            plan,
            country: country || 'AR',
          },
        },
      });

      if (error) {
        return NextResponse.json(
          { success: false, message: error.message },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Cuenta creada exitosamente',
        userId: data.user?.id,
        email: cleanEmail,
        displayName: name,
        userType,
        token: data.session?.access_token || null,
        refreshToken: data.session?.refresh_token || null,
        user: data.user,
      }, { status: 201 });
    }

    // 3. Fallback demo local si Supabase no está configurado
    return NextResponse.json({
      success: true,
      message: 'Cuenta creada (Modo Demostración Local)',
      userId: `demo-user-${Date.now()}`,
      email: cleanEmail,
      displayName: name,
      userType,
      token: `demo-jwt-token-${Date.now()}`,
      demo: true,
    }, { status: 201 });

  } catch (err: any) {
    console.error('[Register Route] Error:', err);
    return NextResponse.json(
      { success: false, message: err?.message || 'Error interno del servidor al procesar el registro' },
      { status: 500 }
    );
  }
}

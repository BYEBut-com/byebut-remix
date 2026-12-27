import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { verifyTurnstileToken } from '@/lib/turnstile';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * POST /api/auth/register (y alias /api/auth/signup)
 * Registro seguro con Supabase Auth.
 * Guarda metadata descriptiva; los planes y permisos requieren datos verificados de billing.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      email,
      password,
      fullName,
      displayName,
      userType = 'family',
      country,
      referralCode,
    } = body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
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

    // Cloudflare Turnstile — anti-bots en registro (obligatorio si hay secret configurado)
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

    if (typeof userType !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/i.test(userType)) {
      return NextResponse.json(
        { success: false, message: 'El tipo de usuario no es válido' },
        { status: 400 }
      );
    }

    if (
      (country !== undefined && typeof country !== 'string') ||
      (typeof country === 'string' && !/^[a-z]{2}$/i.test(country.trim()))
    ) {
      return NextResponse.json(
        { success: false, message: 'El país debe ser un código ISO de dos letras' },
        { status: 400 }
      );
    }

    if (typeof referralCode === 'string' && referralCode.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: 'REFERRAL_REGISTRATION_UNAVAILABLE',
          message:
            'El registro con referidos está deshabilitado hasta que su almacenamiento esté disponible.',
        },
        { status: 503 }
      );
    }

    if (referralCode !== undefined && typeof referralCode !== 'string') {
      return NextResponse.json(
        { success: false, message: 'El código de referido no es válido' },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const normalizedCountry = typeof country === 'string' ? country.trim().toUpperCase() : 'UY';
    const suppliedName =
      typeof fullName === 'string' && fullName.trim()
        ? fullName.trim()
        : typeof displayName === 'string' && displayName.trim()
          ? displayName.trim()
          : cleanEmail.split('@')[0];
    const name = suppliedName.slice(0, 100);

    // 1. Si tenemos Supabase con service role, creamos usuario con confirmación automática
    if (supabaseUrl && supabaseServiceKey) {
      const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const { data: adminData, error: adminError } = await supabaseAdmin.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: {
          displayName: name,
          full_name: name,
          user_type: userType,
          // Alias legacy: lectores viejos consultaban account_type y nunca se
          // escribía — se mantiene espejado hasta migrar todos los lectores.
          account_type: userType,
          country: normalizedCountry,
          onboarding_completed: false,
        },
      });

      if (adminError) {
        if (
          adminError.message?.toLowerCase().includes('already') ||
          adminError.message?.toLowerCase().includes('exists')
        ) {
          return NextResponse.json(
            {
              success: false,
              message: 'Este correo electrónico ya está registrado. Por favor inicia sesión.',
            },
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
          password,
        });

        const registerResponse = NextResponse.json(
          {
            success: true,
            message: 'Cuenta creada exitosamente',
            userId: adminData.user.id,
            email: cleanEmail,
            displayName: name,
            userType,
            token: sessionData?.session?.access_token || null,
            refreshToken: sessionData?.session?.refresh_token || null,
            expiresAt: sessionData?.session?.expires_at
              ? new Date(sessionData.session.expires_at * 1000).toISOString()
              : null,
            user: adminData.user,
          },
          { status: 201 }
        );

        // Fijar cookie HTTP para acceso inmediato al dashboard post-registro
        if (sessionData?.session?.access_token) {
          const expiresAt =
            sessionData.session.expires_at ??
            Math.floor(Date.now() / 1000) + sessionData.session.expires_in;
          registerResponse.cookies.set('byebut_session', sessionData.session.access_token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: Math.max(0, expiresAt - Math.floor(Date.now() / 1000)),
          });
        }

        return registerResponse;
      }

      return NextResponse.json(
        {
          success: true,
          message: 'Cuenta creada exitosamente',
          userId: adminData.user.id,
          email: cleanEmail,
          displayName: name,
          userType,
          user: adminData.user,
        },
        { status: 201 }
      );
    }

    // 2. Si solo tenemos client anon key
    if (supabaseUrl && supabaseAnonKey) {
      const client = createClient(supabaseUrl, supabaseAnonKey);
      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            displayName: name,
            full_name: name,
            user_type: userType,
            account_type: userType,
            country: normalizedCountry,
            onboarding_completed: false,
          },
        },
      });

      if (error) {
        return NextResponse.json({ success: false, message: error.message }, { status: 400 });
      }

      const anonRegisterResponse = NextResponse.json(
        {
          success: true,
          message: 'Cuenta creada exitosamente',
          userId: data.user?.id,
          email: cleanEmail,
          displayName: name,
          userType,
          token: data.session?.access_token || null,
          refreshToken: data.session?.refresh_token || null,
          user: data.user,
        },
        { status: 201 }
      );

      if (data.session?.access_token) {
        const expiresAt =
          data.session.expires_at ?? Math.floor(Date.now() / 1000) + data.session.expires_in;
        anonRegisterResponse.cookies.set('byebut_session', data.session.access_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/',
          maxAge: Math.max(0, expiresAt - Math.floor(Date.now() / 1000)),
        });
      }

      return anonRegisterResponse;
    }

    return NextResponse.json(
      { success: false, message: 'El servicio de autenticación no está configurado' },
      { status: 503 }
    );
  } catch (err: any) {
    console.error('[Register Route] Error:', err);
    return NextResponse.json(
      {
        success: false,
        message: err?.message || 'Error interno del servidor al procesar el registro',
      },
      { status: 500 }
    );
  }
}

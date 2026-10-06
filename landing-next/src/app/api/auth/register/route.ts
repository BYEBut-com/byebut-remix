import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * POST /api/auth/register (y alias /api/auth/signup)
 * Registro seguro con Supabase Auth.
 * Guarda metadata completa: displayName, user_type, plan, country, created_at.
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
      plan = 'trial-7',
      referralCode,
    } = body;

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
    const cleanRefCode = referralCode ? String(referralCode).trim().toLowerCase() : null;

    // 1. Si tenemos Supabase con service role, creamos usuario con confirmación automática
    if (supabaseUrl && supabaseServiceKey) {
      const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      // Resolver referente si se proporcionó código
      let referrerUser: any = null;
      let effectivePlan = plan;
      let bonusDays = 7;

      if (cleanRefCode) {
        try {
          const { data: usersData } = await supabaseAdmin.auth.admin.listUsers({
            page: 1,
            perPage: 1000,
          });
          referrerUser = usersData?.users?.find(
            (u) =>
              u.id.toLowerCase().startsWith(cleanRefCode) ||
              u.id.replace(/-/g, '').toLowerCase().startsWith(cleanRefCode) ||
              (u.user_metadata?.referral_code &&
                u.user_metadata.referral_code.toLowerCase() === cleanRefCode)
          );

          if (referrerUser) {
            effectivePlan = 'trial-30';
            bonusDays = 30;
          }
        } catch (refSearchErr) {
          console.warn('[Register] Referral lookup note:', refSearchErr);
        }
      }

      const { data: adminData, error: adminError } = await supabaseAdmin.auth.admin.createUser({
        email: cleanEmail,
        password: password.trim(),
        email_confirm: true,
        user_metadata: {
          displayName: name,
          full_name: name,
          user_type: userType,
          plan: effectivePlan,
          country: country || 'AR',
          onboarding_completed: false,
          referred_by: referrerUser?.id || null,
          referral_code_used: cleanRefCode || null,
          trial_days: bonusDays,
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

      const newUserId = adminData.user.id;

      // Aplicar recompensas Ganar-Ganar bilaterales
      if (referrerUser && referrerUser.id !== newUserId) {
        try {
          // 1. Guardar en user_referrals
          await supabaseAdmin.from('user_referrals').insert({
            referrer_user_id: referrerUser.id,
            referred_user_id: newUserId,
            referral_code: cleanRefCode,
            status: 'active',
            referrer_tokens_awarded: 100,
            referred_tokens_awarded: 50,
            referrer_bonus_days: 30,
            referred_bonus_days: 30,
            eco_sprouts_awarded: 25,
          });

          // 2. Acreditar 50 $BYE al nuevo usuario invitado
          await supabaseAdmin.from('bye_token_transactions').insert({
            user_id: newUserId,
            amount_bye: 50,
            reason: 'referral',
            reference_id: `welcome_${cleanRefCode}`,
          });

          // 3. Acreditar 100 $BYE al usuario que invitó
          await supabaseAdmin.from('bye_token_transactions').insert({
            user_id: referrerUser.id,
            amount_bye: 100,
            reason: 'referral',
            reference_id: `reward_${newUserId}`,
          });

          // 4. Extender período de prueba o suscripción del invitador en +30 días
          const { data: refSub } = await supabaseAdmin
            .from('subscriptions')
            .select('id, trial_end_date')
            .eq('user_id', referrerUser.id)
            .maybeSingle();

          if (refSub?.trial_end_date) {
            const extendedDate = new Date(
              new Date(refSub.trial_end_date).getTime() + 30 * 24 * 60 * 60 * 1000
            ).toISOString();
            await supabaseAdmin
              .from('subscriptions')
              .update({ trial_end_date: extendedDate })
              .eq('id', refSub.id);
          }
        } catch (rewardErr) {
          console.error('[Register] Error awarding win-win referral rewards:', rewardErr);
        }
      }

      // Crear registro en tabla subscriptions para el nuevo usuario
      try {
        const now = new Date();
        const trialEndDate = new Date(
          now.getTime() + bonusDays * 24 * 60 * 60 * 1000
        ).toISOString();
        await supabaseAdmin.from('subscriptions').insert({
          user_id: newUserId,
          plan_type: effectivePlan,
          status: 'trial',
          trial_start_date: now.toISOString(),
          trial_end_date: trialEndDate,
          device_count: 2,
          country: country || 'AR',
        });
      } catch (subErr) {
        console.warn('[Register] Subscription record creation note:', subErr);
      }

      // Generar sesión de login inmediata
      if (supabaseAnonKey) {
        const client = createClient(supabaseUrl, supabaseAnonKey);
        const { data: sessionData } = await client.auth.signInWithPassword({
          email: cleanEmail,
          password: password.trim(),
        });

        const registerResponse = NextResponse.json(
          {
            success: true,
            message: 'Cuenta creada exitosamente',
            userId: adminData.user.id,
            email: cleanEmail,
            displayName: name,
            userType,
            plan: effectivePlan,
            bonusDays,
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
          registerResponse.cookies.set('byebut_session', sessionData.session.access_token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60 * 24 * 7,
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
          plan: effectivePlan,
          bonusDays,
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

      // Fijar cookie HTTP para acceso inmediato al dashboard post-registro
      if (data.session?.access_token) {
        anonRegisterResponse.cookies.set('byebut_session', data.session.access_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 24 * 7,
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

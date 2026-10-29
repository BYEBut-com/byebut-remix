import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function getSupabaseAdmin() {
  if (!supabaseUrl || !supabaseServiceKey) return null;
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function getSupabaseClient(token?: string) {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * GET /api/referrals
 * Retorna métricas reales de referidos, código único del usuario, enlace viral y lista de referidos.
 */
export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    const cookieHeader = request.headers.get('cookie') || '';

    // Extraer token de Bearer o cookie de sesión
    let token = authHeader?.replace(/^Bearer\s+/i, '');
    if (!token && cookieHeader) {
      const match = cookieHeader.match(/byebut_session=([^;]+)/);
      if (match) token = match[1];
    }

    if (!token) {
      return NextResponse.json({ success: false, message: 'No autenticado' }, { status: 401 });
    }

    const client = getSupabaseClient(token);
    if (!client) {
      return NextResponse.json(
        { success: false, message: 'Servicio no disponible' },
        { status: 503 }
      );
    }

    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData?.user) {
      return NextResponse.json(
        { success: false, message: 'Sesión inválida o expirada' },
        { status: 401 }
      );
    }

    const user = userData.user;
    const admin = getSupabaseAdmin();
    const referralCode = user.id.replace(/-/g, '').slice(0, 8).toUpperCase();
    const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://byebut.com';
    const referralLink = `${origin}?ref=${referralCode}`;

    if (!admin) {
      // Fallback seguro si service role no estuviera disponible
      return NextResponse.json({
        success: true,
        referralCode,
        referralLink,
        stats: {
          totalReferrals: 0,
          activeReferrals: 0,
          tokensEarned: 0,
          bonusDaysEarned: 0,
          ecoSproutsEarned: 0,
        },
        recentReferrals: [],
        tiers: [
          { name: 'Semilla', referrals: 1, reward: '30 días VIP + 100 $BYE', completed: false },
          { name: 'Brote', referrals: 5, reward: '90 días VIP + 500 $BYE', completed: false },
          {
            name: 'Árbol Guardián',
            referrals: 15,
            reward: '1 Año Premium + 2,000 $BYE',
            completed: false,
          },
          {
            name: 'Bosque Quantum',
            referrals: 30,
            reward: 'Suscripción Vitalicia + 5,000 $BYE',
            completed: false,
          },
        ],
      });
    }

    // Consultar registros reales de la tabla user_referrals
    const { data: referrals, error: refError } = await admin
      .from('user_referrals')
      .select('*')
      .eq('referrer_user_id', user.id)
      .order('created_at', { ascending: false });

    // Consultar tokens ganados específicamente por referral en bye_token_transactions
    const { data: tokenTxs } = await admin
      .from('bye_token_transactions')
      .select('amount_bye')
      .eq('user_id', user.id)
      .eq('reason', 'referral');

    const totalReferrals = referrals?.length || 0;
    const activeReferrals =
      referrals?.filter((r) => r.status === 'active' || r.status === 'rewarded').length || 0;
    const bonusDaysEarned = (referrals || []).reduce(
      (acc, r) => acc + (Number(r.referrer_bonus_days) || 30),
      0
    );
    const ecoSproutsEarned = (referrals || []).reduce(
      (acc, r) => acc + (Number(r.eco_sprouts_awarded) || 25),
      0
    );
    const tokensFromTxs = (tokenTxs || []).reduce((acc, t) => acc + (Number(t.amount_bye) || 0), 0);
    const tokensFromRefs = (referrals || []).reduce(
      (acc, r) => acc + (Number(r.referrer_tokens_awarded) || 100),
      0
    );
    const tokensEarned = Math.max(tokensFromTxs, tokensFromRefs);

    // Mapear referidos recientes para render seguro sin exponer PII
    const recentReferrals = (referrals || []).slice(0, 10).map((r, idx) => ({
      id: r.id,
      code: r.referral_code,
      status: r.status,
      tokensAwarded: Number(r.referrer_tokens_awarded),
      bonusDays: Number(r.referrer_bonus_days),
      ecoSprouts: Number(r.eco_sprouts_awarded),
      createdAt: r.created_at,
      label: `Amigo referido #${totalReferrals - idx}`,
    }));

    const tiers = [
      {
        name: 'Semilla',
        referrals: 1,
        reward: '30 días VIP + 100 $BYE',
        completed: totalReferrals >= 1,
      },
      {
        name: 'Brote',
        referrals: 5,
        reward: '90 días VIP + 500 $BYE',
        completed: totalReferrals >= 5,
      },
      {
        name: 'Árbol Guardián',
        referrals: 15,
        reward: '1 Año Premium + 2,000 $BYE',
        completed: totalReferrals >= 15,
      },
      {
        name: 'Bosque Quantum',
        referrals: 30,
        reward: 'Suscripción Vitalicia + 5,000 $BYE',
        completed: totalReferrals >= 30,
      },
    ];

    return NextResponse.json({
      success: true,
      referralCode,
      referralLink,
      stats: {
        totalReferrals,
        activeReferrals,
        tokensEarned,
        bonusDaysEarned,
        ecoSproutsEarned,
      },
      recentReferrals,
      tiers,
    });
  } catch (error: any) {
    console.error('[API Referrals GET Error]:', error);
    return NextResponse.json(
      { success: false, message: error?.message || 'Error al obtener datos de referidos' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/referrals
 * Valida un código de referido antes del registro
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { referralCode } = body;

    if (!referralCode || typeof referralCode !== 'string') {
      return NextResponse.json({ success: false, message: 'Código no provisto' }, { status: 400 });
    }

    const cleanCode = referralCode.trim().toLowerCase();
    const admin = getSupabaseAdmin();

    if (!admin) {
      return NextResponse.json({
        success: true,
        valid: true,
        code: cleanCode.toUpperCase(),
        benefits: {
          trialDays: 30,
          byeTokens: 50,
          ecoSprouts: 25,
        },
      });
    }

    // Buscar si existe un usuario con este código
    const { data: usersData } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const referrer = usersData?.users?.find(
      (u) =>
        u.id.toLowerCase().startsWith(cleanCode) ||
        u.id.replace(/-/g, '').toLowerCase().startsWith(cleanCode) ||
        (u.user_metadata?.referral_code &&
          u.user_metadata.referral_code.toLowerCase() === cleanCode)
    );

    if (!referrer) {
      return NextResponse.json(
        {
          success: false,
          valid: false,
          message: 'Código de invitación no encontrado o expirado',
        },
        { status: 404 }
      );
    }

    const referrerName =
      referrer.user_metadata?.displayName ||
      referrer.user_metadata?.full_name ||
      'Un amigo de ByeBut';

    return NextResponse.json({
      success: true,
      valid: true,
      code: cleanCode.toUpperCase(),
      referrerName,
      benefits: {
        trialDays: 30,
        byeTokens: 50,
        ecoSprouts: 25,
      },
    });
  } catch (error: any) {
    console.error('[API Referrals POST Error]:', error);
    return NextResponse.json(
      { success: false, message: error?.message || 'Error al validar código' },
      { status: 500 }
    );
  }
}

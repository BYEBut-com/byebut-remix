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

    // ── claim: registrar la referencia post-registro ──────────────────────
    // El form de auth llama acá con { referralCode, claim: true } apenas el
    // usuario quedó autenticado. Inserta la fila en user_referrals que el
    // GET del dashboard ya sabe leer.
    if (body?.claim === true) {
      if (!admin) {
        return NextResponse.json(
          { success: false, message: 'Servicio de referidos no disponible' },
          { status: 503 }
        );
      }

      // Misma extracción de token que GET
      const authHeader = request.headers.get('authorization');
      const cookieHeader = request.headers.get('cookie') || '';
      let token = authHeader?.replace(/^Bearer\s+/i, '');
      if (!token && cookieHeader) {
        const match = cookieHeader.match(/byebut_session=([^;]+)/);
        if (match) token = match[1];
      }
      if (!token) {
        return NextResponse.json({ success: false, message: 'No autenticado' }, { status: 401 });
      }

      const claimant = getSupabaseClient(token);
      const { data: claimantData, error: claimantError } = claimant
        ? await claimant.auth.getUser()
        : { data: null, error: new Error('no client') };
      const referredUser = claimantData?.user;
      if (claimantError || !referredUser) {
        return NextResponse.json(
          { success: false, message: 'Sesión inválida o expirada' },
          { status: 401 }
        );
      }

      // Resolver referrer por código (prefijo del user id, como en validación)
      const { data: usersData } = await admin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const referrer = usersData?.users?.find(
        (u) =>
          u.id !== referredUser.id &&
          (u.id.toLowerCase().startsWith(cleanCode) ||
            u.id.replace(/-/g, '').toLowerCase().startsWith(cleanCode) ||
            (u.user_metadata?.referral_code &&
              u.user_metadata.referral_code.toLowerCase() === cleanCode))
      );

      if (!referrer) {
        return NextResponse.json(
          { success: false, valid: false, message: 'Código de invitación no encontrado' },
          { status: 404 }
        );
      }

      // Idempotente: si ya existe fila para este referred_user, no duplicar
      const { data: existing } = await admin
        .from('user_referrals')
        .select('id')
        .eq('referred_user_id', referredUser.id)
        .limit(1);
      if (existing && existing.length > 0) {
        return NextResponse.json({ success: true, claimed: false, alreadyClaimed: true });
      }

      // Rewards (fuente única: columnas de user_referrals + ledgers reales).
      // Best-effort por tramo: un fallo de un reward no revierte el claim.
      const REFERRER_TOKENS = 100;
      const REFERRED_TOKENS = 50;
      const BONUS_DAYS = 30;
      const ECO_SPROUTS = 25;

      const { data: referralRow, error: insertError } = await admin
        .from('user_referrals')
        .insert({
          referrer_user_id: referrer.id,
          referred_user_id: referredUser.id,
          referral_code: cleanCode.toUpperCase(),
          status: 'active',
        })
        .select('id')
        .single();

      if (insertError || !referralRow) {
        console.error('[API Referrals claim insert error]:', insertError);
        return NextResponse.json(
          { success: false, message: 'No se pudo registrar la referencia' },
          { status: 500 }
        );
      }

      // $BYE ledger (bye_token_transactions — el GET de /api/referrals ya lo lee)
      const byeGrants: Array<{ userId: string; amount: number; label: string }> = [
        { userId: referrer.id, amount: REFERRER_TOKENS, label: 'referrer' },
        { userId: referredUser.id, amount: REFERRED_TOKENS, label: 'referred' },
      ];
      for (const g of byeGrants) {
        const { error: txError } = await admin.from('bye_token_transactions').insert({
          user_id: g.userId,
          amount_bye: g.amount,
          reason: 'referral',
          reference_id: referralRow.id,
        });
        if (txError) {
          console.error(`[API Referrals] BYE grant failed (${g.label}):`, txError);
        }
      }

      // Bonus days: extiende trial_ends_at/trial_end_date de la suscripción.
      // Se aplica sobre el mayor entre ahora y el fin actual (no pisa periodos pagos).
      const extendTrial = async (userId: string) => {
        const { data: sub } = await admin
          .from('subscriptions')
          .select('id, trial_ends_at, trial_end_date, current_period_ends_at, status')
          .eq('user_id', userId)
          .maybeSingle();
        if (!sub) return false;
        const now = Date.now();
        const currentEnd = Math.max(
          sub.trial_ends_at ? new Date(sub.trial_ends_at).getTime() : 0,
          sub.trial_end_date ? new Date(sub.trial_end_date).getTime() : 0,
          sub.current_period_ends_at ? new Date(sub.current_period_ends_at).getTime() : 0,
          now
        );
        const newEnd = new Date(currentEnd + BONUS_DAYS * 86400000).toISOString();
        const { error: subError } = await admin
          .from('subscriptions')
          .update({ trial_ends_at: newEnd, trial_end_date: newEnd })
          .eq('id', sub.id);
        if (subError) {
          console.error('[API Referrals] trial extension failed:', subError);
          return false;
        }
        return true;
      };
      const [referrerDaysOk, referredDaysOk] = await Promise.all([
        extendTrial(referrer.id).catch(() => false),
        extendTrial(referredUser.id).catch(() => false),
      ]);

      // Eco sprouts: ledger real en eco_points_transactions si el usuario ya
      // tiene membresía de cuenta; si no, queda registrado solo en la fila.
      const grantEcoPoints = async (userId: string) => {
        const { data: member } = await admin
          .from('account_members')
          .select('id, account_id')
          .eq('user_id', userId)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle();
        if (!member) return false;
        const { data: lastTx } = await admin
          .from('eco_points_transactions')
          .select('balance_after')
          .eq('member_id', member.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const balanceAfter = (Number(lastTx?.balance_after) || 0) + ECO_SPROUTS;
        const { error: ecoError } = await admin.from('eco_points_transactions').insert({
          member_id: member.id,
          account_id: member.account_id,
          amount: ECO_SPROUTS,
          points_delta: ECO_SPROUTS,
          balance_after: balanceAfter,
          transaction_type: 'credit',
          description: 'Referral bonus',
          reference_type: 'referral',
        });
        if (ecoError) {
          console.error('[API Referrals] eco points grant failed:', ecoError);
          return false;
        }
        return true;
      };
      const [referrerEcoOk, referredEcoOk] = await Promise.all([
        grantEcoPoints(referrer.id).catch(() => false),
        grantEcoPoints(referredUser.id).catch(() => false),
      ]);

      // Persistir el resultado del otorgamiento en la fila del referral.
      await admin
        .from('user_referrals')
        .update({
          status: 'rewarded',
          rewarded_at: new Date().toISOString(),
          referrer_tokens_awarded: REFERRER_TOKENS,
          referred_tokens_awarded: REFERRED_TOKENS,
          referrer_bonus_days: referrerDaysOk ? BONUS_DAYS : 0,
          referred_bonus_days: referredDaysOk ? BONUS_DAYS : 0,
          eco_sprouts_awarded: ECO_SPROUTS,
        })
        .eq('id', referralRow.id);

      return NextResponse.json({
        success: true,
        claimed: true,
        rewards: {
          referrerTokens: REFERRER_TOKENS,
          referredTokens: REFERRED_TOKENS,
          bonusDays: BONUS_DAYS,
          bonusDaysApplied: { referrer: referrerDaysOk, referred: referredDaysOk },
          ecoSprouts: ECO_SPROUTS,
          ecoSproutsApplied: { referrer: referrerEcoOk, referred: referredEcoOk },
        },
        referrerName:
          referrer.user_metadata?.displayName ||
          referrer.user_metadata?.full_name ||
          'Un amigo de ByeBut',
      });
    }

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

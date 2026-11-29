/**
 * ByeBut Backend - Referrals Routes
 *
 * Programa de referidos self-serve:
 *  - GET  /api/v1/referrals         → stats, código, link y referidos recientes del usuario
 *  - POST /api/v1/referrals         → { referralCode } valida un código (público)
 *                                   → { referralCode, claim: true } claimea el referido
 *                                     para el usuario autenticado (idempotente)
 *
 * Mount: /api/v1/referrals y alias legacy /api/referrals (loader.ts).
 * Auth: optionalAuth en el mount — GET y claim exigen req.user; la
 * validación de código previa al registro puede ser anónima.
 *
 * Schema real (Supabase, verificado contra reports/prod-schema-2026-11-28.json):
 *  - user_referrals(referrer_user_id, referred_user_id, referral_code, status,
 *    referrer_tokens_awarded, referred_tokens_awarded, referrer_bonus_days,
 *    referred_bonus_days, eco_sprouts_awarded, segment, program_id, ...)
 *    status CHECK: pending|active|rewarded|churned; NO self-referrals.
 *  - referral_programs(segment, rule_json, active) — reglas por segmento.
 *  - bye_token_transactions(user_id, amount_bye, reason='referral', reference_id)
 *  - subscriptions(user_id, status='trial', trial_ends_at, trial_end_date)
 *
 * El código de referido de un usuario es determinístico:
 *   BYEBUT-<primeros 8 hex del uuid sin guiones>  (ej. user.id → "A1B2C3D4")
 * No hay tabla de códigos: el código se deriva del uuid, por eso la
 * resolución código→usuario requiere escanear auth.users (listUsers).
 */

import { Router, Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { referralValidationRateLimiter } from '../middleware/rateLimiter.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { recordBYETransaction } from '../services/byeTokenService.js';
import { logger } from '../services/logger.js';

const router = Router();

const REFERRER_TOKENS = 100;
const REFERRED_TOKENS = 50;
const BONUS_DAYS = 30;
const ECO_SPROUTS = 25;
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://byebut.com';

/** Código de referido determinístico derivado del uuid del usuario. */
function referralCodeForUserId(userId: string): string {
  return userId.replace(/-/g, '').slice(0, 8).toUpperCase();
}

interface AuthUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

/**
 * Resuelve un código de referido a un usuario de auth.
 * El código canónico es el derivado del uuid; también se acepta
 * user_metadata.referral_code si algún flujo lo seteó explícitamente.
 */
// Cache corto del listado de usuarios para resolución código→usuario.
// findReferrerByCode hace auth.admin.listUsers({perPage:1000}) — caro y
// el endpoint POST es anónimo/enumerable, así que sin cache cada request
// pagaría un scan completo de auth.users. TTL 60s: un usuario recién
// registrado puede tardar hasta 1min en ser resolvable por código.
const REFERRER_USERS_CACHE_TTL_MS = 60_000;
let referrerUsersCache: { users: AuthUser[]; fetchedAt: number } | null = null;

async function listAuthUsers(): Promise<AuthUser[]> {
  const now = Date.now();
  if (referrerUsersCache && now - referrerUsersCache.fetchedAt < REFERRER_USERS_CACHE_TTL_MS) {
    return referrerUsersCache.users;
  }

  const { data, error } = await supabaseAdmin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (error || !data?.users) return referrerUsersCache?.users ?? [];

  const users = data.users as AuthUser[];
  referrerUsersCache = { users, fetchedAt: now };
  return users;
}

async function findReferrerByCode(code: string): Promise<AuthUser | null> {
  const users = await listAuthUsers();
  if (users.length === 0) return null;

  const normalized = code.trim().toUpperCase();
  return (
    users.find(
      (u) =>
        referralCodeForUserId(u.id) === normalized ||
        (typeof u.user_metadata?.referral_code === 'string' &&
          String(u.user_metadata.referral_code).trim().toUpperCase() === normalized)
    ) ?? null
  );
}

/**
 * GET /api/v1/referrals
 * Shape consumido por landing-next/src/app/dashboard/referrals/page.tsx:
 * { referralCode, referralLink, stats{...}, recentReferrals[...], tiers[...] }
 */
router.get('/', async (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user;
  if (!user) {
    return res.status(401).json({ success: false, message: 'No autenticado' });
  }

  try {
    const referralCode = referralCodeForUserId(user.id);
    const referralLink = `${FRONTEND_URL}/?ref=${referralCode}`;

    const { data: referrals, error: refError } = await supabaseAdmin
      .from('user_referrals')
      .select('*')
      .eq('referrer_user_id', user.id)
      .order('created_at', { ascending: false });

    if (refError) {
      logger.error('[Referrals] GET user_referrals failed', { error: refError.message });
      return res.status(500).json({ success: false, message: 'Error al cargar referidos' });
    }

    const rows = referrals ?? [];
    const totalReferrals = rows.length;
    const activeReferrals = rows.filter(
      (r) => r.status === 'active' || r.status === 'rewarded'
    ).length;
    const bonusDaysEarned = rows.reduce(
      (acc, r) => acc + (Number(r.referrer_bonus_days) || BONUS_DAYS),
      0
    );
    const ecoSproutsEarned = rows.reduce(
      (acc, r) => acc + (Number(r.eco_sprouts_awarded) || ECO_SPROUTS),
      0
    );

    // Tokens ganados: prioriza el ledger real (bye_token_transactions) sobre
    // el monto estimado guardado en la fila de referido.
    const { data: tokenTxs } = await supabaseAdmin
      .from('bye_token_transactions')
      .select('amount_bye')
      .eq('user_id', user.id)
      .eq('reason', 'referral');

    const tokensFromTxs = (tokenTxs ?? []).reduce((acc, t) => acc + (Number(t.amount_bye) || 0), 0);
    const tokensFromRefs = rows.reduce(
      (acc, r) => acc + (Number(r.referrer_tokens_awarded) || REFERRER_TOKENS),
      0
    );
    const tokensEarned = Math.max(tokensFromTxs, tokensFromRefs);

    const recentReferrals = rows.slice(0, 10).map((r, idx) => ({
      id: r.id,
      code: r.referral_code,
      status: r.status,
      tokensAwarded: Number(r.referrer_tokens_awarded) || REFERRER_TOKENS,
      bonusDays: Number(r.referrer_bonus_days) || BONUS_DAYS,
      ecoSprouts: Number(r.eco_sprouts_awarded) || ECO_SPROUTS,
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

    res.json({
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
  } catch (error) {
    logger.error('[Referrals] GET exception', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({ success: false, message: 'Error al obtener datos de referidos' });
  }

  return;
});

/**
 * POST /api/v1/referrals
 * - { referralCode }            → valida el código (público, pre-registro)
 * - { referralCode, claim:true} → claimea el referido para req.user
 */
router.post('/', referralValidationRateLimiter, async (req: Request, res: Response) => {
  try {
    const { referralCode, claim } = req.body ?? {};

    if (!referralCode || typeof referralCode !== 'string') {
      return res.status(400).json({ success: false, message: 'Código no provisto' });
    }

    const code = referralCode.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{4,32}$/.test(code)) {
      return res.status(400).json({ success: false, message: 'Código inválido' });
    }

    const referrer = await findReferrerByCode(code);
    if (!referrer) {
      return res.status(404).json({
        success: false,
        valid: false,
        message: 'Código de invitación no encontrado o expirado',
      });
    }

    // Validación simple (sin claim): responde beneficios del programa.
    if (claim !== true) {
      return res.json({
        success: true,
        valid: true,
        code,
        benefits: { trialDays: BONUS_DAYS, byeTokens: REFERRED_TOKENS, ecoSprouts: ECO_SPROUTS },
      });
    }

    // ─── Claim autenticado ────────────────────────────────────────────────
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ success: false, message: 'No autenticado' });
    }

    if (referrer.id === user.id) {
      return res.status(400).json({
        success: false,
        message: 'No podés usar tu propio código de referido',
      });
    }

    // Idempotente: un usuario solo puede ser referido una vez.
    const { data: existing } = await supabaseAdmin
      .from('user_referrals')
      .select('id, status')
      .eq('referred_user_id', user.id)
      .maybeSingle();

    if (existing) {
      return res.json({
        success: true,
        alreadyClaimed: true,
        referralId: existing.id,
        status: existing.status,
      });
    }

    const { data: inserted, error: insertError } = await supabaseAdmin
      .from('user_referrals')
      .insert({
        referrer_user_id: referrer.id,
        referred_user_id: user.id,
        referral_code: code,
        status: 'active',
      })
      .select('id')
      .single();

    if (insertError || !inserted) {
      // Race o constraint (no_self_referrals / unique referido): tratar como
      // ya claimeado si el referido ya tiene fila.
      const { data: raced } = await supabaseAdmin
        .from('user_referrals')
        .select('id, status')
        .eq('referred_user_id', user.id)
        .maybeSingle();
      if (raced) {
        return res.json({
          success: true,
          alreadyClaimed: true,
          referralId: raced.id,
          status: raced.status,
        });
      }
      logger.error('[Referrals] claim insert failed', { error: insertError?.message });
      return res.status(500).json({ success: false, message: 'No se pudo registrar el referido' });
    }

    const referralId = inserted.id as string;

    // ─── Rewards best-effort (cada tramo es independiente) ────────────────
    // $BYE para ambas partes en el ledger real.
    let tokensApplied = false;
    try {
      await Promise.all([
        recordBYETransaction({
          user_id: referrer.id,
          amount_bye: REFERRER_TOKENS,
          reason: 'referral',
          reference_id: referralId,
        }),
        recordBYETransaction({
          user_id: user.id,
          amount_bye: REFERRED_TOKENS,
          reason: 'referral',
          reference_id: referralId,
        }),
      ]);
      tokensApplied = true;
    } catch (err) {
      logger.warn('[Referrals] BYE token reward failed (best-effort)', {
        referralId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // +30 días de trial para ambas partes (solo si tienen trial activo).
    let trialDaysApplied = 0;
    try {
      const { data: trials } = await supabaseAdmin
        .from('subscriptions')
        .select('id, user_id, trial_ends_at, trial_end_date')
        .in('user_id', [referrer.id, user.id])
        .eq('status', 'trial');

      for (const sub of trials ?? []) {
        const base = new Date(
          Math.max(new Date((sub.trial_ends_at as string) || 0).getTime() || 0, Date.now())
        );
        base.setDate(base.getDate() + BONUS_DAYS);
        const newEnd = base.toISOString();
        await supabaseAdmin
          .from('subscriptions')
          .update({ trial_ends_at: newEnd, trial_end_date: newEnd.split('T')[0] })
          .eq('id', sub.id);
        trialDaysApplied += BONUS_DAYS;
      }
    } catch (err) {
      logger.warn('[Referrals] trial extension failed (best-effort)', {
        referralId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // La fila queda 'rewarded' cuando al menos los tokens se acreditaron;
    // si no, queda 'active' (los rewards restantes pueden reintentarse).
    if (tokensApplied) {
      await supabaseAdmin
        .from('user_referrals')
        .update({ status: 'rewarded', status_changed_at: new Date().toISOString() })
        .eq('id', referralId);
    }

    // NOTA: eco_sprouts_awarded queda registrado en la fila, pero no se
    // acredita en eco_points_transactions porque member_id ahí referencia a
    // family_members y no hay un mapeo user→member trivial. Queda como
    // mejora pendiente (ver docs/STATE.md, sección referrals).

    logger.info('[Referrals] claim processed', {
      referralId,
      referrerId: referrer.id,
      referredId: user.id,
      tokensApplied,
      trialDaysApplied,
    });

    res.json({
      success: true,
      claimed: true,
      referralId,
      rewards: {
        referrerTokens: REFERRER_TOKENS,
        referredTokens: REFERRED_TOKENS,
        bonusDays: BONUS_DAYS,
        ecoSprouts: ECO_SPROUTS,
        tokensApplied,
        trialDaysApplied,
      },
    });
  } catch (error) {
    logger.error('[Referrals] POST exception', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({ success: false, message: 'Error al procesar el referido' });
  }

  return;
});

export default router;

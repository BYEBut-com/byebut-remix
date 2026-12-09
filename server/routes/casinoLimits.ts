/**
 * Juego responsable — límites y auto-exclusión del jugador.
 *
 * Persistencia user-scoped en Supabase (`casino_responsible_limits`, RLS por
 * auth.uid()). A diferencia de agro no requiere org: los límites de juego
 * responsable son personales e intransferibles.
 *
 * Auth: JWT (requireAuthDevBypass) — mismo patrón que agro.ts.
 *
 * Alcance honesto: este router PERSISTE y REPORTA el estado de límites.
 * El enforcement a nivel de apuesta (bloquear un bet cuando hay self-exclusion
 * activa) requiere integrar el check en el path de bets del game-dev sidecar —
 * queda como pendiente explícito, no simulado.
 */

import { Router, Response } from 'express';
import { z } from 'zod';
import { requireAuthDevBypass } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();

const amount = z.number().positive().max(999_999_999).nullable();
const LimitsSchema = z.object({
  deposit_limit_daily_uyu: amount.optional(),
  deposit_limit_weekly_uyu: amount.optional(),
  loss_limit_daily_uyu: amount.optional(),
  session_limit_minutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .nullable()
    .optional(),
  reality_check_minutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .nullable()
    .optional(),
  self_excluded_until: z.string().datetime({ offset: true }).nullable().optional(),
  cool_off_until: z.string().datetime({ offset: true }).nullable().optional(),
});

type LimitsRow = {
  deposit_limit_daily_uyu: number | null;
  deposit_limit_weekly_uyu: number | null;
  loss_limit_daily_uyu: number | null;
  session_limit_minutes: number | null;
  reality_check_minutes: number | null;
  self_excluded_until: string | null;
  cool_off_until: string | null;
  updated_at: string;
};

const EMPTY: LimitsRow = {
  deposit_limit_daily_uyu: null,
  deposit_limit_weekly_uyu: null,
  loss_limit_daily_uyu: null,
  session_limit_minutes: null,
  reality_check_minutes: null,
  self_excluded_until: null,
  cool_off_until: null,
  updated_at: new Date(0).toISOString(),
};

function withStatus(row: LimitsRow) {
  const now = Date.now();
  const selfExcluded =
    row.self_excluded_until !== null && Date.parse(row.self_excluded_until) > now;
  const coolingOff = row.cool_off_until !== null && Date.parse(row.cool_off_until) > now;
  return {
    ...row,
    self_excluded: selfExcluded,
    cooling_off: coolingOff,
    // blocked = no puede jugar ahora mismo (auto-exclusión o cool-off activos)
    blocked: selfExcluded || coolingOff,
    block_reason: selfExcluded ? 'self_excluded' : coolingOff ? 'cool_off' : null,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUuidUser(req: AuthenticatedRequest, res: Response): string | null {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }
  // El dev-bypass inyecta ids no-UUID ('dev-user-123') — las columnas user_id
  // son uuid y Postgres rechaza el cast con 500. Fallar explícito.
  if (!UUID_RE.test(userId)) {
    res.status(400).json({ error: 'INVALID_USER_ID', message: 'Sesión sin UUID de usuario' });
    return null;
  }
  return userId;
}

// GET /api/v1/casino-limits — límites actuales + estado de bloqueo
router.get('/', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = requireUuidUser(req, res);
    if (!userId) return;

    const { data, error } = await supabaseAdmin
      .from('casino_responsible_limits')
      .select(
        'deposit_limit_daily_uyu, deposit_limit_weekly_uyu, loss_limit_daily_uyu, session_limit_minutes, reality_check_minutes, self_excluded_until, cool_off_until, updated_at'
      )
      .eq('user_id', userId)
      .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    return res.json(withStatus((data as LimitsRow | null) ?? EMPTY));
  } catch (err: any) {
    return res.status(500).json({ error: err?.message ?? 'Internal error' });
  }
});

// PUT /api/v1/casino-limits — upsert de límites / auto-exclusión / cool-off
router.put('/', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = requireUuidUser(req, res);
    if (!userId) return;

    const parsed = LimitsSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION', details: parsed.error.issues });
    }
    const body = parsed.data;

    const { data, error } = await supabaseAdmin
      .from('casino_responsible_limits')
      .upsert(
        {
          user_id: userId,
          ...body,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select(
        'deposit_limit_daily_uyu, deposit_limit_weekly_uyu, loss_limit_daily_uyu, session_limit_minutes, reality_check_minutes, self_excluded_until, cool_off_until, updated_at'
      )
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.json(withStatus(data as LimitsRow));
  } catch (err: any) {
    return res.status(500).json({ error: err?.message ?? 'Internal error' });
  }
});

/**
 * true si el usuario tiene auto-exclusión o cool-off activo AHORA.
 * Lo usa game_dev.ts para bloquear plays de casino (enforcement real,
 * no solo persistencia).
 */
export async function isResponsibleGamingBlocked(userId: string): Promise<boolean> {
  if (!UUID_RE.test(userId)) return false;
  const { data } = await supabaseAdmin
    .from('casino_responsible_limits')
    .select('self_excluded_until, cool_off_until')
    .eq('user_id', userId)
    .maybeSingle();
  if (!data) return false;
  const now = Date.now();
  return (
    (data.self_excluded_until !== null && Date.parse(data.self_excluded_until) > now) ||
    (data.cool_off_until !== null && Date.parse(data.cool_off_until) > now)
  );
}

export const casinoLimitsRoutes = router;

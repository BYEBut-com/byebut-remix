/**
 * Eco Points Routes
 * Task: 3.16 Implement eco points endpoints
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 Eco Points API
 *
 * Properties:
 * - Property 7:  balance_after >= 0 always enforced
 * - Property 15: balance never goes negative
 *
 * Seguridad (2026-12-30): los handlers reciben member_id/account_id del
 * cliente — nunca se confía en ellos. Toda request exige membresía activa
 * del usuario en la cuenta (account_members) u ownership (accounts.owner_id).
 * Ver datos de otro miembro o transferir desde él exige rol de gestor
 * (owner/admin/parent/manager/teacher). El transfer corre en la RPC
 * eco_points_transfer_atomic (advisory lock + débito/crédito en una tx).
 */

import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../lib/supabase-server';
import { logger } from '../services/logger';
import { authenticateUser, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticateUser);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Roles que pueden ver/gastar eco-points de OTRO miembro de la cuenta.
// Mismo set que usan las policies RLS de account_members.
const MANAGER_ROLES = new Set(['owner', 'admin', 'parent', 'manager', 'teacher']);

interface AccountAccess {
  memberId: string | null;
  role: string; // 'owner' | member_role
}

/**
 * Verifica que req.user sea miembro activo de la cuenta (o su owner).
 * Devuelve el rol del actor o null si no tiene acceso.
 */
async function resolveAccountAccess(
  accountId: string,
  userId: string
): Promise<AccountAccess | null> {
  const { data: member } = await supabaseAdmin
    .from('account_members')
    .select('id, member_role')
    .eq('account_id', accountId)
    .eq('user_id', userId)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();

  if (member) {
    return { memberId: member.id, role: member.member_role };
  }

  const { data: account } = await supabaseAdmin
    .from('accounts')
    .select('id')
    .eq('id', accountId)
    .eq('owner_id', userId)
    .maybeSingle();

  return account ? { memberId: null, role: 'owner' } : null;
}

interface MemberRow {
  id: string;
  account_id: string;
  user_id: string;
  member_role: string;
  status: string;
}

async function getAccountMember(memberId: string, accountId: string) {
  const { data } = await supabaseAdmin
    .from('account_members')
    .select('id, account_id, user_id, member_role, status')
    .eq('id', memberId)
    .eq('account_id', accountId)
    .maybeSingle();
  return (data as MemberRow | null) ?? null;
}

/**
 * Autorización de lectura/escritura sobre eco-points de `memberId`:
 * - la cuenta debe ser accesible para el actor;
 * - el member debe existir en esa cuenta;
 * - si el member no es del actor, el actor necesita rol de gestor.
 */
async function authorizeMemberPoints(
  req: AuthenticatedRequest,
  accountId: string,
  memberId: string
): Promise<{ ok: true } | { ok: false; status: number; body: object }> {
  const userId = req.user?.id;
  if (!userId) return { ok: false, status: 401, body: { error: 'UNAUTHORIZED' } };

  const access = await resolveAccountAccess(accountId, userId);
  if (!access) {
    return {
      ok: false,
      status: 403,
      body: { error: 'FORBIDDEN', message: 'No sos miembro activo de la cuenta' },
    };
  }

  const member = await getAccountMember(memberId, accountId);
  if (!member || member.status !== 'active') {
    return {
      ok: false,
      status: 404,
      body: { error: 'Not Found', message: 'Member not found in account' },
    };
  }

  if (member.user_id !== userId && !MANAGER_ROLES.has(access.role)) {
    return {
      ok: false,
      status: 403,
      body: {
        error: 'FORBIDDEN',
        message: 'Solo un gestor puede ver los eco-points de otro miembro',
      },
    };
  }

  return { ok: true };
}

function parseIds(query: Record<string, string | undefined>) {
  const { member_id, account_id } = query;
  if (!member_id || !account_id) return null;
  if (!UUID_RE.test(member_id) || !UUID_RE.test(account_id)) return 'invalid';
  return { member_id, account_id };
}

// ── GET /api/eco-points/balance?member_id=&account_id= ────────────────────────

router.get('/balance', async (req: AuthenticatedRequest, res) => {
  try {
    const ids = parseIds(req.query as Record<string, string | undefined>);
    if (ids === 'invalid') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'member_id and account_id must be valid UUIDs',
      });
    }
    if (!ids) {
      return res
        .status(400)
        .json({ error: 'Bad Request', message: 'member_id and account_id required' });
    }
    const { member_id, account_id } = ids;

    const authz = await authorizeMemberPoints(req, account_id, member_id);
    if (!authz.ok) return res.status(authz.status).json(authz.body);

    const { data, error } = await supabaseAdmin
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('member_id', member_id)
      .eq('account_id', account_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      logger.error('Eco points balance query failed:', error);
      return res
        .status(500)
        .json({ error: 'Internal Server Error', message: 'Failed to get balance' });
    }

    const balance = (data as { balance_after: number } | null)?.balance_after ?? 0;
    return res.status(200).json({ member_id, account_id, balance });
  } catch (err) {
    logger.error('Eco points balance exception:', err);
    return res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to get balance' });
  }
});

// ── GET /api/eco-points/transactions?member_id=&account_id=&page=&limit= ──────

router.get('/transactions', async (req: AuthenticatedRequest, res) => {
  try {
    const ids = parseIds(req.query as Record<string, string | undefined>);
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const offset = (page - 1) * limit;

    if (ids === 'invalid') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'member_id and account_id must be valid UUIDs',
      });
    }
    if (!ids) {
      return res
        .status(400)
        .json({ error: 'Bad Request', message: 'member_id and account_id required' });
    }
    const { member_id, account_id } = ids;

    const authz = await authorizeMemberPoints(req, account_id, member_id);
    if (!authz.ok) return res.status(authz.status).json(authz.body);

    const { data, error, count } = await supabaseAdmin
      .from('eco_points_transactions')
      .select('*', { count: 'exact' })
      .eq('member_id', member_id)
      .eq('account_id', account_id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      logger.error('Eco points transactions query failed:', error);
      return res
        .status(500)
        .json({ error: 'Internal Server Error', message: 'Failed to get transactions' });
    }

    return res.status(200).json({
      transactions: data ?? [],
      pagination: {
        page,
        limit,
        total: count ?? 0,
        pages: Math.ceil((count ?? 0) / limit),
      },
    });
  } catch (err) {
    logger.error('Eco points transactions exception:', err);
    return res
      .status(500)
      .json({ error: 'Internal Server Error', message: 'Failed to get transactions' });
  }
});

// ── POST /api/eco-points/transfer (family accounts only) ─────────────────────
// La autorización y la atomicidad viven en la RPC eco_points_transfer_atomic:
// advisory lock por cuenta + validación de membresía/rol + débito/crédito
// en una sola transacción (nada de check-then-insert con race condition).

const TransferSchema = z.object({
  account_id: z.string().uuid(),
  from_member_id: z.string().uuid(),
  to_member_id: z.string().uuid(),
  amount: z.number().positive().int(),
  description: z.string().optional(),
});

router.post('/transfer', async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

    const parse = TransferSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({
        error: 'Bad Request',
        message: parse.error.issues[0]?.message,
      });
    }

    const { account_id, from_member_id, to_member_id, amount, description } = parse.data;

    const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc(
      'eco_points_transfer_atomic',
      {
        p_account_id: account_id,
        p_from_member: from_member_id,
        p_to_member: to_member_id,
        p_amount: amount,
        p_description: description ?? null,
        p_actor_user_id: userId,
      }
    );

    if (rpcError) {
      logger.error('Eco points transfer RPC failed:', rpcError);
      return res.status(500).json({ error: 'Internal Server Error', message: 'Transfer failed' });
    }

    const result = rpcResult as {
      ok?: boolean;
      error?: string;
      message?: string;
      from_balance?: number;
      to_balance?: number;
      available?: number;
    };

    if (!result?.ok) {
      const code = result?.error ?? 'TRANSFER_FAILED';
      const status =
        code === 'FORBIDDEN'
          ? 403
          : code === 'NOT_FOUND'
            ? 404
            : code === 'SELF_TRANSFER'
              ? 400
              : 400;
      return res.status(status).json({
        error: code,
        message: result?.message ?? 'Transfer failed',
        ...(result?.available !== undefined ? { available: result.available } : {}),
      });
    }

    return res.status(200).json({
      message: 'Transfer successful',
      from_balance: result.from_balance,
      to_balance: result.to_balance,
    });
  } catch (err) {
    logger.error('Eco points transfer exception:', err);
    return res.status(500).json({ error: 'Internal Server Error', message: 'Transfer failed' });
  }
});

export default router;

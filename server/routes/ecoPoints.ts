/**
 * Eco Points Routes
 * Task: 3.16 Implement eco points endpoints
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 Eco Points API
 *
 * Properties:
 * - Property 7:  balance_after >= 0 always enforced
 * - Property 15: balance never goes negative
 */

import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../lib/supabase-server';
import { logger } from '../services/logger';

const router = Router();

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseIds(query: Record<string, string | undefined>) {
  const { member_id, account_id } = query;
  if (!member_id || !account_id) return null;
  if (!UUID_RE.test(member_id) || !UUID_RE.test(account_id)) return 'invalid';
  return { member_id, account_id };
}

// ── GET /api/eco-points/balance?member_id=&account_id= ────────────────────────

router.get('/balance', async (req, res) => {
  try {
    const ids = parseIds(req.query as Record<string, string | undefined>);
    if (ids === 'invalid') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'member_id and account_id must be valid UUIDs',
      });
    }
    if (!ids) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'member_id and account_id required',
      });
    }
    const { member_id, account_id } = ids;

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

router.get('/transactions', async (req, res) => {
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
      return res.status(400).json({
        error: 'Bad Request',
        message: 'member_id and account_id required',
      });
    }
    const { member_id, account_id } = ids;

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

const TransferSchema = z.object({
  account_id: z.string().uuid(),
  from_member_id: z.string().uuid(),
  to_member_id: z.string().uuid(),
  amount: z.number().positive().int(),
  description: z.string().optional(),
});

router.post('/transfer', async (req, res) => {
  try {
    const parse = TransferSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({
        error: 'Bad Request',
        message: parse.error.issues[0]?.message,
      });
    }

    const { account_id, from_member_id, to_member_id, amount, description } = parse.data;

    // Get sender balance
    const { data: senderRow } = await supabaseAdmin
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('member_id', from_member_id)
      .eq('account_id', account_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const senderBalance = (senderRow as { balance_after: number } | null)?.balance_after ?? 0;

    // Property 7 / 15: balance_after >= 0
    if (senderBalance < amount) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Insufficient eco points balance',
      });
    }

    // Get receiver balance
    const { data: receiverRow } = await supabaseAdmin
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('member_id', to_member_id)
      .eq('account_id', account_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const receiverBalance = (receiverRow as { balance_after: number } | null)?.balance_after ?? 0;
    const now = new Date().toISOString();

    // Debit sender
    const { error: debitError } = await supabaseAdmin.from('eco_points_transactions').insert({
      account_id,
      member_id: from_member_id,
      transaction_type: 'transfer_out',
      amount: -amount,
      balance_after: senderBalance - amount,
      description: description ?? `Transfer to ${to_member_id}`,
      created_at: now,
    });

    if (debitError) {
      logger.error('Transfer debit failed:', debitError);
      return res.status(500).json({ error: 'Internal Server Error', message: 'Transfer failed' });
    }

    // Credit receiver
    const { error: creditError } = await supabaseAdmin.from('eco_points_transactions').insert({
      account_id,
      member_id: to_member_id,
      transaction_type: 'transfer_in',
      amount,
      balance_after: receiverBalance + amount,
      description: description ?? `Transfer from ${from_member_id}`,
      created_at: now,
    });

    if (creditError) {
      logger.error('Transfer credit failed:', creditError);
      return res
        .status(500)
        .json({ error: 'Internal Server Error', message: 'Transfer failed (credit)' });
    }

    return res.status(200).json({
      message: 'Transfer successful',
      from_balance: senderBalance - amount,
      to_balance: receiverBalance + amount,
    });
  } catch (err) {
    logger.error('Eco points transfer exception:', err);
    return res.status(500).json({ error: 'Internal Server Error', message: 'Transfer failed' });
  }
});

export default router;

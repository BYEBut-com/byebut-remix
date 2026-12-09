/**
 * ByeBut Backend - Wallet Snapshot Anchor Cron (ByeBut Chain L1)
 *
 * Corre 1 vez por día y sella en la L1 (state DB del sidecar, vía
 * POST /api/v1/blockchain-l1/anchor) un checkpoint del estado de wallets $BYE:
 *
 *   payload = {
 *     date, generated_at, user_count, total_bye_outstanding,
 *     total_bye_staked, merkle_root, leaf_algorithm
 *   }
 *
 * El merkle_root se calcula sobre las hojas "user_id:balance" ordenadas
 * (sha256 encadenado por pares). Cualquier auditor puede recomputar las
 * hojas desde las tablas del ledger y verificar que el root anclado
 * corresponde al estado del día — prueba inmutable sin mover tokens on-chain.
 *
 * La L1 hoy es single-node (finality "local"): esto es un sellado
 * verificable, no una blockchain descentralizada. Ver docs/STATE.md.
 *
 * Enable/disable: BYE_ANCHOR_CRON_ENABLED=false para apagar.
 * Schedule: diario 04:00 UTC (cron "0 4 * * *").
 */

import crypto from 'crypto';
import cron from 'node-cron';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const ANCHOR_HOUR_UTC = parseInt(process.env.BYE_ANCHOR_HOUR_UTC || '4', 10);

interface UserBalance {
  user_id: string;
  balance: number;
}

/**
 * Agrega los totales por usuario de las 3 fuentes del ledger off-chain:
 * recompensas (bye_token_transactions), transferencias P2P
 * (wallet_transfers sent/received) y staking activo (staking_positions).
 * Réplica en TS de wallet_ledger_totals() pero agrupado por usuario.
 */
async function fetchUserBalances(): Promise<UserBalance[]> {
  const [rewards, sent, received, staked] = await Promise.all([
    supabaseAdmin
      .from('bye_token_transactions')
      .select('user_id, amount_bye'),
    supabaseAdmin
      .from('wallet_transfers')
      .select('user_id, amount_bye')
      .eq('status', 'completed'),
    supabaseAdmin
      .from('wallet_transfers')
      .select('to_user_id, amount_bye')
      .eq('status', 'completed'),
    supabaseAdmin
      .from('staking_positions')
      .select('user_id, staked_amount')
      .eq('is_active', true),
  ]);

  for (const r of [rewards, sent, received, staked]) {
    if (r.error) {
      throw new Error(`balance query failed: ${r.error.message}`);
    }
  }

  const totals = new Map<string, number>();
  const add = (uid: string | null | undefined, delta: number) => {
    if (!uid) return;
    totals.set(uid, (totals.get(uid) ?? 0) + delta);
  };

  for (const row of rewards.data ?? []) add(row.user_id, Number(row.amount_bye || 0));
  for (const row of sent.data ?? []) add(row.user_id, -Number(row.amount_bye || 0));
  for (const row of received.data ?? []) add(row.to_user_id, Number(row.amount_bye || 0));
  for (const row of staked.data ?? []) add(row.user_id, -Number(row.staked_amount || 0));

  return [...totals.entries()]
    .map(([user_id, balance]) => ({ user_id, balance }))
    .sort((a, b) => a.user_id.localeCompare(b.user_id));
}

const sha256hex = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Merkle root sha256 sobre hojas "user_id:balance" (6 decimales).
 *  Hojas = sha256hex(leaf); nivel siguiente = sha256hex(leftHex + rightHex);
 *  si el nivel es impar se duplica la última hoja. */
function merkleRoot(leaves: string[]): string {
  if (leaves.length === 0) return sha256hex('');
  let level = leaves.map(sha256hex);
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      next.push(sha256hex(level[i] + (level[i + 1] ?? level[i])));
    }
    level = next;
  }
  return level[0];
}

/** Una corrida del anclaje. Exportada para trigger manual/testing. */
export async function runWalletSnapshotAnchor(): Promise<{
  anchored: boolean;
  userCount: number;
  merkleRoot?: string;
}> {
  const balances = await fetchUserBalances();
  const totalBye = balances.reduce((s, b) => s + b.balance, 0);
  const stakedTotal = await getStakedTotal();

  const leaves = balances.map(
    (b) => `${b.user_id}:${b.balance.toFixed(6)}`
  );
  const root = merkleRoot(leaves);
  const date = new Date().toISOString().slice(0, 10);

  const payload = {
    date,
    generated_at: new Date().toISOString(),
    user_count: balances.length,
    total_bye_outstanding: Math.round(totalBye * 1e6) / 1e6,
    total_bye_staked: stakedTotal,
    merkle_root: root,
    leaf_algorithm: 'sha256hex(user_id:balance_6dp); pairs sha256hex(left+right); odd-dup',
  };

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.SIDECAR_API_KEY) {
    headers['x-sidecar-key'] = process.env.SIDECAR_API_KEY;
  }

  const res = await fetch(`${SIDECAR_URL}/api/v1/blockchain-l1/anchor`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ kind: 'wallet_snapshot', ref_id: date, payload }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`anchor failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  }

  logger.info('[ByeAnchor] wallet snapshot anchored in L1', {
    date,
    userCount: balances.length,
    totalBye,
    merkleRoot: root.slice(0, 16) + '…',
  });

  return { anchored: true, userCount: balances.length, merkleRoot: root };
}

async function getStakedTotal(): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('staking_positions')
    .select('staked_amount')
    .eq('is_active', true);
  if (error) return 0;
  return (data ?? []).reduce((s, r) => s + Number(r.staked_amount || 0), 0);
}

export function startByeAnchorCron(): void {
  const enabled = process.env.BYE_ANCHOR_CRON_ENABLED !== 'false';
  if (!enabled) {
    logger.info('[ByeAnchor] anchor cron disabled (BYE_ANCHOR_CRON_ENABLED=false)');
    return;
  }

  cron.schedule(`0 ${ANCHOR_HOUR_UTC} * * *`, async () => {
    try {
      await runWalletSnapshotAnchor();
    } catch (error) {
      logger.error('[ByeAnchor] anchor run failed:', error);
    }
  });

  logger.info(`🔗 Wallet snapshot anchor cron scheduled (daily at ${ANCHOR_HOUR_UTC}:00 UTC)`);
}

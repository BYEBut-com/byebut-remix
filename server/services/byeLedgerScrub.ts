/**
 * byeLedgerScrub — ECC scrub del ledger $BYE (paridad periódica).
 *
 * Doctrina del silicio: la DRAM corre "scrubbing" — lee todo
 * periódicamente y corrige bit-flips silenciosos antes de que se
 * propaguen. El equivalente contable: `bye_spend_events` y
 * `wallet_transfers` se escriben en la MISMA transacción del RPC
 * `wallet_bye_spend_atomic` (mismo tx_id), pero un crash a mitad de
 * tx, un webhook duplicado o un bug futuro pueden separarlos —
 * divergencias silenciosas que solo se notan cuando falta plata.
 *
 * Checks (deterministas, read-only — NUNCA escribe):
 *  1. orphan_spend:        spend_event cuyo tx_id no tiene transfer.
 *  2. amount_mismatch:    transfer existe pero amount_bye difiere.
 *  3. wrong_destination:  transfer no apunta a Treasury.
 *  4. incomplete:         transfer con status != 'completed'.
 *  5. duplicate_transfer: >1 transfer para el mismo tx_id.
 *
 * Divergencias → logger.error + finding en el reporte. La reparación
 * es manual/asistida: este módulo DETECTA (como ECC detecta y reporta
 * antes de corregir — la corrección automática de plata es decisión
 * humana, default-deny del Titán).
 */

import { supabaseAdmin } from './supabaseClient.js';
import { treasuryAddress } from './byeSpend.js';
import logger from './logger.js';

export type ScrubFindingKind =
  | 'orphan_spend'
  | 'amount_mismatch'
  | 'wrong_destination'
  | 'incomplete_transfer'
  | 'duplicate_transfer'
  | 'missing_spend_event';

export interface ScrubFinding {
  kind: ScrubFindingKind;
  severity: 'critical' | 'warning';
  tx_id: string | null;
  user_id: string | null;
  detail: string;
}

export interface ScrubReport {
  ok: boolean;
  window_hours: number;
  checked_spend_events: number;
  checked_transfers: number;
  findings: ScrubFinding[];
  treasury_address: string;
  ran_at: string;
}

const NUM_EPS = 1e-6;

function numEq(a: unknown, b: unknown): boolean {
  const na = Number(a);
  const nb = Number(b);
  return Number.isFinite(na) && Number.isFinite(nb) && Math.abs(na - nb) < NUM_EPS;
}

interface SpendRow {
  id: string;
  user_id: string;
  item_id: string;
  amount_bye: number | string;
  tx_id: string;
  created_at: string;
}

interface TransferRow {
  id: string;
  user_id: string;
  from_address: string;
  to_address: string;
  amount_bye: number | string;
  tx_id: string | null;
  status: string;
  created_at: string;
}

/**
 * Corre el scrub sobre los spend events de las últimas `windowHours`.
 * Read-only: solo SELECTs vía service_role.
 */
export async function runByeLedgerScrub(windowHours = 24): Promise<ScrubReport> {
  const since = new Date(Date.now() - windowHours * 3600 * 1000).toISOString();
  const treasury = treasuryAddress().toLowerCase();
  const findings: ScrubFinding[] = [];

  // 1) Spend events de la ventana (paginado por las dudas).
  const spends: SpendRow[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabaseAdmin
      .from('bye_spend_events')
      .select('id, user_id, item_id, amount_bye, tx_id, created_at')
      .gte('created_at', since)
      .order('created_at', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`bye_spend_events query failed: ${error.message}`);
    const rows = (data ?? []) as SpendRow[];
    spends.push(...rows);
    if (rows.length < PAGE) break;
  }

  // 2) Transfers referenciados por esos spends (chunks de 200 por el límite .in()).
  const txIds = [...new Set(spends.map((s) => s.tx_id).filter(Boolean))];
  const transfersByTx = new Map<string, TransferRow[]>();
  for (let i = 0; i < txIds.length; i += 200) {
    const chunk = txIds.slice(i, i + 200);
    const { data, error } = await supabaseAdmin
      .from('wallet_transfers')
      .select('id, user_id, from_address, to_address, amount_bye, tx_id, status, created_at')
      .in('tx_id', chunk);
    if (error) throw new Error(`wallet_transfers query failed: ${error.message}`);
    for (const t of (data ?? []) as TransferRow[]) {
      if (!t.tx_id) continue;
      const list = transfersByTx.get(t.tx_id) ?? [];
      list.push(t);
      transfersByTx.set(t.tx_id, list);
    }
  }

  const spendTxSet = new Set(spends.map((s) => s.tx_id));

  // 3) Paridad spend → transfer.
  for (const spend of spends) {
    const transfers = transfersByTx.get(spend.tx_id) ?? [];
    if (transfers.length === 0) {
      findings.push({
        kind: 'orphan_spend',
        severity: 'critical',
        tx_id: spend.tx_id,
        user_id: spend.user_id,
        detail: `spend ${spend.item_id} amount=${spend.amount_bye} sin wallet_transfer`,
      });
      continue;
    }
    if (transfers.length > 1) {
      findings.push({
        kind: 'duplicate_transfer',
        severity: 'critical',
        tx_id: spend.tx_id,
        user_id: spend.user_id,
        detail: `${transfers.length} transfers para el mismo tx_id`,
      });
    }
    const t = transfers[0];
    if (!t) continue;
    if (t.status !== 'completed') {
      findings.push({
        kind: 'incomplete_transfer',
        severity: 'warning',
        tx_id: spend.tx_id,
        user_id: spend.user_id,
        detail: `transfer status='${t.status}'`,
      });
    }
    if (!numEq(t.amount_bye, spend.amount_bye)) {
      findings.push({
        kind: 'amount_mismatch',
        severity: 'critical',
        tx_id: spend.tx_id,
        user_id: spend.user_id,
        detail: `spend=${spend.amount_bye} transfer=${t.amount_bye}`,
      });
    }
    if (t.to_address.toLowerCase() !== treasury) {
      findings.push({
        kind: 'wrong_destination',
        severity: 'critical',
        tx_id: spend.tx_id,
        user_id: spend.user_id,
        detail: `to_address=${t.to_address} != treasury`,
      });
    }
  }

  // 4) Transfers a treasury SIN spend event (posible gasto no
  //    catalogado — suscripciones usan otro RPC, pero un spend
  //    manual podría escribir transfer sin evento).
  for (const [txId, transfers] of transfersByTx) {
    if (spendTxSet.has(txId)) continue;
    for (const t of transfers) {
      if (t.to_address.toLowerCase() === treasury) {
        findings.push({
          kind: 'missing_spend_event',
          severity: 'warning',
          tx_id: txId,
          user_id: t.user_id,
          detail: `transfer a treasury sin bye_spend_events (puede ser suscripción u otro flujo)`,
        });
      }
    }
  }

  const report: ScrubReport = {
    ok: findings.every((f) => f.severity !== 'critical'),
    window_hours: windowHours,
    checked_spend_events: spends.length,
    checked_transfers: transfersByTx.size,
    findings,
    treasury_address: treasury,
    ran_at: new Date().toISOString(),
  };

  if (!report.ok) {
    logger.error('[ByeLedgerScrub] ECC divergences detected', {
      critical: findings.filter((f) => f.severity === 'critical').length,
      warning: findings.filter((f) => f.severity === 'warning').length,
      sample: findings.slice(0, 5),
    });
  } else {
    logger.info('[ByeLedgerScrub] parity OK', {
      spends: spends.length,
      transfers: transfersByTx.size,
    });
  }

  return report;
}

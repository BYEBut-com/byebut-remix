/**
 * ByeBut Pay — consumo genérico de $BYE (utility token, circuito cerrado)
 *
 * Spec: docs/PAYMENTS_INTERNAL_SPEC.md — créditos internos no canjeables,
 * reembolso único del no consumido. $BYE se gana/gasta DENTRO de la
 * plataforma; el débito va a Treasury (wallet_transfers 'sent'), nunca
 * es canjeable por dinero ni transferible como valor.
 *
 * Flujo:
 *   POST /api/v1/tokens/spend {item_id, quantity?, reference_id?}
 *     → catálogo server-side (nunca confiar precios del cliente)
 *     → ensureWallet (bye_wallets la requiere el RPC)
 *     → RPC wallet_bye_spend_atomic: lock + saldo + débito + evento en UNA tx
 *     → idempotente por (user_id, reference_id)
 */

import crypto from 'node:crypto';
import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

// ─── Catálogo de items consumibles (server-side, SSOT de precios) ────
// Precios en $BYE (tasa vigente: 1 BYE ≈ USD 0.10 según bye_token_pricing).
// `unit` describe qué representa una unidad para el cliente.

export interface ByeSpendItem {
  id: string;
  label: string;
  description: string;
  unit: string;
  /** Precio por unidad en $BYE. */
  unit_bye: number;
}

export const BYE_SPEND_ITEMS: readonly ByeSpendItem[] = [
  {
    id: 'oracle_prediction',
    label: 'Predicción del oráculo',
    description:
      'Una consulta al predictor interno (:8087) con intervalo de confianza y evidencia.',
    unit: 'consulta',
    unit_bye: 2,
  },
  {
    id: 'oracle_scenario',
    label: 'Escenario what-if',
    description: 'Simulación de universo paralelo con consulta al ensemble por rama.',
    unit: 'escenario',
    unit_bye: 5,
  },
  {
    id: 'oracle_correlations',
    label: 'Minería de correlaciones',
    description: 'Análisis cross-domain de correlaciones con lag sobre outcomes históricos.',
    unit: 'consulta',
    unit_bye: 3,
  },
  {
    id: 'content_generation',
    label: 'Generación de contenido',
    description: 'Una generación de contenido con IA (copy, briefing, reporte).',
    unit: 'generación',
    unit_bye: 1,
  },
];

export function getSpendItem(itemId: string): ByeSpendItem | null {
  return BYE_SPEND_ITEMS.find((i) => i.id === itemId) ?? null;
}

// ─── Wallet (mismo patrón que layer2Wallet.ensureWallet) ────

function deriveWalletAddress(userId: string): string {
  return crypto.createHash('sha256').update(`byebut-wallet:${userId}`).digest('hex');
}

/** Devuelve la billetera del usuario, creándola si no existe (idempotente). */
export async function ensureWallet(
  userId: string
): Promise<{ wallet_address: string; created_at: string }> {
  const { data: existing } = await supabaseAdmin
    .from('bye_wallets')
    .select('wallet_address, created_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (existing) return existing;

  const address = deriveWalletAddress(userId);
  const { data: created, error } = await supabaseAdmin
    .from('bye_wallets')
    .insert({ user_id: userId, wallet_address: address })
    .select('wallet_address, created_at')
    .single();

  if (!error && created) return created;

  const { data: again } = await supabaseAdmin
    .from('bye_wallets')
    .select('wallet_address, created_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (again) return again;

  throw new Error(`Failed to create wallet: ${error?.message ?? 'unknown'}`);
}

// ─── Spend ────

export const SpendRequestSchema = z.object({
  item_id: z.string().min(1).max(64),
  quantity: z.number().positive().max(1000).optional().default(1),
  reference_id: z.string().max(128).optional(),
});

export type SpendRequest = z.infer<typeof SpendRequestSchema>;

export interface SpendResult {
  ok: boolean;
  already_spent?: boolean;
  spend_id?: string;
  tx_id?: string;
  new_available?: number;
  error?: string;
  available?: number;
  required?: number;
}

const TREASURY_PLACEHOLDER = '0000000000000000000000000000000000000000000000000000000000000001';
const TREASURY_HEX_RE = /^[0-9a-fA-F]{64}$/;

/** Dirección treasury para LECTURA (scrub contable). Puede ser placeholder. */
export function treasuryAddress(): string {
  return process.env.BYE_TREASURY_ADDRESS || TREASURY_PLACEHOLDER;
}

/**
 * Dirección treasury para COBROS reales. Fail-closed: si la env var falta,
 * es el placeholder o no tiene formato de hash 64-hex, lanza
 * TREASURY_NOT_CONFIGURED en vez de quemar tokens a una dirección de prueba.
 */
export function requireTreasuryAddress(): string {
  const addr = process.env.BYE_TREASURY_ADDRESS?.trim();
  if (!addr || addr === TREASURY_PLACEHOLDER || !TREASURY_HEX_RE.test(addr)) {
    throw new Error('TREASURY_NOT_CONFIGURED');
  }
  return addr.toLowerCase();
}

/**
 * Ejecuta un consumo de $BYE. Lanza Error con prefijo de negocio para los
 * casos esperados (INVALID_ITEM, INSUFFICIENT_BALANCE, WALLET_NOT_FOUND).
 */
export async function spendBYE(userId: string, req: SpendRequest): Promise<SpendResult> {
  const item = getSpendItem(req.item_id);
  if (!item) {
    throw new Error(`INVALID_ITEM:${req.item_id}`);
  }

  const quantity = req.quantity ?? 1;
  const amountBye = Math.round(item.unit_bye * quantity * 1e6) / 1e6;

  await ensureWallet(userId);

  const { data, error } = await supabaseAdmin.rpc('wallet_bye_spend_atomic', {
    p_user_id: userId,
    p_amount_bye: amountBye,
    p_item_id: item.id,
    p_quantity: quantity,
    p_unit_price_bye: item.unit_bye,
    p_reference_id: req.reference_id ?? null,
    p_treasury_address: requireTreasuryAddress(),
  });

  if (error) {
    logger.error('[ByeSpend] RPC failed', { userId, item: item.id, error: error.message });
    throw new Error('SPEND_FAILED');
  }

  const result = (data ?? {}) as SpendResult;
  if (!result.ok) {
    const err = result.error ?? 'UNKNOWN';
    logger.warn('[ByeSpend] spend rejected', { userId, item: item.id, error: err });
    throw new Error(`SPEND_${err}`);
  }

  return result;
}

// ─── Historial ────

export interface SpendEvent {
  id: string;
  item_id: string;
  quantity: number;
  unit_price_bye: number;
  amount_bye: number;
  tx_id: string;
  reference_id: string | null;
  created_at: string;
}

export async function getSpendHistory(userId: string, limit = 20): Promise<SpendEvent[]> {
  const { data, error } = await supabaseAdmin
    .from('bye_spend_events')
    .select('id, item_id, quantity, unit_price_bye, amount_bye, tx_id, reference_id, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 100));

  if (error) {
    logger.error('[ByeSpend] history query failed', { userId, error: error.message });
    throw new Error('Failed to fetch spend history');
  }

  return (data ?? []) as SpendEvent[];
}

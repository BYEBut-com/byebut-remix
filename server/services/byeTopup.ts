/**
 * ByeBut - Top-up de $BYE con dinero real (Mercado Pago)
 *
 * Modelo A (circuito cerrado): el usuario carga BYE una sola vez vía checkout
 * MP y después paga suscripciones dentro de la app sin comisión recurrente.
 *
 * Flujo:
 *   POST /api/v1/tokens/topup {pack_id}
 *     → crea fila en bye_topup_orders (pending)
 *     → crea preference MP con external_reference `byetop_<order_id>`
 *     → devuelve checkout_url
 *   Webhook MP (handlePaymentEvent, rama byetop_)
 *     → verifica status/amount/currency → RPC wallet_topup_credit_atomic
 *     → idempotente por mp_payment_id (UNIQUE) y por estado de la orden.
 */

import { supabaseAdmin } from './supabaseClient.js';
import { createOrder, refundPayment } from './mercadoPago.js';
import { getByeRatePerUsd } from './byePricing.js';
import { treasuryAddress } from './byeSpend.js';
import logger from './logger.js';

// ─── Catálogo de packs (server-side, nunca confiar montos del cliente) ────

export interface ByeTopupPack {
  id: string;
  amountUsd: number;
  /** Bonus incluido: amount_bye puede superar amount_usd * rate. */
  bonusPct: number;
  label: string;
}

export const BYE_TOPUP_PACKS: readonly ByeTopupPack[] = [
  { id: 'small', amountUsd: 10, bonusPct: 0, label: 'Recarga $10' },
  { id: 'medium', amountUsd: 50, bonusPct: 10, label: 'Recarga $50 (+10% BYE)' },
  { id: 'large', amountUsd: 100, bonusPct: 20, label: 'Recarga $100 (+20% BYE)' },
];

/** Tope diario de top-up por usuario (USD). Anti-fraude / abuso. */
function dailyCapUsd(): number {
  const v = parseFloat(process.env.BYE_TOPUP_DAILY_CAP_USD || '200');
  return Number.isFinite(v) && v > 0 ? v : 200;
}

export function getTopupPack(packId: string): ByeTopupPack | null {
  return BYE_TOPUP_PACKS.find((p) => p.id === packId) ?? null;
}

/**
 * Calcula cuántos BYE acredita un pack según la tasa vigente.
 * amount_bye = amount_usd * rate_bye_per_usd * (1 + bonus)
 */
export async function packByeAmount(pack: ByeTopupPack): Promise<number> {
  const rate = await getByeRatePerUsd();
  const raw = pack.amountUsd * rate * (1 + pack.bonusPct / 100);
  // 6 decimales como el resto del ledger
  return Math.round(raw * 1e6) / 1e6;
}

export interface TopupCheckoutResult {
  orderId: string;
  checkoutUrl: string;
  amountBye: number;
  amountUsd: number;
}

/**
 * Crea la orden pending + preference de MP. Lanza Error con mensaje
 * legible para los casos de negocio (pack inválido, cap diario).
 */
export async function createTopupCheckout(
  userId: string,
  packId: string,
  payerEmail: string
): Promise<TopupCheckoutResult> {
  const pack = getTopupPack(packId);
  if (!pack) throw new Error(`INVALID_PACK:${packId}`);

  const amountBye = await packByeAmount(pack);

  // Cap diario: suma de órdenes pending+credited creadas hoy (UTC).
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { data: todayOrders, error: sumError } = await supabaseAdmin
    .from('bye_topup_orders')
    .select('amount_usd')
    .eq('user_id', userId)
    .in('status', ['pending', 'credited'])
    .gte('created_at', dayStart.toISOString());

  if (sumError) {
    logger.error('[ByeTopup] daily cap query failed', { userId, error: sumError.message });
    throw new Error('TOPUP_CHECK_FAILED');
  }

  const spentToday = (todayOrders || []).reduce((s, o) => s + Number(o.amount_usd || 0), 0);
  if (spentToday + pack.amountUsd > dailyCapUsd()) {
    throw new Error(`DAILY_CAP_EXCEEDED:spent=${spentToday.toFixed(2)}:cap=${dailyCapUsd()}`);
  }

  const { data: order, error: insertError } = await supabaseAdmin
    .from('bye_topup_orders')
    .insert({
      user_id: userId,
      pack_id: pack.id,
      amount_bye: amountBye,
      amount_usd: pack.amountUsd,
      status: 'pending',
    })
    .select('id')
    .single();

  if (insertError || !order) {
    logger.error('[ByeTopup] order insert failed', {
      userId,
      packId,
      error: insertError?.message,
    });
    throw new Error('ORDER_CREATE_FAILED');
  }

  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3100';
  const mpOrder = await createOrder({
    items: [
      {
        title: `ByeBut $BYE — ${pack.label} (${amountBye} BYE)`,
        quantity: 1,
        unitPrice: pack.amountUsd,
        currencyId: 'USD',
      },
    ],
    payerEmail,
    externalReference: `byetop_${order.id}`,
    backUrls: {
      success: `${frontendUrl}/dashboard/wallet?topup=success`,
      failure: `${frontendUrl}/dashboard/wallet?topup=failure`,
      pending: `${frontendUrl}/dashboard/wallet?topup=pending`,
    },
    autoReturn: 'approved',
  });

  // Guardar preference id para reconciliación
  await supabaseAdmin
    .from('bye_topup_orders')
    .update({ mp_preference_id: mpOrder.id })
    .eq('id', order.id);

  logger.info('[ByeTopup] checkout created', {
    userId,
    orderId: order.id,
    packId: pack.id,
    amountBye,
    amountUsd: pack.amountUsd,
  });

  return {
    orderId: order.id as string,
    checkoutUrl: mpOrder.initPoint,
    amountBye,
    amountUsd: pack.amountUsd,
  };
}

export interface TopupCreditResult {
  ok: boolean;
  alreadyCredited?: boolean;
  error?: string;
}

/**
 * Acredita un top-up tras webhook MP approved. Idempotente.
 * La verificación de monto/moneda ocurre dentro del RPC atómico.
 */
export async function creditTopupFromPayment(params: {
  orderId: string;
  mpPaymentId: string;
  amountUsd: number;
  currency: string;
}): Promise<TopupCreditResult> {
  const { data, error } = await supabaseAdmin.rpc('wallet_topup_credit_atomic', {
    p_order_id: params.orderId,
    p_mp_payment_id: params.mpPaymentId,
    p_amount_usd: params.amountUsd,
    p_currency: params.currency,
  });

  if (error) {
    logger.error('[ByeTopup] credit RPC failed', {
      orderId: params.orderId,
      error: error.message,
    });
    return { ok: false, error: 'RPC_ERROR' };
  }

  const result = data as { ok?: boolean; already_credited?: boolean; error?: string };
  if (!result?.ok) {
    logger.warn('[ByeTopup] credit rejected', {
      orderId: params.orderId,
      reason: result?.error,
    });
    return { ok: false, error: result?.error ?? 'CREDIT_FAILED' };
  }

  if (result.already_credited) {
    logger.info('[ByeTopup] already credited (idempotent)', { orderId: params.orderId });
  } else {
    logger.info('[ByeTopup] ✅ BYE credited', {
      orderId: params.orderId,
      mpPaymentId: params.mpPaymentId,
    });
  }
  return { ok: true, alreadyCredited: Boolean(result.already_credited) };
}

// ─── Reembolso del no consumido (spec §6.1) ────

export interface TopupRefundResult {
  ok: boolean;
  alreadyRefunded?: boolean;
  amountUsd?: number;
  amountBye?: number;
  txId?: string;
  error?: string;
}

/**
 * Reembolsa un top-up acreditado SI NUNCA fue consumido.
 *
 * Orden de operaciones (decisión consciente):
 *   1. Pre-check TS de las condiciones (errores de negocio baratos).
 *   2. Refund de dinero real en Mercado Pago.
 *   3. RPC wallet_topup_refund_atomic — re-verifica TODO dentro de la tx
 *      (consumo, outbound transfers, disponible) y hace el clawback del
 *      BYE + status='refunded'.
 *
 * Si el paso 3 falla después del refund MP (carrera: el usuario gastó
 * entre el checkout y el refund), el dinero ya volvió pero el BYE queda
 * — se loguea CRITICAL para reconciliación manual. La ventana es mínima
 * (requiere un spend deliberado en esos ms) y el resultado favorece al
 * usuario, nunca le cobra dos veces.
 */
export async function refundTopupOrder(
  userId: string,
  orderId: string
): Promise<TopupRefundResult> {
  const { data: order, error } = await supabaseAdmin
    .from('bye_topup_orders')
    .select('id, user_id, pack_id, amount_bye, amount_usd, status, mp_payment_id')
    .eq('id', orderId)
    .maybeSingle();

  if (error) {
    logger.error('[ByeTopup] refund order query failed', { orderId, error: error.message });
    throw new Error('REFUND_CHECK_FAILED');
  }
  if (!order || order.user_id !== userId) {
    return { ok: false, error: 'ORDER_NOT_FOUND' };
  }
  if (order.status === 'refunded') {
    return {
      ok: true,
      alreadyRefunded: true,
      amountUsd: Number(order.amount_usd),
      amountBye: Number(order.amount_bye),
    };
  }
  if (order.status !== 'credited') {
    return { ok: false, error: 'NOT_REFUNDABLE' };
  }
  if (!order.mp_payment_id) {
    // Orden credited sin payment id = acreditada por vía no-MP o data
    // inconsistente — no hay refund de dinero posible.
    return { ok: false, error: 'NO_MP_PAYMENT' };
  }

  // 1) Refund MP (dinero real). Si falla, nada cambió en la DB.
  try {
    await refundPayment(order.mp_payment_id);
  } catch (err) {
    logger.error('[ByeTopup] MP refund failed', {
      orderId,
      mpPaymentId: order.mp_payment_id,
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: 'MP_REFUND_FAILED' };
  }

  // 2) Clawback + status en una tx (re-verifica consumo/disponible).
  const { data, error: rpcError } = await supabaseAdmin.rpc('wallet_topup_refund_atomic', {
    p_order_id: orderId,
    p_treasury_address: treasuryAddress(),
  });

  if (rpcError) {
    logger.error('[ByeTopup] refund RPC transport error', {
      orderId,
      error: rpcError.message,
    });
    return { ok: false, error: 'RPC_ERROR' };
  }

  const result = (data ?? {}) as TopupRefundResult;
  if (!result.ok) {
    const errCode = result.error ?? 'UNKNOWN';
    // MP ya devolvió el dinero pero el clawback no pasó — el usuario
    // conserva el BYE. Crítico: reconciliar a mano (revertir MP o
    // forzar clawback cuando el estado lo permita).
    logger.error('[ByeTopup] CRITICAL: MP refund OK pero clawback rechazado', {
      orderId,
      mpPaymentId: order.mp_payment_id,
      reason: errCode,
    });
    return { ok: false, error: `LEDGER_${errCode}` };
  }

  logger.info('[ByeTopup] top-up refunded', {
    orderId,
    userId,
    amountUsd: result.amountUsd,
    amountBye: result.amountBye,
    alreadyRefunded: result.alreadyRefunded,
  });
  return result;
}

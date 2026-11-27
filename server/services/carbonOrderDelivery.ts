/**
 * Carbon Order Delivery — entrega honesta de compras del marketplace.
 *
 * Contexto (audit P3 2026-11-27): `carbon_orders` registraba la compra y el
 * webhook de Mercado Pago la marcaba `completed`, pero la "entrega" del
 * crédito no existía — el balance del buyer era un SUM() en DB sin activo
 * transferible ni evidencia verificable.
 *
 * Qué hace este servicio:
 *  1. Ancla la orden completada en ByeBut Chain L1 vía `anchorOnChain`
 *     (kind `carbon_order_fulfillment`, ref_id = order.id). La attestation
 *     es el registro verificable: {buyer, listing, credits, total_usd}.
 *  2. Persiste el resultado en `carbon_orders.delivery_status`
 *     (`pending_onchain` → `anchored_l1` | `delivery_failed`).
 *
 * Qué NO hace (honestidad):
 *  - NO mintea ni transfiere un token de crédito on-chain. No existe
 *    contrato de carbon credits deployado ni keys de Polygon — eso requiere
 *    infra externa (ver docs/CARBON_DOMAIN.md §4c).
 *  - NO retira créditos en registros (Verra/GS) — eso es
 *    `carbon_purchases`/`carbonCredits.ts`, flujo aparte.
 *  - `delivery_status='anchored_l1'` significa "la compra quedó attestada en
 *    la L1 de ByeBut", NO "el crédito fue entregado por un registry".
 */

import { supabaseAdmin } from './supabaseClient.js';
import { anchorOnChain, getAnchor, type AnchorResult } from './chainAnchor.js';
import { logger } from './logger.js';

export const CARBON_ORDER_ANCHOR_KIND = 'carbon_order_fulfillment';

export type CarbonOrderDeliveryStatus =
  'pending_onchain' | 'anchored_l1' | 'delivery_failed' | 'not_completed';

export interface CarbonOrderRow {
  id: string;
  buyer_id: string;
  listing_id: string | null;
  credits_purchased: number | string;
  total_usd: number | string;
  status: string;
  created_at: string;
  delivery_status?: string | null;
  delivered_at?: string | null;
  delivery_anchor_id?: string | null;
  delivery_anchor_hash?: string | null;
}

export interface OrderDeliveryResult {
  order_id: string;
  delivered: boolean;
  delivery_status: CarbonOrderDeliveryStatus;
  anchor: AnchorResult | null;
}

/**
 * Ejecuta la "entrega" de una orden completed: anclaje L1 + marca en DB.
 * Nunca lanza — el caller (webhook) no debe romperse por la entrega.
 */
export async function deliverCarbonOrder(orderId: string): Promise<OrderDeliveryResult> {
  const base: OrderDeliveryResult = {
    order_id: orderId,
    delivered: false,
    delivery_status: 'not_completed',
    anchor: null,
  };

  try {
    const { data: order, error } = await supabaseAdmin
      .from('carbon_orders')
      .select('id, buyer_id, listing_id, credits_purchased, total_usd, status, created_at')
      .eq('id', orderId)
      .maybeSingle();

    if (error || !order) {
      logger.warn('[CarbonDelivery] orden no encontrada', { orderId, error: error?.message });
      return base;
    }

    const row = order as CarbonOrderRow;
    if (row.status !== 'completed') {
      // Solo órdenes pagadas se "entregan". pending/failed/cancelled no.
      return { ...base, delivery_status: 'not_completed' };
    }

    // CO2 offset declarado por el listing (toneladas) — si existe.
    let co2OffsetTonnes: number | null = null;
    if (row.listing_id) {
      const { data: listing } = await supabaseAdmin
        .from('carbon_listings')
        .select('co2_offset_tonnes')
        .eq('id', row.listing_id)
        .maybeSingle();
      if (listing?.co2_offset_tonnes != null) {
        co2OffsetTonnes = Number(listing.co2_offset_tonnes);
      }
    }

    const anchor = await anchorOnChain({
      kind: CARBON_ORDER_ANCHOR_KIND,
      ref_id: row.id,
      payload: {
        order_id: row.id,
        buyer_id: row.buyer_id,
        listing_id: row.listing_id,
        credits_purchased: Number(row.credits_purchased),
        total_usd: Number(row.total_usd),
        co2_offset_tonnes_claimed: co2OffsetTonnes,
        order_created_at: row.created_at,
        delivery_note:
          'L1 attestation of marketplace purchase. NOT a registry-grade ' +
          'carbon credit retirement — see docs/CARBON_DOMAIN.md §4c.',
      },
    });

    const deliveryStatus: CarbonOrderDeliveryStatus = anchor ? 'anchored_l1' : 'delivery_failed';
    const deliveredAt = new Date().toISOString();

    // Persistir estado de entrega. Si la migración 20261128000001 aún no está
    // aplicada, este update falla — se loguea y la attestation L1 igual queda
    // como registro verificable (recuperable vía getAnchor).
    const { error: updErr } = await supabaseAdmin
      .from('carbon_orders')
      .update({
        delivery_status: deliveryStatus,
        delivered_at: deliveredAt,
        delivery_anchor_id: anchor?.attestation.anchor_id ?? null,
        delivery_anchor_hash: anchor?.attestation.hash ?? null,
      })
      .eq('id', orderId);

    if (updErr) {
      logger.warn(
        '[CarbonDelivery] no se pudo persistir delivery_status (¿falta migración 20261128000001?)',
        {
          orderId,
          error: updErr.message,
        }
      );
    }

    logger.info('[CarbonDelivery] entrega procesada', {
      orderId,
      deliveryStatus,
      anchorHash: anchor?.attestation.hash ?? null,
    });

    return {
      order_id: orderId,
      delivered: !!anchor,
      delivery_status: deliveryStatus,
      anchor,
    };
  } catch (error) {
    logger.error('[CarbonDelivery] error inesperado', {
      orderId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { ...base, delivery_status: 'delivery_failed' };
  }
}

export interface OrderDeliveryStatusView {
  order_id: string;
  status: string;
  delivery_status: CarbonOrderDeliveryStatus;
  delivered_at: string | null;
  anchor: {
    anchored: boolean;
    anchor_id: string | null;
    hash: string | null;
    finality: string | null;
  } | null;
}

/**
 * Estado de entrega de una orden para el endpoint GET .../delivery.
 * Combina la fila DB con la attestation L1 (fuente verificable).
 */
export async function getOrderDeliveryStatus(
  orderId: string
): Promise<OrderDeliveryStatusView | null> {
  // Las columnas delivery_* llegan con la migración 20261128000001; si aún no
  // está aplicada, reintentar sin ellas (PostgREST falla toda la query).
  let { data: order, error } = await supabaseAdmin
    .from('carbon_orders')
    .select(
      'id, buyer_id, listing_id, credits_purchased, total_usd, status, created_at, delivery_status, delivered_at, delivery_anchor_id, delivery_anchor_hash'
    )
    .eq('id', orderId)
    .maybeSingle();

  if (error) {
    const retry = await supabaseAdmin
      .from('carbon_orders')
      .select('id, buyer_id, listing_id, credits_purchased, total_usd, status, created_at')
      .eq('id', orderId)
      .maybeSingle();
    if (retry.error || !retry.data) return null;
    order = {
      ...retry.data,
      delivery_status: null,
      delivered_at: null,
      delivery_anchor_id: null,
      delivery_anchor_hash: null,
    } as typeof order;
    error = null;
  }

  if (!order) return null;

  const row = order as CarbonOrderRow;
  const anchorData = await getAnchor(CARBON_ORDER_ANCHOR_KIND, row.id);
  const latest = anchorData?.attestations?.[anchorData.attestations.length - 1];

  const deliveryStatus: CarbonOrderDeliveryStatus =
    row.status !== 'completed'
      ? 'not_completed'
      : latest || row.delivery_anchor_hash
        ? 'anchored_l1'
        : (row.delivery_status as CarbonOrderDeliveryStatus) === 'delivery_failed'
          ? 'delivery_failed'
          : 'pending_onchain';

  return {
    order_id: row.id,
    status: row.status,
    delivery_status: deliveryStatus,
    delivered_at:
      row.delivered_at ?? (latest ? new Date(latest.created_at * 1000).toISOString() : null),
    anchor: latest
      ? {
          anchored: true,
          anchor_id: latest.anchor_id,
          hash: latest.hash,
          finality: latest.finality,
        }
      : null,
  };
}

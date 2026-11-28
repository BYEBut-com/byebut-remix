-- 20261128000001_carbon_order_delivery.sql
--
-- Delivery tracking para carbon_orders (audit P3 2026-11-27).
--
-- Contexto: la orden se marcaba `completed` al aprobarse el pago MP pero la
-- "entrega" no existía. Ahora `deliverCarbonOrder()` (services/
-- carbonOrderDelivery.ts) ancla la orden en ByeBut Chain L1
-- (kind='carbon_order_fulfillment') y persiste el resultado acá.
--
-- HONESTIDAD: delivery_status='anchored_l1' significa "compra attestada en
-- la L1 de ByeBut" — NO es retiro de crédito en registry ni transferencia
-- de token on-chain (no existe contrato deployado; ver CARBON_DOMAIN.md §4c).
--
-- Además corrige un bug pre-existente: el CHECK de `status` no incluía
-- 'cancelled', pero el webhook de Mercado Pago (mercadoPago.ts, handler
-- cbc_) ya escribe status='cancelled' → esas updates fallaban en DB.

alter table public.carbon_orders
  add column if not exists delivery_status text not null default 'pending_onchain',
  add column if not exists delivered_at timestamptz,
  add column if not exists delivery_anchor_id text,
  add column if not exists delivery_anchor_hash text;

-- Backfill informativo: órdenes ya completadas quedan 'pending_onchain'
-- hasta que se re-entreguen (no hay job de backfill; el endpoint
-- GET /api/v1/carbon-marketplace/orders/:id/delivery refleja el estado real
-- consultando la L1).

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'carbon_orders_status_check'
      and conrelid = 'public.carbon_orders'::regclass
  ) then
    alter table public.carbon_orders
      drop constraint carbon_orders_status_check;
  end if;
end $$;

-- NOT VALID: no escanea filas existentes (blindaje extra si prod tiene
-- statuses históricos); se sigue enforceando en INSERT/UPDATE.
-- Opcional post-apply: ALTER TABLE public.carbon_orders
--   VALIDATE CONSTRAINT carbon_orders_status_check;
alter table public.carbon_orders
  add constraint carbon_orders_status_check
  check (status in ('pending', 'completed', 'failed', 'cancelled'))
  not valid;

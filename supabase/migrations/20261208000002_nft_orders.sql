-- nft_orders: órdenes de compra de Verdes NFT (Carbon Collectibles) vía
-- Mercado Pago Checkout Pro. Espejo del patrón carbon_orders (migración
-- implícita del marketplace de créditos): orden pending → webhook MP
-- marca completed → nftMarketplaceService.buyListing() transfiere el NFT.
--
-- Decisión: docs/decisions/2026-12-08-nft-marketplace-consolidation.md —
-- resolver el 501 de POST /api/v1/nft/listings/:id/buy con el mismo stack
-- de checkout que carbon-marketplace.
--
-- external_reference MP: `cnft_<order_uuid>` (el handler de settlement en
-- server/services/mercadoPago.ts matchea el prefijo cnft_).

create table if not exists public.nft_orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.carbon_nft_listings(id),
  token_id text not null,
  buyer_id uuid not null,
  seller_id uuid not null,
  price_usd numeric(12,2) not null check (price_usd > 0),
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'failed', 'cancelled', 'refunded')),
  mp_external_reference text,
  mp_payment_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists nft_orders_buyer_idx
  on public.nft_orders (buyer_id, status);
create index if not exists nft_orders_listing_idx
  on public.nft_orders (listing_id);
create unique index if not exists nft_orders_mp_ref_idx
  on public.nft_orders (mp_external_reference)
  where mp_external_reference is not null;

-- Una sola orden pending por listing: evita doble checkout sobre el mismo NFT.
create unique index if not exists nft_orders_pending_listing_idx
  on public.nft_orders (listing_id)
  where status = 'pending';

comment on table public.nft_orders is
  'Órdenes de compra de Carbon NFTs (Verdes NFT). Settlement vía webhook Mercado Pago (external_reference cnft_*).';

-- RLS: la tabla solo la toca el backend (service_role). Sin policies para
-- anon/authenticated → deny-by-default.
alter table public.nft_orders enable row level security;

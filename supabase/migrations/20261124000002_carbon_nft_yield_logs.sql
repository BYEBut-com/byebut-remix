-- carbon_nft_yield_logs: ledger de yield diario de Carbon Miners NFT.
--
-- Problema: server/cron/nftYieldDistributionCron.ts inserta en
-- public.carbon_nft_yield_logs pero la tabla no existía en el schema
-- (ni remoto ni local) → cada insert fallaba y el cron solo lo logueaba.
--
-- Alcance honesto: esta tabla es un LEDGER de distribución (registro de
-- cuánto yield se generó por miner por día). NO es un payout: el claim
-- (POST /api/v1/nft/claim-yield) sigue respondiendo 501 porque no hay
-- servicio de wallet/payout que acredite fondos. `claimed_at` registra el
-- momento del cálculo/distribución, no una cobranza real.
--
-- Columnas = las que inserta el cron:
--   user_id, token_id, yield_co2_kg, yield_usd, claimed_at, tx_hash
--   (+ organization_id para trazabilidad, + created_at, + status).

create table if not exists public.carbon_nft_yield_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  organization_id uuid,
  token_id text not null,
  yield_co2_kg numeric not null default 0,
  yield_usd numeric not null default 0,
  tx_hash text,
  -- 'distributed' = yield calculado por el cron; 'claimed' reservado para
  -- cuando exista payout real.
  status text not null default 'distributed'
    check (status in ('distributed', 'claimed', 'void')),
  claimed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists carbon_nft_yield_logs_user_idx
  on public.carbon_nft_yield_logs(user_id);
create index if not exists carbon_nft_yield_logs_token_idx
  on public.carbon_nft_yield_logs(token_id);
create index if not exists carbon_nft_yield_logs_org_idx
  on public.carbon_nft_yield_logs(organization_id);

-- Dedup diaria: un solo registro de yield por token por día UTC.
-- Si el cron corre dos veces el mismo día (restart, manual), el segundo
-- insert cae en 23505 y el cron lo cuenta como deduplicated.
create unique index if not exists carbon_nft_yield_logs_daily_uk
  on public.carbon_nft_yield_logs(token_id, ((claimed_at at time zone 'utc')::date));

alter table public.carbon_nft_yield_logs enable row level security;
drop policy if exists "service_role_all_carbon_nft_yield_logs" on public.carbon_nft_yield_logs;
create policy "service_role_all_carbon_nft_yield_logs" on public.carbon_nft_yield_logs
  for all to service_role using (true) with check (true);

-- Carbon domain alignment (2026-11-23)
-- Reconcilia el esquema live con lo que el código realmente usa.
--
-- Hallazgos:
--  * carbon_credentials existe pero solo tenía columnas de provider
--    (provider/api_key_encrypted). Todas las rutas la usan como balance
--    de créditos → inserts/updates fallaban y selects devolvían nulls.
--  * carbon_metrics (batch2 inferida) no tenía las columnas que inserta
--    /api/v1/co2/telemetry (device_id, session_duration_seconds, ...).
--  * carbon_nfts no tenía co2_credits_kg/co2_offset_kg/retirement_reason
--    que usa POST /api/carbon/nft/:tokenId/retire.
--  * usage_logs no tenía device_id/user_id que usa calculateCarbonSavings.
--  * carbon_purchases existe con esquema real (amount_kg/price_usd/provider)
--    pero el service insertaba columnas inexistentes → se agregan
--    credits_data/retirement_certificates/currency para detalle.
--  * Nueva tabla carbon_verifications para atestaciones reales de /verify.

-- Bases mínimas (idempotentes) para entornos que no las tengan aún
create table if not exists public.carbon_credentials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.carbon_metrics (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.carbon_nfts (
  id uuid primary key default gen_random_uuid(),
  token_id text,
  organization_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.carbon_purchases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  created_at timestamptz not null default now()
);

-- 1) carbon_credentials: balance de créditos por organización
alter table public.carbon_credentials
  add column if not exists owner_user_id uuid,
  add column if not exists total_credits numeric not null default 0,
  add column if not exists available_credits numeric not null default 0,
  add column if not exists verified_credits numeric not null default 0,
  add column if not exists pending_credits numeric not null default 0,
  add column if not exists co2_avoided_kg numeric not null default 0,
  add column if not exists certification_level text not null default 'basic',
  add column if not exists last_verified_at timestamptz,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create index if not exists carbon_credentials_org_idx
  on public.carbon_credentials(organization_id);
create index if not exists carbon_credentials_owner_idx
  on public.carbon_credentials(owner_user_id);

-- 2) carbon_metrics: columnas consumidas por /api/v1/co2/telemetry
alter table public.carbon_metrics
  add column if not exists device_id text,
  add column if not exists session_duration_seconds numeric,
  add column if not exists device_type text,
  add column if not exists screen_time_hours numeric;

alter table public.carbon_metrics
  alter column avoided_tons type numeric using avoided_tons::numeric,
  alter column equivalent_car_km type numeric using equivalent_car_km::numeric,
  alter column equivalent_trees type numeric using equivalent_trees::numeric;

create index if not exists carbon_metrics_user_idx on public.carbon_metrics(user_id);
create index if not exists carbon_metrics_device_idx on public.carbon_metrics(device_id);

-- 3) carbon_nfts: columnas usadas por el flujo de retiro
alter table public.carbon_nfts
  add column if not exists co2_credits_kg numeric,
  add column if not exists co2_offset_kg numeric,
  add column if not exists retirement_reason text,
  add column if not exists expires_at timestamptz;

-- 4) usage_logs: columnas usadas por calculateCarbonSavings
alter table public.usage_logs
  add column if not exists device_id text,
  add column if not exists user_id uuid;

create index if not exists usage_logs_device_idx on public.usage_logs(device_id);

-- 5) carbon_purchases: detalle de créditos y certificados de retiro
alter table public.carbon_purchases
  add column if not exists credits_data jsonb,
  add column if not exists retirement_certificates jsonb,
  add column if not exists currency text,
  add column if not exists total_tons numeric,
  add column if not exists total_price numeric;

-- 6) carbon_verifications: atestaciones de verificación (reemplaza el
--    "verify" que marcaba verificado sin evidencia)
create table if not exists public.carbon_verifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  attestation_hash text not null,
  snapshot jsonb not null,
  verification_code text,
  credits_attested numeric not null default 0,
  co2_attested_kg numeric not null default 0,
  anchored_tx_hash text,
  verification_type text not null default 'self_attestation',
  accredited boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.carbon_verifications enable row level security;
drop policy if exists "service_role_all_carbon_verifications" on public.carbon_verifications;
create policy "service_role_all_carbon_verifications" on public.carbon_verifications
  for all to service_role using (true) with check (true);
create index if not exists carbon_verifications_org_idx
  on public.carbon_verifications(organization_id);

-- 7) carbon_credentials.provider era NOT NULL (tabla nacida para providers
--    externos); las filas de balance interno no tienen provider → nullable.
do $$
declare col text;
begin
  foreach col in array array['provider','api_key_encrypted','api_secret_encrypted'] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name='carbon_credentials' and column_name=col
    ) then
      execute format('alter table public.carbon_credentials alter column %I drop not null', col);
    end if;
  end loop;
end $$;

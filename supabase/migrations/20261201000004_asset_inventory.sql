-- Asset Inventory - Sistema unificado de tracking de activos
-- 2026-12-01
--
-- Tabla central para tracking de activos (verticals, productos, sidecars, componentes)
-- con métricas de completitud en 4 dimensiones: dev, prod, agents, monetización
-- + gamificación (XP, niveles, badges)

create table if not exists public.asset_inventory (
  id uuid primary key default gen_random_uuid(),
  asset_type text not null check (asset_type in ('vertical','product','sidecar','component')),
  asset_key text not null,
  name text not null,
  description text,
  category text,
  
  -- Completitud (0-100)
  dev_completeness_pct integer default 0 check (dev_completeness_pct between 0 and 100),
  prod_completeness_pct integer default 0 check (prod_completeness_pct between 0 and 100),
  agent_maturity_pct integer default 0 check (agent_maturity_pct between 0 and 100),
  monetization_pct integer default 0 check (monetization_pct between 0 and 100),
  
  -- Estado
  status text default 'proposed' check (status in ('proposed','in_progress','beta','rc','ga','deprecated')),
  stage text check (stage in ('idea','prototype','mvp','production','scaling')),
  
  -- Monetización
  pricing_tier text check (pricing_tier in ('free','freemium','paid','enterprise')),
  mrr_usd numeric default 0,
  revenue_verified boolean default false,
  
  -- Agentes relacionados
  related_agents jsonb default '[]'::jsonb,
  agent_success_rate numeric,
  agent_avg_latency_ms numeric,
  
  -- Links
  portfolio_opportunity_id text,
  docs_url text,
  repo_path text,
  
  -- Gamificación
  xp_points integer default 0,
  level integer default 1,
  badges jsonb default '[]'::jsonb,
  
  -- Metadata
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);

-- Índices
create unique index if not exists asset_inventory_type_key_idx on public.asset_inventory(asset_type, asset_key);
create index if not exists asset_inventory_category_idx on public.asset_inventory(category);
create index if not exists asset_inventory_status_idx on public.asset_inventory(status);
create index if not exists asset_inventory_stage_idx on public.asset_inventory(stage);
create index if not exists asset_inventory_portfolio_idx on public.asset_inventory(portfolio_opportunity_id);
create index if not exists asset_inventory_level_idx on public.asset_inventory(level);

-- RLS
alter table public.asset_inventory enable row level security;
drop policy if exists "service_role_all_asset_inventory" on public.asset_inventory;
create policy "service_role_all_asset_inventory" on public.asset_inventory
  for all to service_role using (true) with check (true);

-- Trigger para updated_at
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists asset_inventory_updated_at on public.asset_inventory;
create trigger asset_inventory_updated_at
  before update on public.asset_inventory
  for each row
  execute function public.handle_updated_at();

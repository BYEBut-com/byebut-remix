-- Asset Gaps - Gap analysis por activo
-- 2026-12-01

create table if not exists public.asset_gaps (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.asset_inventory(id) on delete cascade,
  category text check (category in ('dev','prod','agents','monetization')),
  gap_description text not null,
  severity text check (severity in ('critical','high','medium','low')),
  estimated_effort_hours numeric,
  estimated_cost_usd numeric,
  status text default 'open' check (status in ('open','in_progress','resolved','deferred')),
  resolution_notes text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- Índices
create index if not exists asset_gaps_asset_id_idx on public.asset_gaps(asset_id);
create index if not exists asset_gaps_status_idx on public.asset_gaps(status);
create index if not exists asset_gaps_severity_idx on public.asset_gaps(severity);
create index if not exists asset_gaps_category_idx on public.asset_gaps(category);

-- RLS
alter table public.asset_gaps enable row level security;
drop policy if exists "service_role_all_asset_gaps" on public.asset_gaps;
create policy "service_role_all_asset_gaps" on public.asset_gaps
  for all to service_role using (true) with check (true);

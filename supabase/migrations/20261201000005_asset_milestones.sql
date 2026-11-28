-- Asset Milestones - Tracking de milestones por activo
-- 2026-12-01

create table if not exists public.asset_milestones (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.asset_inventory(id) on delete cascade,
  title text not null,
  description text,
  category text check (category in ('dev','prod','agents','monetization')),
  target_date date,
  completed_at timestamptz,
  status text default 'pending' check (status in ('pending','in_progress','completed','blocked','cancelled')),
  evidence_url text,
  created_at timestamptz not null default now()
);

-- Índices
create index if not exists asset_milestones_asset_id_idx on public.asset_milestones(asset_id);
create index if not exists asset_milestones_status_idx on public.asset_milestones(status);
create index if not exists asset_milestones_category_idx on public.asset_milestones(category);
create index if not exists asset_milestones_target_date_idx on public.asset_milestones(target_date);

-- RLS
alter table public.asset_milestones enable row level security;
drop policy if exists "service_role_all_asset_milestones" on public.asset_milestones;
create policy "service_role_all_asset_milestones" on public.asset_milestones
  for all to service_role using (true) with check (true);

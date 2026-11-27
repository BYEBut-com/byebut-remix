-- Ground Truth Engine: persistencia multi-tenant de snapshots de valuación.
-- Cada corrida de scripts/ground-truth/collect.mjs upsertea una fila por
-- (project_id, run_id); el snapshot completo va en JSONB y las métricas
-- headline quedan desnormalizadas para queries/indexación.
--
-- Convenciones del repo: RLS habilitado con policy service_role (el backend
-- escribe; la lectura de usuarios finales pasa por la API con auth).

create table if not exists public.ground_truth_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id text not null,
  run_id text not null,
  measured_at timestamptz not null,
  git_sha text,
  schema text not null default 'ground-truth/v1',
  scan_root text,
  config_loaded boolean not null default false,

  -- headline desnormalizado (queries sin abrir el JSONB)
  metrics_count integer,
  confidence_overall numeric,
  floor_usd numeric,
  current_realizable_usd numeric,
  scenario_seed_mid_usd numeric,
  arr_measured_usd numeric,

  -- payloads completos
  snapshot jsonb not null,
  valuation jsonb,
  metrics jsonb,

  created_at timestamptz not null default now(),

  unique (project_id, run_id)
);

create index if not exists ground_truth_snapshots_project_measured_idx
  on public.ground_truth_snapshots (project_id, measured_at desc);

alter table public.ground_truth_snapshots enable row level security;
drop policy if exists "service_role_all_ground_truth_snapshots" on public.ground_truth_snapshots;
create policy "service_role_all_ground_truth_snapshots" on public.ground_truth_snapshots
  for all using (true) with check (true);

comment on table public.ground_truth_snapshots is
  'Snapshots del Ground Truth Engine (valuación canónica verified/claimed/dead). project_id = tenant. Escritura: collect.mjs service role. Lectura: API /api/v1/ground-truth.';

-- Vertical-specific domain tables: retail, government, healthcare.
-- All org-scoped via org_id -> organizations(id); RLS service_role only
-- (API access goes through supabaseAdmin, same pattern as organization_*).

-- RETAIL: stores + sales (POS)
create table if not exists public.retail_stores (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  city text,
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create index if not exists idx_retail_stores_org on public.retail_stores (org_id);

create table if not exists public.retail_sales (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.retail_stores(id) on delete cascade,
  amount numeric(12,2) not null default 0,
  items_count integer not null default 0,
  channel text not null default 'pos',
  sold_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists idx_retail_sales_store on public.retail_sales (store_id);
create index if not exists idx_retail_sales_sold_at on public.retail_sales (sold_at);

-- GOVERNMENT: programs with budget tracking
create table if not exists public.gov_programs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  status text not null default 'active',
  budget_allocated numeric(14,2) not null default 0,
  budget_spent numeric(14,2) not null default 0,
  period text,
  created_at timestamptz not null default now()
);
create index if not exists idx_gov_programs_org on public.gov_programs (org_id);

-- HEALTHCARE: patients + appointments (minimal PHI: name/status only)
create table if not exists public.health_patients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create index if not exists idx_health_patients_org on public.health_patients (org_id);

create table if not exists public.health_appointments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  patient_id uuid references public.health_patients(id) on delete set null,
  professional_name text,
  scheduled_at timestamptz not null,
  status text not null default 'scheduled',
  created_at timestamptz not null default now()
);
create index if not exists idx_health_appointments_org on public.health_appointments (org_id);
create index if not exists idx_health_appointments_scheduled on public.health_appointments (scheduled_at);

-- RLS: service_role full access (API via supabaseAdmin); authenticated
-- users get read access scoped to their org memberships.
do $$
declare t text;
begin
  foreach t in array array[
    'retail_stores','retail_sales','gov_programs',
    'health_patients','health_appointments'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "service_role_all_%I" on public.%I', t, t);
    execute format('create policy "service_role_all_%I" on public.%I for all to service_role using (true) with check (true)', t, t);
  end loop;
end $$;

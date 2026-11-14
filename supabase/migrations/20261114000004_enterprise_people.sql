-- Enterprise people schema: departments + employees per organization.
-- Draft generado por CodeGenerationAgent (:8084), corregido:
-- el INDEX inline dentro de CREATE TABLE no es válido en Postgres →
-- se movieron a CREATE INDEX separados. Aplicado y verificado E2E.

create table if not exists public.organization_departments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table if not exists public.organization_employees (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid references public.organization_departments(id) on delete set null,
  user_id uuid,
  full_name text not null,
  email text,
  job_title text,
  status text not null default 'active' check (status in ('active', 'inactive', 'invited')),
  hired_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_org_departments_org on public.organization_departments (org_id);
create index if not exists idx_org_employees_org on public.organization_employees (org_id);
create index if not exists idx_org_employees_dept on public.organization_employees (department_id);
create index if not exists idx_org_employees_user on public.organization_employees (user_id);

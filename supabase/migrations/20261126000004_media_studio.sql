-- Media Studio persistence (Video Studio vertical) — 2026-11-26
--
-- Hasta ahora las generaciones del Neural Media Studio vivían solo en el
-- estado del frontend: al recargar o cambiar de dispositivo se perdían.
-- Estas tablas dan biblioteca real: proyectos + assets con payload en
-- Supabase Storage (bucket privado `media-assets`, URLs firmadas).
--
-- Convenciones del repo: RLS habilitado con policy service_role (el backend
-- usa supabaseAdmin); el ownership lo enforcea la capa de rutas
-- (req.user.id), no policies de usuario final.

create table if not exists public.media_projects (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  organization_id uuid,
  name text not null,
  description text,
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.media_projects enable row level security;
drop policy if exists "service_role_all_media_projects" on public.media_projects;
create policy "service_role_all_media_projects" on public.media_projects
  for all to service_role using (true) with check (true);
create index if not exists media_projects_owner_idx on public.media_projects(owner_user_id);
create index if not exists media_projects_org_idx on public.media_projects(organization_id);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.media_projects(id) on delete set null,
  owner_user_id uuid not null,
  organization_id uuid,
  kind text not null check (kind in ('image','video','audio','thumbnail','other')),
  prompt text,
  provider text,
  status text not null default 'completed' check (status in ('pending','processing','completed','failed')),
  storage_bucket text not null default 'media-assets',
  storage_path text not null,
  mime_type text not null,
  size_bytes bigint,
  width integer,
  height integer,
  duration_seconds numeric,
  prompt_params jsonb not null default '{}'::jsonb,
  generation_meta jsonb not null default '{}'::jsonb,
  error text,
  created_at timestamptz not null default now()
);
alter table public.media_assets enable row level security;
drop policy if exists "service_role_all_media_assets" on public.media_assets;
create policy "service_role_all_media_assets" on public.media_assets
  for all to service_role using (true) with check (true);
create index if not exists media_assets_owner_idx on public.media_assets(owner_user_id);
create index if not exists media_assets_project_idx on public.media_assets(project_id);
create index if not exists media_assets_kind_idx on public.media_assets(kind);
create index if not exists media_assets_created_idx on public.media_assets(created_at desc);

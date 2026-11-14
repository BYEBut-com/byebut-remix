-- Schema faltante para child devices / enforcement / screen-time.
-- `child_devices` es una VISTA sobre `devices_unified`: las columnas nuevas
-- van en la tabla base y la vista se recrea para exponerlas.

alter table public.devices_unified
  add column if not exists is_active boolean not null default true,
  add column if not exists registered_at timestamptz not null default now(),
  add column if not exists registration_code text,
  add column if not exists enforcement_status text not null default 'active',
  add column if not exists last_enforcement_update timestamptz,
  add column if not exists heartbeat_interval_seconds integer not null default 60,
  add column if not exists last_heartbeat_at timestamptz;

create index if not exists devices_unified_registration_code_idx
  on public.devices_unified (registration_code)
  where registration_code is not null;

-- Recrear la vista exponiendo las columnas nuevas (mismas columnas base + nuevas al final)
create or replace view public.child_devices as
  select
    id,
    device_id,
    device_name,
    device_type,
    owner_id as parent_user_id,
    child_profile_id,
    organization_id,
    status,
    storage_mode,
    metadata,
    agent_version,
    os_info,
    hardware_info,
    last_heartbeat,
    created_at,
    updated_at,
    is_active,
    registered_at,
    registration_code,
    enforcement_status,
    last_enforcement_update,
    heartbeat_interval_seconds,
    last_heartbeat_at
  from public.devices_unified;

create table if not exists public.enforcement_rules (
  id uuid primary key default gen_random_uuid(),
  child_device_id uuid not null references public.devices_unified(id) on delete cascade,
  block_all boolean not null default false,
  allowed_domains text[] not null default '{}',
  blocked_domains text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists enforcement_rules_device_idx
  on public.enforcement_rules (child_device_id);

create table if not exists public.screen_time_sessions (
  id uuid primary key default gen_random_uuid(),
  child_device_id uuid not null references public.devices_unified(id) on delete cascade,
  start_time timestamptz not null,
  end_time timestamptz,
  duration_minutes integer,
  active_window text,
  app_name text,
  created_at timestamptz not null default now()
);

create index if not exists screen_time_sessions_device_idx
  on public.screen_time_sessions (child_device_id, start_time);

create table if not exists public.screen_time_daily_summary (
  id uuid primary key default gen_random_uuid(),
  child_device_id uuid not null references public.devices_unified(id) on delete cascade,
  date date not null,
  total_minutes integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (child_device_id, date)
);

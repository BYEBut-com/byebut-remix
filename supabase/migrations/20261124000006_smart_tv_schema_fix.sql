-- Smart TV / BEDS schema fix (2026-11-24)
--
-- Contexto (verificado contra prod 2026-11-24):
--  * public.smart_tv_devices es una VISTA sobre devices_unified
--    (WHERE device_type='tv'). devices_unified.owner_id es NOT NULL y el
--    CHECK one_owner lo exige -> NO se puede insertar una TV "en pairing"
--    sin dueño. Por eso el flujo correcto es:
--      init   -> smart_tv_pairing_sessions (sin owner, expira)
--      pair   -> INSERT en devices_unified (device_type='tv') + metadata.tv
--  * smart_tv_commands fue creada por inferencia SIN las columnas
--    command/payload que smartTvService.dispatchTvCommand escribe
--    -> POST /:id/command estaba roto (500).
--  * smart_tv_sessions no tiene dedup_key ni provenance de factor de
--    emisión (regla CARBON_DOMAIN: nada hardcodeado, todo trazable).
--
-- Migración 100% aditiva (add column if not exists / create table if not
-- exists). No toca datos existentes.

-- ── 1) Sesiones de pairing pre-vinculación ────────────────────────────────
create table if not exists public.smart_tv_pairing_sessions (
  id               uuid primary key default gen_random_uuid(),
  pairing_code     text not null unique,
  device_name      text not null default 'Smart TV',
  brand            text not null default 'Generic',
  os_type          text not null default 'WebPWA',
  model            text,
  ip_address       text,
  commercial_config jsonb not null default '{}'::jsonb,
  expires_at       timestamptz not null default (now() + interval '30 minutes'),
  claimed_at       timestamptz,
  claimed_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists smart_tv_pairing_sessions_code_idx
  on public.smart_tv_pairing_sessions (pairing_code) where claimed_at is null;
create index if not exists smart_tv_pairing_sessions_expires_idx
  on public.smart_tv_pairing_sessions (expires_at) where claimed_at is null;

alter table public.smart_tv_pairing_sessions enable row level security;
drop policy if exists "service_role_all_smart_tv_pairing_sessions" on public.smart_tv_pairing_sessions;
create policy "service_role_all_smart_tv_pairing_sessions" on public.smart_tv_pairing_sessions
  for all to service_role using (true) with check (true);

-- ── 2) Comandos: columnas que el service ya escribe/lee ───────────────────
alter table public.smart_tv_commands
  add column if not exists command text,
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists delivered_at timestamptz,
  add column if not exists result jsonb,
  add column if not exists requested_by uuid;
create index if not exists smart_tv_commands_pending_idx
  on public.smart_tv_commands (smart_tv_id, status) where status = 'pending';

-- ── 3) Sesiones: dedup idempotente + provenance de emisión + atribución ──
alter table public.smart_tv_sessions
  add column if not exists dedup_key text,
  add column if not exists user_id uuid,
  add column if not exists organization_id uuid,
  add column if not exists watts_baseline numeric,
  add column if not exists watts_actual numeric,
  add column if not exists emission_factor_kg_per_kwh numeric,
  add column if not exists emission_factor_source text,
  add column if not exists emission_factor_region text,
  add column if not exists methodology text not null default 'estimated',
  add column if not exists device_metadata jsonb not null default '{}'::jsonb;
create unique index if not exists smart_tv_sessions_dedup_key_idx
  on public.smart_tv_sessions (dedup_key) where dedup_key is not null;
create index if not exists smart_tv_sessions_tv_created_idx
  on public.smart_tv_sessions (smart_tv_id, created_at desc);
create index if not exists smart_tv_sessions_org_idx
  on public.smart_tv_sessions (organization_id, created_at desc) where organization_id is not null;

-- ── 4) commercial_config de devices_unified: nada que hacer ───────────────
-- Los campos TV-específicos (brand, os_type, pairing, commercial_config,
-- daily_limit_minutes, bedtime_*) viven en devices_unified.metadata->'tv'.
-- No se agregan columnas a la vista; el service los lee/escribe vía metadata.

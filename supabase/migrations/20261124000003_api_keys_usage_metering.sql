-- api_keys: metering + quotas mensuales para la Carbon API B2B.
--
-- Problema: /api/public/v1/* validaba la API key pero no medía uso ni
-- aplicaba límites vendibles (billing). Esta migración agrega contadores
-- de uso y un límite mensual opcional por key.
--
-- Semántica:
--   request_count        - total histórico de requests autenticados (billing/analytics)
--   requests_this_month  - requests en el ciclo mensual actual
--   usage_reset_at       - inicio del ciclo mensual vigente (día 1 UTC);
--                          el middleware resetea requests_this_month de forma
--                          lazy cuando usage_reset_at < primer día del mes actual
--   monthly_request_limit- tope mensual; NULL = ilimitado (comportamiento previo)
--   last_used_at         - ya existía; se mantiene como último request OK
--
-- Idempotente: CREATE TABLE IF NOT EXISTS cubre entornos donde api_keys
-- todavía no existe (p.ej. local 54322) y los ALTER ... IF NOT EXISTS son
-- no-op donde las columnas ya están.

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  key_hash text not null,
  organization_id uuid,
  name text,
  permissions text[],
  is_active boolean not null default true,
  expires_at timestamptz,
  last_used_at timestamptz,
  request_count bigint not null default 0,
  monthly_request_limit integer,
  requests_this_month integer not null default 0,
  usage_reset_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.api_keys
  add column if not exists request_count bigint not null default 0;

alter table public.api_keys
  add column if not exists last_used_at timestamptz;

alter table public.api_keys
  add column if not exists monthly_request_limit integer;

alter table public.api_keys
  add column if not exists requests_this_month integer not null default 0;

alter table public.api_keys
  add column if not exists usage_reset_at timestamptz;

-- Backfill: keys existentes arrancan su ciclo mensual en el mes actual.
update public.api_keys
set usage_reset_at = date_trunc('month', now() at time zone 'utc')
where usage_reset_at is null;

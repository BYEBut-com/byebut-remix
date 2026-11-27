-- carbon_provider_credentials — split del dual-purpose de carbon_credentials
-- (gap #7 de docs/CARBON_DOMAIN.md, iteración 2026-11-26).
--
-- Problema: carbon_credentials nació para credenciales de providers externos
-- (provider/api_key_encrypted/api_secret_encrypted) y después se le colgaron
-- columnas de balance de créditos → una tabla con dos significados.
--
-- Solución:
--   1) Nueva tabla carbon_provider_credentials: credenciales de registry
--      (Verra, Gold Standard, ClimateTrade, Puro.earth) POR ORGANIZACIÓN,
--      cifradas AES-256-GCM por la app (nunca plaintext en DB).
--   2) Drop de las columnas legacy de carbon_credentials SOLO si están
--      todas vacías (nadie escribió providers reales todavía — las keys de
--      registry hoy salen de env vars). Si hubiera datos, se conservan.

create table if not exists public.carbon_provider_credentials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  provider text not null check (provider in ('verra','gold_standard','climatetrade','puro_earth','other')),
  label text not null default 'default',
  api_key_encrypted text not null,
  api_secret_encrypted text,
  status text not null default 'active' check (status in ('active','revoked')),
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider, label)
);
alter table public.carbon_provider_credentials enable row level security;
drop policy if exists "service_role_all_carbon_provider_credentials" on public.carbon_provider_credentials;
create policy "service_role_all_carbon_provider_credentials" on public.carbon_provider_credentials
  for all to service_role using (true) with check (true);
create index if not exists carbon_provider_credentials_org_idx
  on public.carbon_provider_credentials(organization_id);

-- Drop condicional de las columnas legacy: solo si NINGUNA fila las usa.
do $$
declare
  col text;
  has_provider_data boolean := false;
  cols_present text[] := '{}';
begin
  if to_regclass('public.carbon_credentials') is null then
    return;
  end if;

  -- Detectar qué columnas legacy existen y si alguna tiene datos.
  foreach col in array array['provider','api_key_encrypted','api_secret_encrypted'] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name='carbon_credentials' and column_name=col
    ) then
      cols_present := cols_present || col;
      execute format(
        'select exists (select 1 from public.carbon_credentials where %I is not null)', col
      ) into has_provider_data;
      if has_provider_data then
        -- Hay datos de provider reales: conservar TODAS las columnas legacy.
        return;
      end if;
    end if;
  end loop;

  if array_length(cols_present, 1) is null then
    return;
  end if;

  -- Ninguna columna legacy tiene datos → drop seguro.
  foreach col in array cols_present loop
    execute format('alter table public.carbon_credentials drop column %I', col);
  end loop;
end $$;

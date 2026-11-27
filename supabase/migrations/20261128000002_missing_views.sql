-- Vistas de devices faltantes en migraciones (2026-11-28)
-- Dominio: residuales del audit P0 (AUDIT_SQUAD_2026-11-27 item 19) —
-- `devices` y `smart_tv_devices` existen en prod como VISTAS pero su DDL
-- nunca fue versionado en supabase/migrations/ (quedó en un backup).
--
-- FUENTES DE LA DEFINICIÓN (en orden de confianza):
--   1) backups/phase3-consolidation-2026-11-13/supabase/migrations/
--      .temp_migration_backup/20260901000002_fix_security_definer_views.sql
--      — recreó las 3 vistas device con security_invoker=true el 2026-09-01.
--   2) server/routes/publicApi.ts:274-278 — comentario "verificado contra
--      catálogo prod 2026-11-27" que lista las columnas exactas de `devices`.
--   3) server/services/smartTvService.ts — consume id, device_id, device_name,
--      user_id/owner_id, organization_id, status, metadata, last_heartbeat,
--      created_at; consistente con la def del backup.
--   4) docs/STATE.md:470 — "definiciones verificadas en catálogo pgdelta".
--
-- ⚠️ SUPOSICIONES QUE REQUIEREN VERIFICACIÓN HUMANA contra prod:
--   Antes de aplicar, correr en prod:
--     select viewname, pg_get_viewdef('public.'||viewname::regclass, true)
--     from pg_views where schemaname='public'
--           and viewname in ('devices','smart_tv_devices');
--   * Si la vista de prod tiene columnas EXTRA al final, CREATE OR REPLACE
--     VIEW falla (Postgres no permite quitar/renombrar columnas) → en ese
--     caso NO aplicar a ciegas: actualizar esta migración con la def real.
--   * Si prod tiene columnas con OTRO orden o aliases distintos, gana prod.
--
-- child_devices NO se toca acá: su definición canónica ya está versionada
-- (20261114000002 + fix security_invoker en 20261114082945, que es la última
-- y expone las columnas de enforcement). Recrearla acá arriesga pisar drift.
--
-- HAZARD DE FRESH-INSTALL documentado y mitigado abajo: ghost_tables_restore
-- (20261124000000) hace `create table if not exists devices/child_devices/
-- smart_tv_devices` con un esquema DISTINTO (devices con owner_user_id,
-- device_fingerprint, CHECK device_type android/ios/...). En prod esas
-- sentencias son no-op porque ya existen las vistas; en un deploy fresco
-- (sin vistas previas) ghost restore CREA TABLAS fantasma y esta migración
-- fallaría al crear la vista. El bloque DO de la sección 0 dropea esas
-- tablas fantasma SOLO si están vacías; si tienen datos, aborta con
-- EXCEPTION para revisión manual (nunca borra datos silenciosamente).

-- ============================================================================
-- 0) Guard: eliminar tablas fantasma de ghost_tables_restore en fresh-install
-- ============================================================================
-- En prod estos objetos son relkind='v' (vistas) → el loop no hace nada.
-- En fresh-install son relkind='r' (tablas vacías del ghost schema) → drop.
do $$
declare
  rel record;
  row_count bigint;
begin
  for rel in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('devices', 'child_devices', 'smart_tv_devices')
      and c.relkind in ('r', 'p')  -- tabla o tabla particionada (NO vista)
  loop
    execute format('select count(*) from public.%I', rel.relname) into row_count;
    if row_count > 0 then
      raise exception
        'missing_views: public.% existe como TABLA con % filas (no es la vista canónica). Revisar pg_get_viewdef / origen de datos antes de continuar.',
        rel.relname, row_count;
    end if;
    execute format('drop table public.%I cascade', rel.relname);
    raise notice 'missing_views: droppeada tabla fantasma public.% (vacía) — se recrea como vista canónica', rel.relname;
  end loop;
end
$$;

-- ============================================================================
-- 1) public.devices — vista legacy del contrato público B2B
-- ============================================================================
-- Shape verificado (publicApi.ts + backup 20260901000002):
--   name      = devices_unified.device_name
--   platform  = devices_unified.device_type  (CHECK: laptop|tv|tablet|phone|other)
--   user_id   = devices_unified.owner_id     (owner_id es la fuente canónica;
--              trigger sync_devices_unified_owner mantiene user_id=owner_id)
-- Read-only: los INSERT/UPDATE van a devices_unified (publicApi.ts:470).
create or replace view public.devices
with (security_invoker = true) as
select
  id,
  device_id,
  device_name as name,
  device_type as platform,
  owner_id as user_id,
  organization_id,
  status,
  storage_mode,
  metadata,
  agent_version,
  os_info,
  hardware_info,
  last_heartbeat,
  created_at,
  updated_at
from public.devices_unified;

comment on view public.devices is
  'Vista read-only (security_invoker) sobre devices_unified con aliases del contrato público B2B (name/platform/user_id). Definición canónica versionada 2026-11-28; antes solo existía en prod. Verificar contra pg_get_viewdef si prod difiere.';

-- ============================================================================
-- 2) public.smart_tv_devices — vista BEDS-2026 (device_type='tv')
-- ============================================================================
-- Consumidores: smartTvService.resolveDeviceRow (or-filter id/device_id),
-- getUserSmartTvs (eq user_id), getOrgFleet (eq organization_id), mapTvRow.
-- Los campos TV-específicos (brand, os_type, daily_limit, bedtime,
-- commercial_config) NO son columnas: viven en devices_unified.metadata->'tv'
-- (decisión documentada en 20261124000006_smart_tv_schema_fix.sql §4).
-- Read-only: pairing escribe devices_unified + smart_tv_pairing_sessions.
create or replace view public.smart_tv_devices
with (security_invoker = true) as
select
  id,
  device_id,
  device_name,
  device_type,
  owner_id as user_id,
  organization_id,
  status,
  storage_mode,
  metadata,
  agent_version,
  os_info,
  hardware_info,
  last_heartbeat,
  created_at,
  updated_at
from public.devices_unified
where device_type = 'tv';

comment on view public.smart_tv_devices is
  'Vista read-only (security_invoker) sobre devices_unified filtrada a device_type=''tv'' para BEDS-2026 / Smart TV fleet. Definición canónica versionada 2026-11-28; antes solo existía en prod.';

-- ============================================================================
-- 3) Verificación post-migración (correr manualmente, no es DDL)
-- ============================================================================
-- SELECT c.relname, c.relkind
-- FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
-- WHERE n.nspname = 'public'
--   AND c.relname IN ('devices','child_devices','smart_tv_devices')
-- ORDER BY c.relname;
-- -- esperado: devices='v', child_devices='v', smart_tv_devices='v'
--
-- SELECT viewname, pg_get_viewdef(('public.'||viewname)::regclass, true) AS def
-- FROM pg_views
-- WHERE schemaname='public'
--   AND viewname IN ('devices','smart_tv_devices')
-- ORDER BY viewname;
-- -- comparar def con el SELECT de arriba; si prod tenía columnas extra,
-- -- este CREATE OR REPLACE ya habría fallado (ver header).
--
-- Smoke test funcional (service_role):
--   select * from public.devices limit 1;
--   select * from public.smart_tv_devices limit 1;
--   select id, device_id, name, platform, user_id, organization_id
--   from public.devices where organization_id = '<org-uuid>' limit 5;

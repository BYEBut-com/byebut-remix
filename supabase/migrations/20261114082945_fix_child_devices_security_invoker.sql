-- Fix: public.child_devices vista creada sin security_invoker.
--
-- Regresión: la vista fue fixeada el 2026-09-01 (comentario en remoto:
-- "SECURITY INVOKER ... Fixed 2026-09-01 to remove SECURITY DEFINER") pero la
-- migración 20261114000002_child_devices_enforcement.sql la recreó con
-- `create or replace view` SIN la opción, volviendo a SECURITY DEFINER por
-- default de Postgres → el lint 0010_security_definer_view la flagueó y,
-- peor, un anon/authenticated vía Data API podía leer TODAS las filas de
-- devices_unified ignorando RLS.
--
-- Las vistas hermanas public.devices y public.smart_tv_devices YA tienen
-- security_invoker=true en remoto (verificado via db dump 2026-11-14) —
-- esta migración solo corrige child_devices, que es la que quedó atrás.
--
-- Impacto: service_role (backend Express) bypassa RLS igual → cero cambio
-- de comportamiento server-side. anon/authenticated ahora respetan las
-- políticas RLS de devices_unified (aislamiento por owner/child/org).

create or replace view public.child_devices
with (security_invoker = true) as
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

comment on view public.child_devices is
  'Legacy compatibility view over devices_unified for parental control features. SECURITY INVOKER: respects RLS policies of querying user. Re-fixed 2026-11-14 (regression from 20261114000002).';

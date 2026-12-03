-- Fix: 3 vistas en public definidas con semántica SECURITY DEFINER
-- (default de Postgres: la vista corre con los permisos del owner y
-- bypasea RLS del usuario que consulta). El lint 0010_security_definer_view
-- las flagueó el 2026-12-03:
--   public.content_categories  (vista sobre categories, ver 20261122000001)
--   public.content_tags        (vista sobre tags,      ver 20261122000001)
--   public.uptime_daily        (rollup de uptime_checks, ver 20261123000001
--                               + 20261125000004)
--
-- Impacto verificado contra código:
--   - content_categories/content_tags solo se leen desde
--     server/routes/content.ts con supabaseAdmin (service_role).
--   - uptime_daily no tiene consumidores en código (server/routes/uptime.ts
--     computa el rollup en JS sobre uptime_checks con supabaseAdmin).
--   service_role bypassa RLS igual → cero cambio server-side.
--   anon/authenticated vía Data API ahora respetan las políticas RLS de las
--   tablas base (categories/tags/uptime_checks solo tienen policy
--   service_role → ven 0 filas en vez de todo).
--
-- Misma cura que 20261114082945_fix_child_devices_security_invoker.sql.

create or replace view public.content_categories
with (security_invoker = true) as
  select * from public.categories;

comment on view public.content_categories is
  'Compat view over categories for CMS endpoints. SECURITY INVOKER: respects RLS of querying user. Fixed 2026-12-03 (lint 0010).';

create or replace view public.content_tags
with (security_invoker = true) as
  select * from public.tags;

comment on view public.content_tags is
  'Compat view over tags for CMS endpoints. SECURITY INVOKER: respects RLS of querying user. Fixed 2026-12-03 (lint 0010).';

-- Definición vigente = la de 20261125000004 (status 'asleep' fuera del
-- denominador de uptime_pct).
create or replace view public.uptime_daily
with (security_invoker = true) as
select
  service_name,
  date_trunc('day', checked_at) as day,
  count(*) filter (where status = 'up') as checks_up,
  count(*) filter (where status = 'down' or status = 'degraded') as checks_down,
  count(*) filter (where status = 'asleep') as checks_asleep,
  count(*) as checks_total,
  round(
    100.0 * count(*) filter (where status = 'up')
      / nullif(count(*) filter (where status <> 'asleep'), 0),
    3
  ) as uptime_pct,
  max(latency_ms) as max_latency_ms,
  avg(latency_ms)::integer as avg_latency_ms
from public.uptime_checks
group by service_name, date_trunc('day', checked_at);

comment on view public.uptime_daily is
  'Daily uptime rollup per service (asleep excluded from denominator). SECURITY INVOKER: respects RLS of querying user. Fixed 2026-12-03 (lint 0010).';

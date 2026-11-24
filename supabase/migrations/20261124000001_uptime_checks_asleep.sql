-- Migration: uptime_checks acepta status 'asleep' (2026-11-24)
-- UptimeSentryAgent reporta 'asleep' para servicios dormidos por el
-- Power Governor — dormir no es una falla. uptime_pct excluye los
-- checks asleep del denominador (disponibilidad mientras está despierto).

alter table public.uptime_checks
  drop constraint if exists uptime_checks_status_check;

alter table public.uptime_checks
  add constraint uptime_checks_status_check
  check (status in ('up', 'down', 'degraded', 'asleep'));

-- Vista diaria: asleep se reporta aparte, no cuenta como down.
create or replace view public.uptime_daily as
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

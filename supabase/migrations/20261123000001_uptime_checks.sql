-- Migration: Proof-of-Uptime — checks de disponibilidad firmados (2026-11-23)
-- Los escribe UptimeSentryAgent (rust-autonomous-sidecar :8084) vía Express
-- /api/v1/internal/uptime/checks. Los lee GET /api/v1/status (público).
-- Cada check lleva firma Ed25519 + hash del checkpoint anterior (hash-chain).

create table if not exists public.uptime_checks (
  id uuid primary key default gen_random_uuid(),
  service_name text not null,
  status text not null check (status in ('up', 'down', 'degraded')),
  latency_ms integer,
  http_status integer,
  error text,
  checked_at timestamptz not null default now(),
  checked_at_ms bigint,
  signature text,
  prev_hash text,
  checkpoint_hash text
);

create index if not exists uptime_checks_service_time_idx
  on public.uptime_checks (service_name, checked_at desc);
create index if not exists uptime_checks_time_idx
  on public.uptime_checks (checked_at desc);

alter table public.uptime_checks enable row level security;
drop policy if exists "service_role_all_uptime_checks" on public.uptime_checks;
create policy "service_role_all_uptime_checks" on public.uptime_checks
  for all to service_role using (true) with check (true);

-- Vista de rollup diario (uptime % por servicio por día) — se puede
-- materializar después; por ahora es una vista calculada on-the-fly.
create or replace view public.uptime_daily as
select
  service_name,
  date_trunc('day', checked_at) as day,
  count(*) filter (where status = 'up') as checks_up,
  count(*) filter (where status <> 'up') as checks_down,
  count(*) as checks_total,
  round(
    100.0 * count(*) filter (where status = 'up') / nullif(count(*), 0),
    3
  ) as uptime_pct,
  max(latency_ms) as max_latency_ms,
  avg(latency_ms)::integer as avg_latency_ms
from public.uptime_checks
group by service_name, date_trunc('day', checked_at);

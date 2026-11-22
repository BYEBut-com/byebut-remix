-- Migration: FactCheck bot (WhatsApp/Telegram) — cuota diaria + funnel (2026-11-23)
-- Lo escribe server/services/factcheckBot (Express :3002). El remitente se
-- guarda SOLO como hash sha256 (nunca teléfono/username plano).
-- usage: cuota gratis diaria por canal+sender. events: funnel de conversión
-- (mensajes, verificaciones, veredictos, clicks de upsell) para decidir si
-- vale la pena billing por chat en fase 2.

create table if not exists public.factcheck_bot_usage (
  channel text not null check (channel in ('whatsapp', 'telegram')),
  sender_hash text not null,
  day date not null,
  checks_used integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (channel, sender_hash, day)
);

create index if not exists factcheck_bot_usage_day_idx
  on public.factcheck_bot_usage (day);

create table if not exists public.factcheck_bot_events (
  id bigint generated always as identity primary key,
  channel text not null check (channel in ('whatsapp', 'telegram')),
  sender_hash text,
  kind text not null check (kind in ('message', 'verify', 'upsell', 'error', 'command')),
  verdict text,
  claim_count integer,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists factcheck_bot_events_created_idx
  on public.factcheck_bot_events (created_at desc);
create index if not exists factcheck_bot_events_kind_idx
  on public.factcheck_bot_events (kind, created_at desc);

alter table public.factcheck_bot_usage enable row level security;
alter table public.factcheck_bot_events enable row level security;

drop policy if exists "service_role_all_factcheck_bot_usage" on public.factcheck_bot_usage;
create policy "service_role_all_factcheck_bot_usage" on public.factcheck_bot_usage
  for all to service_role using (true) with check (true);

drop policy if exists "service_role_all_factcheck_bot_events" on public.factcheck_bot_events;
create policy "service_role_all_factcheck_bot_events" on public.factcheck_bot_events
  for all to service_role using (true) with check (true);

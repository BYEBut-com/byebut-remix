-- Juego responsable: límites y auto-exclusión por usuario (casino vertical).
-- User-scoped (no org): los límites de juego responsable son personales.

create table if not exists public.casino_responsible_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deposit_limit_daily_uyu numeric(14,2),
  deposit_limit_weekly_uyu numeric(14,2),
  loss_limit_daily_uyu numeric(14,2),
  session_limit_minutes integer,
  reality_check_minutes integer,
  self_excluded_until timestamptz,
  cool_off_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint casino_responsible_limits_user_key unique (user_id),
  constraint casino_responsible_limits_amounts_positive check (
    (deposit_limit_daily_uyu is null or deposit_limit_daily_uyu > 0) and
    (deposit_limit_weekly_uyu is null or deposit_limit_weekly_uyu > 0) and
    (loss_limit_daily_uyu is null or loss_limit_daily_uyu > 0)
  ),
  constraint casino_responsible_limits_minutes_positive check (
    (session_limit_minutes is null or session_limit_minutes > 0) and
    (reality_check_minutes is null or reality_check_minutes > 0)
  )
);

create index if not exists casino_responsible_limits_user_idx
  on public.casino_responsible_limits (user_id);

alter table public.casino_responsible_limits enable row level security;

-- El usuario solo ve y edita su propia fila. El backend usa service_role
-- (bypassa RLS) para upserts — el RLS cubre acceso directo vía PostgREST.
drop policy if exists casino_responsible_limits_select_own on public.casino_responsible_limits;
create policy casino_responsible_limits_select_own
  on public.casino_responsible_limits for select
  using (auth.uid() = user_id);

drop policy if exists casino_responsible_limits_insert_own on public.casino_responsible_limits;
create policy casino_responsible_limits_insert_own
  on public.casino_responsible_limits for insert
  with check (auth.uid() = user_id);

drop policy if exists casino_responsible_limits_update_own on public.casino_responsible_limits;
create policy casino_responsible_limits_update_own
  on public.casino_responsible_limits for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

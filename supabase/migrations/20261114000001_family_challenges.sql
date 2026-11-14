-- Family challenges: tabla real para /api/v1/dashboard/challenges
-- El backend (server/routes/dashboard/challenges.ts) ya la consume; faltaba el schema.

create table if not exists public.family_challenges (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  challenge_type text not null check (challenge_type in ('daily','weekly','monthly','special_event')),
  challenge_name text not null,
  challenge_description text,
  goal_type text not null check (goal_type in ('screen_time_reduction','co2_saved','device_usage','app_blocking')),
  goal_target jsonb not null default '{}'::jsonb,
  reward_eco_points integer not null default 0,
  status text not null default 'active' check (status in ('active','completed','expired','cancelled')),
  progress jsonb not null default '{}'::jsonb,
  participants uuid[] not null default '{}',
  start_date timestamptz not null,
  end_date timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists family_challenges_account_status_idx
  on public.family_challenges (account_id, status);

alter table public.family_challenges enable row level security;

-- Lectura para miembros activos de la cuenta (el API usa service role, esto cubre acceso directo)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'family_challenges' and policyname = 'family_challenges_member_read'
  ) then
    create policy family_challenges_member_read on public.family_challenges
      for select to authenticated
      using (
        exists (
          select 1 from public.account_members am
          where am.account_id = family_challenges.account_id
            and am.user_id = auth.uid()
            and am.status = 'active'
        )
      );
  end if;
end $$;

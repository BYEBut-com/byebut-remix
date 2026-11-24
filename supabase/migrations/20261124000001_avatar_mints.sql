-- avatar_mints: registro de acuñación (mint) de avatares forjados por seed.
-- Contrato: docs/AVATAR_MINT_CONTRACT_2026-11-24.md
-- spec_hash = SHA-256 del ForgeSpec canónico → ID del mint + idempotencia.

create table if not exists public.avatar_mints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  spec jsonb not null,
  spec_hash text not null,
  name text not null,
  status text not null default 'registered'
    check (status in ('registered', 'minted', 'failed')),
  chain text,
  contract text,
  token_id text,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, spec_hash)
);

create index if not exists avatar_mints_user_idx
  on public.avatar_mints (user_id);
create index if not exists avatar_mints_hash_idx
  on public.avatar_mints (spec_hash);

alter table public.avatar_mints enable row level security;

-- Owner-only: cada usuario ve y registra solo sus propios mints.
create policy avatar_mints_owner_select
  on public.avatar_mints for select to authenticated
  using (auth.uid() = user_id);

create policy avatar_mints_owner_insert
  on public.avatar_mints for insert to authenticated
  with check (auth.uid() = user_id);

create policy avatar_mints_owner_update
  on public.avatar_mints for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

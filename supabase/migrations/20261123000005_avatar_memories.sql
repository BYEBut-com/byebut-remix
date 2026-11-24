-- avatar_memories: memoria del Avatar3D sincronizada por usuario.
-- v1 era solo localStorage; con sesión Supabase el avatar recuerda
-- entre dispositivos. RLS: cada usuario solo ve/edita lo suyo.
create table if not exists public.avatar_memories (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.avatar_memories enable row level security;

drop policy if exists "avatar_memories_owner" on public.avatar_memories;
create policy "avatar_memories_owner" on public.avatar_memories
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

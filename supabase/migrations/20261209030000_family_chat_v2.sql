-- Chat familiar: conversaciones y mensajes persistidos por usuario.
-- Mismo modelo que family_calendar/family_agreements: owner_user_id = auth.uid()
-- (la cuenta del padre/madre agrupa a los hijos vía participant_child_ids).

create table if not exists public.family_chat_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  conversation_name text not null default 'Chat familiar',
  conversation_type text not null default 'family'
    check (conversation_type in ('one_to_one', 'group', 'family', 'parent_child')),
  participant_child_ids uuid[] not null default '{}',
  participant_user_ids uuid[] not null default '{}',
  is_pinned boolean not null default false,
  last_message_at timestamptz,
  last_message_preview text,
  -- marcas de lectura por usuario: { "<user_id>": "<iso8601>" }
  read_marks jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists family_chat_conversations_owner_idx
  on public.family_chat_conversations (owner_user_id, last_message_at desc nulls last);

create table if not exists public.family_chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null
    references public.family_chat_conversations(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  sender_user_id uuid references auth.users(id) on delete set null,
  sender_child_id uuid,
  content text not null check (char_length(content) between 1 and 4000),
  message_type text not null default 'text'
    check (message_type in ('text', 'image', 'voice', 'file', 'location', 'system', 'reaction')),
  attachments jsonb not null default '[]',
  is_edited boolean not null default false,
  reply_to_message_id uuid references public.family_chat_messages(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists family_chat_messages_conv_idx
  on public.family_chat_messages (conversation_id, created_at);
create index if not exists family_chat_messages_owner_idx
  on public.family_chat_messages (owner_user_id);

alter table public.family_chat_conversations enable row level security;
alter table public.family_chat_messages enable row level security;

drop policy if exists family_chat_conversations_owner_all on public.family_chat_conversations;
create policy family_chat_conversations_owner_all
  on public.family_chat_conversations for all
  using (auth.uid() = owner_user_id)
  with check (auth.uid() = owner_user_id);

drop policy if exists family_chat_messages_owner_all on public.family_chat_messages;
create policy family_chat_messages_owner_all
  on public.family_chat_messages for all
  using (auth.uid() = owner_user_id)
  with check (auth.uid() = owner_user_id);

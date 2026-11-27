-- Leads capturados desde la landing (contact page, newsletter, CRM fallback).
-- Persistencia server-side del funnel de conversión — antes el frontend
-- posteaba a /api/leads que no existía y el 100% de los leads se perdía.

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  company text,
  role text,
  segment text not null default 'corporate',
  source text,
  interests text[] not null default '{}',
  demo_features text[] not null default '{}',
  message text,
  attribution jsonb,
  status text not null default 'new'
    check (status in ('new', 'contacted', 'qualified', 'converted', 'lost')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Dedupe blando: un lead por email+segment+source (re-envíos actualizan).
create unique index if not exists leads_dedupe_idx
  on public.leads (lower(email), segment, coalesce(source, ''));

create index if not exists leads_email_idx on public.leads (lower(email));
create index if not exists leads_status_idx on public.leads (status);
create index if not exists leads_created_at_idx on public.leads (created_at desc);

alter table public.leads enable row level security;
-- Sin policies públicas: solo el backend (service role / pool directo) lee y escribe.

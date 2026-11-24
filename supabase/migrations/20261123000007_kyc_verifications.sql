-- KYC/KYB verifications: persistencia real de submissions.
-- Antes vivía en un Map en memoria (server/routes/kyc.ts) → se perdía en
-- cada restart y el setTimeout auto-aprobaba sin revisor humano.
create table if not exists public.kyc_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  tier integer not null,
  status text not null default 'in_review',
  payload jsonb,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kyc_verifications_status_idx
  on public.kyc_verifications (status);

alter table public.kyc_verifications enable row level security;
drop policy if exists "service_role_all_kyc_verifications" on public.kyc_verifications;
create policy "service_role_all_kyc_verifications" on public.kyc_verifications
  for all to service_role using (true) with check (true);

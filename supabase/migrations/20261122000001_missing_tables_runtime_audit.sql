-- Migration: cierre de schema drift detectado por auditoría runtime (2026-11-22)
-- Tablas referenciadas por routes/services que no existían en Supabase remoto.
-- Schema inferido del código (select/insert/update) + lectura directa de rutas.
-- Aplicada y verificada: endpoints pasaron de 400/500 MISSING-TABLE a 200.

create table if not exists public.permission_requests (
  id uuid primary key default gen_random_uuid(),
  family_id uuid,
  status text,
  expires_at timestamptz,
  responded_by text,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.permission_requests enable row level security;
drop policy if exists "service_role_all_permission_requests" on public.permission_requests;
create policy "service_role_all_permission_requests" on public.permission_requests for all to service_role using (true) with check (true);

create table if not exists public.special_modes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid,
  parent_user_id uuid,
  mode_config jsonb,
  is_active boolean,
  created_at timestamptz not null default now()
);

alter table public.special_modes enable row level security;
drop policy if exists "service_role_all_special_modes" on public.special_modes;
create policy "service_role_all_special_modes" on public.special_modes for all to service_role using (true) with check (true);

create table if not exists public.family_calendar (
  id uuid primary key default gen_random_uuid(),
  family_id uuid,
  parent_user_id uuid,
  is_all_day boolean,
  participant_child_ids jsonb,
  special_rules jsonb,
  created_at timestamptz not null default now()
);

alter table public.family_calendar enable row level security;
drop policy if exists "service_role_all_family_calendar" on public.family_calendar;
create policy "service_role_all_family_calendar" on public.family_calendar for all to service_role using (true) with check (true);

create table if not exists public.family_agreements (
  id uuid primary key default gen_random_uuid(),
  family_id uuid,
  parent_user_id uuid,
  terms jsonb,
  created_at timestamptz not null default now()
);

alter table public.family_agreements enable row level security;
drop policy if exists "service_role_all_family_agreements" on public.family_agreements;
create policy "service_role_all_family_agreements" on public.family_agreements for all to service_role using (true) with check (true);

create table if not exists public.user_consents (
  id uuid primary key default gen_random_uuid(),
  document_version text,
  accepted_at timestamptz,
  user_id uuid,
  consent_type text,
  ip_address text,
  user_agent text,
  additional_metadata jsonb,
  is_active boolean,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.user_consents enable row level security;
drop policy if exists "service_role_all_user_consents" on public.user_consents;
create policy "service_role_all_user_consents" on public.user_consents for all to service_role using (true) with check (true);

create table if not exists public.community_groups (
  id uuid primary key default gen_random_uuid(),
  type text,
  max_members integer,
  member_count integer,
  created_by text,
  created_at timestamptz not null default now()
);

alter table public.community_groups enable row level security;
drop policy if exists "service_role_all_community_groups" on public.community_groups;
create policy "service_role_all_community_groups" on public.community_groups for all to service_role using (true) with check (true);

create table if not exists public.community_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  group_id uuid,
  role text,
  created_at timestamptz not null default now()
);

alter table public.community_members enable row level security;
drop policy if exists "service_role_all_community_members" on public.community_members;
create policy "service_role_all_community_members" on public.community_members for all to service_role using (true) with check (true);

create table if not exists public.community_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid,
  author_id uuid,
  created_at timestamptz not null default now()
);

alter table public.community_messages enable row level security;
drop policy if exists "service_role_all_community_messages" on public.community_messages;
create policy "service_role_all_community_messages" on public.community_messages for all to service_role using (true) with check (true);

create table if not exists public.carbon_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  type text,
  amount numeric,
  source text,
  verification_data jsonb,
  status text,
  co2_avoided_kg numeric,
  device_name text,
  hours_avoided numeric,
  energy_saved_kwh numeric,
  simulated_at timestamptz,
  reported_date timestamptz,
  created_at timestamptz not null default now()
);

alter table public.carbon_transactions enable row level security;
drop policy if exists "service_role_all_carbon_transactions" on public.carbon_transactions;
create policy "service_role_all_carbon_transactions" on public.carbon_transactions for all to service_role using (true) with check (true);

create table if not exists public.analytics_reports (
  id uuid primary key default gen_random_uuid(),
  description text,
  report_config jsonb,
  last_generated_at timestamptz,
  report_data jsonb,
  schedule_enabled boolean,
  schedule_config jsonb,
  updated_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.analytics_reports enable row level security;
drop policy if exists "service_role_all_analytics_reports" on public.analytics_reports;
create policy "service_role_all_analytics_reports" on public.analytics_reports for all to service_role using (true) with check (true);

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  view_count numeric,
  published boolean,
  published_at timestamptz,
  author_id uuid,
  created_at timestamptz not null default now()
);

alter table public.blog_posts enable row level security;
drop policy if exists "service_role_all_blog_posts" on public.blog_posts;
create policy "service_role_all_blog_posts" on public.blog_posts for all to service_role using (true) with check (true);

create table if not exists public.pdf_guides (
  id uuid primary key default gen_random_uuid(),
  published boolean,
  download_count numeric,
  created_at timestamptz not null default now()
);

alter table public.pdf_guides enable row level security;
drop policy if exists "service_role_all_pdf_guides" on public.pdf_guides;
create policy "service_role_all_pdf_guides" on public.pdf_guides for all to service_role using (true) with check (true);

create table if not exists public.content_categories (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.content_categories enable row level security;
drop policy if exists "service_role_all_content_categories" on public.content_categories;
create policy "service_role_all_content_categories" on public.content_categories for all to service_role using (true) with check (true);

create table if not exists public.content_tags (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.content_tags enable row level security;
drop policy if exists "service_role_all_content_tags" on public.content_tags;
create policy "service_role_all_content_tags" on public.content_tags for all to service_role using (true) with check (true);

create table if not exists public.webhook_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  payload jsonb,
  created_at timestamptz
);

alter table public.webhook_logs enable row level security;
drop policy if exists "service_role_all_webhook_logs" on public.webhook_logs;
create policy "service_role_all_webhook_logs" on public.webhook_logs for all to service_role using (true) with check (true);

create table if not exists public.curfew_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  device_id uuid,
  day_of_week text,
  start_time time,
  end_time time,
  timezone text,
  is_active boolean,
  created_at timestamptz not null default now()
);

alter table public.curfew_rules enable row level security;
drop policy if exists "service_role_all_curfew_rules" on public.curfew_rules;
create policy "service_role_all_curfew_rules" on public.curfew_rules for all to service_role using (true) with check (true);

create table if not exists public.curfew_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  device_id uuid,
  expires_at timestamptz,
  is_active boolean,
  created_at timestamptz not null default now()
);

alter table public.curfew_overrides enable row level security;
drop policy if exists "service_role_all_curfew_overrides" on public.curfew_overrides;
create policy "service_role_all_curfew_overrides" on public.curfew_overrides for all to service_role using (true) with check (true);

create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  device_id uuid,
  start_time time,
  end_time time,
  is_active boolean,
  created_at timestamptz not null default now()
);

alter table public.schedules enable row level security;
drop policy if exists "service_role_all_schedules" on public.schedules;
create policy "service_role_all_schedules" on public.schedules for all to service_role using (true) with check (true);

create table if not exists public.device_usage (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.device_usage enable row level security;
drop policy if exists "service_role_all_device_usage" on public.device_usage;
create policy "service_role_all_device_usage" on public.device_usage for all to service_role using (true) with check (true);

create table if not exists public.white_label_configs (
  id uuid primary key default gen_random_uuid(),
  features jsonb,
  is_active boolean,
  updated_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.white_label_configs enable row level security;
drop policy if exists "service_role_all_white_label_configs" on public.white_label_configs;
create policy "service_role_all_white_label_configs" on public.white_label_configs for all to service_role using (true) with check (true);

create table if not exists public.eco_points_transactions (
  id uuid primary key default gen_random_uuid(),
  balance_after numeric,
  member_id uuid,
  transaction_type text,
  amount numeric,
  description text,
  created_at timestamptz,
  points_delta numeric,
  reference_type text
);

alter table public.eco_points_transactions enable row level security;
drop policy if exists "service_role_all_eco_points_transactions" on public.eco_points_transactions;
create policy "service_role_all_eco_points_transactions" on public.eco_points_transactions for all to service_role using (true) with check (true);

create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  language text,
  notifications jsonb,
  updated_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;
drop policy if exists "service_role_all_user_preferences" on public.user_preferences;
create policy "service_role_all_user_preferences" on public.user_preferences for all to service_role using (true) with check (true);

create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  storage_mode text,
  user_id uuid,
  updated_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;
drop policy if exists "service_role_all_user_settings" on public.user_settings;
create policy "service_role_all_user_settings" on public.user_settings for all to service_role using (true) with check (true);

create table if not exists public.user_email_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  verified_at timestamptz,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table public.user_email_verifications enable row level security;
drop policy if exists "service_role_all_user_email_verifications" on public.user_email_verifications;
create policy "service_role_all_user_email_verifications" on public.user_email_verifications for all to service_role using (true) with check (true);

create table if not exists public.carbon_stats (
  id uuid primary key default gen_random_uuid(),
  total_co2_saved_kg numeric,
  total_duration_seconds numeric,
  activity_breakdown jsonb,
  created_at timestamptz not null default now()
);

alter table public.carbon_stats enable row level security;
drop policy if exists "service_role_all_carbon_stats" on public.carbon_stats;
create policy "service_role_all_carbon_stats" on public.carbon_stats for all to service_role using (true) with check (true);

create table if not exists public.widget_layouts (
  id uuid primary key default gen_random_uuid(),
  widgets jsonb,
  layout_name text,
  account_id uuid,
  created_by_user_id uuid,
  is_default boolean,
  updated_at timestamptz,
  user_id uuid,
  created_at timestamptz not null default now()
);

alter table public.widget_layouts enable row level security;
drop policy if exists "service_role_all_widget_layouts" on public.widget_layouts;
create policy "service_role_all_widget_layouts" on public.widget_layouts for all to service_role using (true) with check (true);

create table if not exists public.onboarding_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid,
  created_by_user_id uuid,
  onboarding_method text,
  session_token text,
  status text,
  expires_at timestamptz,
  pin_code text,
  completed_at timestamptz,
  linked_device_id uuid,
  created_at timestamptz not null default now()
);

alter table public.onboarding_sessions enable row level security;
drop policy if exists "service_role_all_onboarding_sessions" on public.onboarding_sessions;
create policy "service_role_all_onboarding_sessions" on public.onboarding_sessions for all to service_role using (true) with check (true);

create table if not exists public.guide_downloads (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid,
  user_id uuid,
  created_at timestamptz not null default now()
);

alter table public.guide_downloads enable row level security;
drop policy if exists "service_role_all_guide_downloads" on public.guide_downloads;
create policy "service_role_all_guide_downloads" on public.guide_downloads for all to service_role using (true) with check (true);

create table if not exists public.nft_collection (
  id uuid primary key default gen_random_uuid(),
  owner_member_id uuid,
  nft_type text,
  nft_id uuid,
  name text,
  description text,
  acquisition_type text,
  acquisition_date timestamptz,
  purchase_price_eco_points numeric,
  is_tradeable boolean,
  is_equipped boolean,
  attributes jsonb,
  co2_offset_kg numeric,
  certificate_id uuid,
  issuer boolean,
  price_eco_points numeric,
  account_id uuid,
  updated_at timestamptz,
  rarity text,
  title text,
  created_at timestamptz not null default now()
);

alter table public.nft_collection enable row level security;
drop policy if exists "service_role_all_nft_collection" on public.nft_collection;
create policy "service_role_all_nft_collection" on public.nft_collection for all to service_role using (true) with check (true);



-- ===== Content / CMS =====
alter table public.blog_posts
  add column if not exists title text,
  add column if not exists slug text,
  add column if not exists content text,
  add column if not exists excerpt text,
  add column if not exists category_id uuid,
  add column if not exists featured_image text,
  add column if not exists updated_at timestamptz;
alter table public.blog_posts alter column view_count type integer using view_count::integer;

alter table public.pdf_guides
  add column if not exists title text,
  add column if not exists description text,
  add column if not exists price numeric,
  add column if not exists category text,
  add column if not exists file_key text,
  add column if not exists file_name text,
  add column if not exists free boolean default true;
alter table public.pdf_guides alter column download_count type integer using download_count::integer;

-- Tablas reales categories/tags (el código embebe `categories!inner` y `tags!inner`)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
alter table public.categories enable row level security;
drop policy if exists "service_role_all_categories" on public.categories;
create policy "service_role_all_categories" on public.categories for all to service_role using (true) with check (true);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
alter table public.tags enable row level security;
drop policy if exists "service_role_all_tags" on public.tags;
create policy "service_role_all_tags" on public.tags for all to service_role using (true) with check (true);

-- content_categories/content_tags existen como tablas vacías -> convertir en vistas
-- sobre categories/tags para que /categories y /tags sigan funcionando con una sola fuente
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema='public' and table_name='content_categories') then
    drop table public.content_categories;
  end if;
  if exists (select 1 from information_schema.tables where table_schema='public' and table_name='content_tags') then
    drop table public.content_tags;
  end if;
end $$;
create or replace view public.content_categories as select * from public.categories;
create or replace view public.content_tags as select * from public.tags;

-- Join many-to-many posts<->tags (blog_post_tags existía en missing list)
create table if not exists public.blog_post_tags (
  post_id uuid not null references public.blog_posts(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (post_id, tag_id)
);
alter table public.blog_post_tags enable row level security;
drop policy if exists "service_role_all_blog_post_tags" on public.blog_post_tags;
create policy "service_role_all_blog_post_tags" on public.blog_post_tags for all to service_role using (true) with check (true);

-- FKs para embeds de PostgREST
do $$
begin
  if not exists (select 1 from pg_constraint where conname='blog_posts_category_id_fkey') then
    alter table public.blog_posts add constraint blog_posts_category_id_fkey foreign key (category_id) references public.categories(id);
  end if;
  if not exists (select 1 from pg_constraint where conname='blog_posts_author_id_fkey') then
    alter table public.blog_posts add constraint blog_posts_author_id_fkey foreign key (author_id) references public.profiles(id);
  end if;
end $$;

-- ===== Community =====
alter table public.community_groups
  add column if not exists name text,
  add column if not exists slug text,
  add column if not exists description text,
  add column if not exists updated_at timestamptz;
alter table public.community_members
  add column if not exists joined_at timestamptz not null default now();
alter table public.community_messages
  add column if not exists content text,
  add column if not exists message_type text default 'text',
  add column if not exists updated_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='community_members_group_id_fkey') then
    alter table public.community_members add constraint community_members_group_id_fkey foreign key (group_id) references public.community_groups(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname='community_members_user_id_fkey') then
    alter table public.community_members add constraint community_members_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname='community_messages_group_id_fkey') then
    alter table public.community_messages add constraint community_messages_group_id_fkey foreign key (group_id) references public.community_groups(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname='community_messages_author_id_fkey') then
    alter table public.community_messages add constraint community_messages_author_id_fkey foreign key (author_id) references public.profiles(id);
  end if;
end $$;

-- ===== Family =====
alter table public.family_calendar
  add column if not exists title text,
  add column if not exists description text,
  add column if not exists event_type text,
  add column if not exists start_time timestamptz,
  add column if not exists end_time timestamptz,
  add column if not exists status text;

alter table public.permission_requests
  add column if not exists parent_user_id uuid,
  add column if not exists requesting_child_id text,
  add column if not exists request_type text,
  add column if not exists reason text,
  add column if not exists requested_duration_minutes integer,
  add column if not exists proposed_start_time timestamptz,
  add column if not exists proposed_end_time timestamptz;

-- ===== Reports =====
alter table public.analytics_reports
  add column if not exists name text,
  add column if not exists report_type text,
  add column if not exists organization_id uuid,
  add column if not exists created_by uuid,
  add column if not exists is_active boolean default true,
  add column if not exists device_name text,
  add column if not exists device_type text;

-- ===== Misc =====
alter table public.curfew_overrides add column if not exists reason text;
alter table public.eco_points_transactions add column if not exists account_id uuid;
alter table public.onboarding_sessions
  add column if not exists user_id uuid,
  add column if not exists device_id uuid,
  add column if not exists owner_id uuid,
  add column if not exists device_type text,
  add column if not exists device_name text,
  add column if not exists confirmed_at timestamptz;
alter table public.widget_layouts add column if not exists status text;
alter table public.white_label_configs
  add column if not exists organization_id uuid,
  add column if not exists metadata jsonb,
  add column if not exists status text;
alter table public.user_preferences
  add column if not exists display_name text,
  add column if not exists email text;
alter table public.carbon_transactions add column if not exists user_id uuid;


create table if not exists public.carbon_nfts (
  id uuid primary key default gen_random_uuid(),
  token_id text not null unique,
  owner_id uuid,
  organization_id uuid,
  name text,
  rarity text,
  certification_level text,
  co2_kg numeric,
  energy_saved_kwh numeric,
  hours_disconnected numeric,
  daily_yield_kg numeric,
  daily_yield_usd numeric,
  estimated_roi numeric,
  purchase_price_usd numeric,
  current_value_usd numeric,
  status text default 'active',
  is_retired boolean default false,
  retired_at timestamptz,
  token_uri text,
  image_url text,
  blockchain_tx_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
alter table public.carbon_nfts enable row level security;
drop policy if exists "service_role_all_carbon_nfts" on public.carbon_nfts;
create policy "service_role_all_carbon_nfts" on public.carbon_nfts for all to service_role using (true) with check (true);

create table if not exists public.carbon_nft_listings (
  id uuid primary key default gen_random_uuid(),
  token_id text not null references public.carbon_nfts(token_id) on delete cascade,
  seller_id uuid,
  creator_id uuid,
  price_usd numeric,
  listing_type text,
  auction_end_time timestamptz,
  is_active boolean default true,
  sold_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index if not exists carbon_nft_listings_active_idx on public.carbon_nft_listings(is_active) where is_active;
alter table public.carbon_nft_listings enable row level security;
drop policy if exists "service_role_all_carbon_nft_listings" on public.carbon_nft_listings;
create policy "service_role_all_carbon_nft_listings" on public.carbon_nft_listings for all to service_role using (true) with check (true);

create table if not exists public.carbon_nft_certificates (
  id uuid primary key default gen_random_uuid(),
  certificate_id text unique,
  token_id text,
  user_id uuid,
  organization_id uuid,
  co2_offset_kg numeric,
  verification_url text,
  created_at timestamptz not null default now()
);
alter table public.carbon_nft_certificates enable row level security;
drop policy if exists "service_role_all_carbon_nft_certificates" on public.carbon_nft_certificates;
create policy "service_role_all_carbon_nft_certificates" on public.carbon_nft_certificates for all to service_role using (true) with check (true);

-- audit_logs: usado por nftService (trades) y potencialmente otros servicios
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid,
  user_id uuid,
  action text,
  target_table text,
  target_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
alter table public.audit_logs enable row level security;
drop policy if exists "service_role_all_audit_logs" on public.audit_logs;
create policy "service_role_all_audit_logs" on public.audit_logs for all to service_role using (true) with check (true);


do $$
begin
  if exists (select 1 from information_schema.tables where table_schema='public' and table_name='family_challenges') then
    alter table public.family_challenges add column if not exists user_id uuid;
  end if;
end $$;

create table if not exists public.family_state (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  family_xp integer not null default 0,
  kid_coins integer not null default 0,
  synchrony_history jsonb,
  weight_pactar numeric,
  weight_habits numeric,
  weight_school numeric,
  weight_sleep numeric,
  curfew_active boolean default false,
  curfew_start text,
  curfew_end text,
  curfew_nudge_message text,
  avatar_preset text,
  school_teacher_certified boolean default false,
  teacher_approval_pending boolean default false,
  focus_completed_count integer default 0,
  school_tokens integer default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
alter table public.family_state enable row level security;
drop policy if exists "service_role_all_family_state" on public.family_state;
create policy "service_role_all_family_state" on public.family_state for all to service_role using (true) with check (true);

create table if not exists public.xp_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  transaction_type text,
  amount numeric,
  balance_after numeric,
  description text,
  reference_type text,
  reference_id text,
  created_at timestamptz not null default now()
);
alter table public.xp_transactions enable row level security;
drop policy if exists "service_role_all_xp_transactions" on public.xp_transactions;
create policy "service_role_all_xp_transactions" on public.xp_transactions for all to service_role using (true) with check (true);

create table if not exists public.kid_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text,
  category text,
  xp numeric,
  claimed_today boolean default false,
  last_claimed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.kid_habits enable row level security;
drop policy if exists "service_role_all_kid_habits" on public.kid_habits;
create policy "service_role_all_kid_habits" on public.kid_habits for all to service_role using (true) with check (true);

create table if not exists public.reward_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text,
  cost numeric,
  status text default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
alter table public.reward_requests enable row level security;
drop policy if exists "service_role_all_reward_requests" on public.reward_requests;
create policy "service_role_all_reward_requests" on public.reward_requests for all to service_role using (true) with check (true);

create table if not exists public.family_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  sender_role text,
  title text,
  text text,
  badge text,
  coin_bonus numeric default 0,
  claimed boolean default false,
  reply text,
  created_at timestamptz not null default now()
);
alter table public.family_messages enable row level security;
drop policy if exists "service_role_all_family_messages" on public.family_messages;
create policy "service_role_all_family_messages" on public.family_messages for all to service_role using (true) with check (true);

create table if not exists public.weekend_quests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text,
  emoji text,
  description text,
  xp_reward numeric,
  coins_reward numeric,
  status text default 'inactive',
  tasks jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
alter table public.weekend_quests enable row level security;
drop policy if exists "service_role_all_weekend_quests" on public.weekend_quests;
create policy "service_role_all_weekend_quests" on public.weekend_quests for all to service_role using (true) with check (true);

create table if not exists public.medals_of_honor (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text,
  description text,
  emoji text,
  current integer default 0,
  target integer default 1,
  unlocked boolean default false,
  claimed boolean default false,
  reward_coins numeric default 0,
  reward_xp numeric default 0,
  created_at timestamptz not null default now()
);
alter table public.medals_of_honor enable row level security;
drop policy if exists "service_role_all_medals_of_honor" on public.medals_of_honor;
create policy "service_role_all_medals_of_honor" on public.medals_of_honor for all to service_role using (true) with check (true);

create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text,
  relation text,
  role text,
  avatar text,
  avatar_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
alter table public.family_members enable row level security;
drop policy if exists "service_role_all_family_members" on public.family_members;
create policy "service_role_all_family_members" on public.family_members for all to service_role using (true) with check (true);


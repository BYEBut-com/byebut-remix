create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  "action" text,
  "admin_id" text,
  "attemptNumber" text,
  "metadata" jsonb,
  "scheduledDate" text,
  "target_id" text,
  "target_type" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admin_audit_log enable row level security;
drop policy if exists "service_role_all_admin_audit_log" on public.admin_audit_log;
create policy "service_role_all_admin_audit_log" on public.admin_audit_log for all to service_role using (true) with check (true);

create table if not exists public.auth_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.auth_logs enable row level security;
drop policy if exists "service_role_all_auth_logs" on public.auth_logs;
create policy "service_role_all_auth_logs" on public.auth_logs for all to service_role using (true) with check (true);

create table if not exists public.cancellation_log (
  id uuid primary key default gen_random_uuid(),
  "cancelled_at" timestamptz,
  "original_status" text,
  "payment_id" text,
  "reason" text,
  "subscription_id" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.cancellation_log enable row level security;
drop policy if exists "service_role_all_cancellation_log" on public.cancellation_log;
create policy "service_role_all_cancellation_log" on public.cancellation_log for all to service_role using (true) with check (true);

create table if not exists public.carbon_metrics (
  id uuid primary key default gen_random_uuid(),
  "avoided_kg" numeric,
  "avoided_tons" text,
  "calculation_method" text,
  "carbon_intensity_kg_per_kwh" numeric,
  "energy_efficiency_kwh" numeric,
  "equivalent_car_km" text,
  "equivalent_trees" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.carbon_metrics enable row level security;
drop policy if exists "service_role_all_carbon_metrics" on public.carbon_metrics;
create policy "service_role_all_carbon_metrics" on public.carbon_metrics for all to service_role using (true) with check (true);

create table if not exists public.card_token_log (
  id uuid primary key default gen_random_uuid(),
  "card_token_id" text,
  "external_reference" text,
  "usage_type" text,
  "used_at" timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.card_token_log enable row level security;
drop policy if exists "service_role_all_card_token_log" on public.card_token_log;
create policy "service_role_all_card_token_log" on public.card_token_log for all to service_role using (true) with check (true);

create table if not exists public.card_update_history (
  id uuid primary key default gen_random_uuid(),
  "customer_id" text,
  "new_card_id" text,
  "old_card_id" text,
  "subscription_id" text,
  "update_reason" text,
  "update_type" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.card_update_history enable row level security;
drop policy if exists "service_role_all_card_update_history" on public.card_update_history;
create policy "service_role_all_card_update_history" on public.card_update_history for all to service_role using (true) with check (true);

create table if not exists public.cca_licenses (
  id uuid primary key default gen_random_uuid(),
  "activated_at" timestamptz,
  "email" text,
  "key_hash" text,
  "key_prefix" text,
  "mp_payment_id" text,
  "purchase_id" text,
  "revoke_reason" text,
  "revoked_at" timestamptz,
  "status" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.cca_licenses enable row level security;
drop policy if exists "service_role_all_cca_licenses" on public.cca_licenses;
create policy "service_role_all_cca_licenses" on public.cca_licenses for all to service_role using (true) with check (true);

create table if not exists public.cca_purchases (
  id uuid primary key default gen_random_uuid(),
  "activated_at" timestamptz,
  "amount_usd" numeric,
  "currency" text,
  "email" text,
  "external_reference" text,
  "mp_payment_id" text,
  "status" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.cca_purchases enable row level security;
drop policy if exists "service_role_all_cca_purchases" on public.cca_purchases;
create policy "service_role_all_cca_purchases" on public.cca_purchases for all to service_role using (true) with check (true);

create table if not exists public.churn_risk_profiles (
  id uuid primary key default gen_random_uuid(),
  "clicked_at" timestamptz,
  "converted_at" timestamptz,
  "display_name" text,
  "email" text,
  "factors" text,
  "last_calculated" text,
  "opened_at" timestamptz,
  "predicted_churn_date" date,
  "risk_level" text,
  "risk_score" numeric,
  "sent_at" timestamptz,
  "sequence_id" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.churn_risk_profiles enable row level security;
drop policy if exists "service_role_all_churn_risk_profiles" on public.churn_risk_profiles;
create policy "service_role_all_churn_risk_profiles" on public.churn_risk_profiles for all to service_role using (true) with check (true);

create table if not exists public.client_credentials_token (
  id uuid primary key default gen_random_uuid(),
  "access_token" text,
  "expires_at" timestamptz,
  "expires_in" text,
  "scope" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.client_credentials_token enable row level security;
drop policy if exists "service_role_all_client_credentials_token" on public.client_credentials_token;
create policy "service_role_all_client_credentials_token" on public.client_credentials_token for all to service_role using (true) with check (true);

create table if not exists public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  "begin_date" date,
  "data" jsonb,
  "end_date" date,
  "generated_at" timestamptz,
  "report_type" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.daily_reports enable row level security;
drop policy if exists "service_role_all_daily_reports" on public.daily_reports;
create policy "service_role_all_daily_reports" on public.daily_reports for all to service_role using (true) with check (true);

create table if not exists public.data_exports (
  id uuid primary key default gen_random_uuid(),
  "completed_at" timestamptz,
  "current_step" text,
  "download_url" text,
  "email" text,
  "error_message" text,
  "expires_at" timestamptz,
  "progress" text,
  "status" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.data_exports enable row level security;
drop policy if exists "service_role_all_data_exports" on public.data_exports;
create policy "service_role_all_data_exports" on public.data_exports for all to service_role using (true) with check (true);

create table if not exists public.device_agent_versions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.device_agent_versions enable row level security;
drop policy if exists "service_role_all_device_agent_versions" on public.device_agent_versions;
create policy "service_role_all_device_agent_versions" on public.device_agent_versions for all to service_role using (true) with check (true);

create table if not exists public.device_updates (
  id uuid primary key default gen_random_uuid(),
  "child_profile_id" text,
  "metadata" jsonb,
  "parent_user_id" text,
  "update_type" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.device_updates enable row level security;
drop policy if exists "service_role_all_device_updates" on public.device_updates;
create policy "service_role_all_device_updates" on public.device_updates for all to service_role using (true) with check (true);

create table if not exists public.document_access_log (
  id uuid primary key default gen_random_uuid(),
  "accessed_at" timestamptz,
  "country_code" numeric,
  "document_number" text,
  "document_type" text,
  "ip_address" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.document_access_log enable row level security;
drop policy if exists "service_role_all_document_access_log" on public.document_access_log;
create policy "service_role_all_document_access_log" on public.document_access_log for all to service_role using (true) with check (true);

create table if not exists public.dunning_states (
  id uuid primary key default gen_random_uuid(),
  "action" text,
  "admin_id" text,
  "attemptNumber" text,
  "cancellation_reason" text,
  "cancelled_at" timestamptz,
  "cancelled_by" text,
  "failed_payment_count" numeric,
  "feature_name" text,
  "first_failure_amount" numeric,
  "first_failure_currency" text,
  "first_failure_payment_id" text,
  "first_failure_reason" text,
  "last_failure_date" date,
  "last_heartbeat" text,
  "metadata" jsonb,
  "next_retry_date" date,
  "retry_schedule" numeric,
  "scheduledDate" text,
  "sentiment" text,
  "status" text,
  "subscription_id" text,
  "target_id" text,
  "target_type" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.dunning_states enable row level security;
drop policy if exists "service_role_all_dunning_states" on public.dunning_states;
create policy "service_role_all_dunning_states" on public.dunning_states for all to service_role using (true) with check (true);

create table if not exists public.engagement_logs (
  id uuid primary key default gen_random_uuid(),
  "feature_name" text,
  "last_heartbeat" text,
  "minutes" numeric,
  "sentiment" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.engagement_logs enable row level security;
drop policy if exists "service_role_all_engagement_logs" on public.engagement_logs;
create policy "service_role_all_engagement_logs" on public.engagement_logs for all to service_role using (true) with check (true);

create table if not exists public.enterprise_nft_assignments (
  id uuid primary key default gen_random_uuid(),
  "co2_grams" numeric,
  "employee_email" text,
  "employee_name" text,
  "minted_at" timestamptz,
  "org_id" text,
  "settings" jsonb,
  "token_id" text,
  "wallet_address" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.enterprise_nft_assignments enable row level security;
drop policy if exists "service_role_all_enterprise_nft_assignments" on public.enterprise_nft_assignments;
create policy "service_role_all_enterprise_nft_assignments" on public.enterprise_nft_assignments for all to service_role using (true) with check (true);

create table if not exists public.experiment_assignments (
  id uuid primary key default gen_random_uuid(),
  "assigned_at" timestamptz,
  "assignment_id" text,
  "converted_at" timestamptz,
  "event_name" text,
  "event_type" text,
  "experiment_id" text,
  "timestamp" timestamptz,
  "user_id" text,
  "variant_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.experiment_assignments enable row level security;
drop policy if exists "service_role_all_experiment_assignments" on public.experiment_assignments;
create policy "service_role_all_experiment_assignments" on public.experiment_assignments for all to service_role using (true) with check (true);

create table if not exists public.experiment_events (
  id uuid primary key default gen_random_uuid(),
  "assignment_id" text,
  "event_name" text,
  "event_type" text,
  "timestamp" timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.experiment_events enable row level security;
drop policy if exists "service_role_all_experiment_events" on public.experiment_events;
create policy "service_role_all_experiment_events" on public.experiment_events for all to service_role using (true) with check (true);

create table if not exists public.factcheck_bot_events (
  id uuid primary key default gen_random_uuid(),
  "claim_count" numeric,
  "detail" text,
  "sender_hash" text,
  "verdict" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.factcheck_bot_events enable row level security;
drop policy if exists "service_role_all_factcheck_bot_events" on public.factcheck_bot_events;
create policy "service_role_all_factcheck_bot_events" on public.factcheck_bot_events for all to service_role using (true) with check (true);

create table if not exists public.factcheck_bot_usage (
  id uuid primary key default gen_random_uuid(),
  "checks_used" text,
  "sender_hash" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.factcheck_bot_usage enable row level security;
drop policy if exists "service_role_all_factcheck_bot_usage" on public.factcheck_bot_usage;
create policy "service_role_all_factcheck_bot_usage" on public.factcheck_bot_usage for all to service_role using (true) with check (true);

create table if not exists public.feature_usage_logs (
  id uuid primary key default gen_random_uuid(),
  "feature_name" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.feature_usage_logs enable row level security;
drop policy if exists "service_role_all_feature_usage_logs" on public.feature_usage_logs;
create policy "service_role_all_feature_usage_logs" on public.feature_usage_logs for all to service_role using (true) with check (true);

create table if not exists public.identification_types_cache (
  id uuid primary key default gen_random_uuid(),
  "accessed_at" timestamptz,
  "cached_at" timestamptz,
  "country_code" numeric,
  "document_number" text,
  "document_type" text,
  "document_type_id" text,
  "document_type_name" text,
  "expires_at" timestamptz,
  "ip_address" text,
  "max_length" numeric,
  "min_length" numeric,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.identification_types_cache enable row level security;
drop policy if exists "service_role_all_identification_types_cache" on public.identification_types_cache;
create policy "service_role_all_identification_types_cache" on public.identification_types_cache for all to service_role using (true) with check (true);

create table if not exists public.layer2_bridge_receipts (
  id uuid primary key default gen_random_uuid(),
  "block_number" boolean,
  "bridge_type" text,
  "confirmed_at" timestamptz,
  "merkle_root" text,
  "offchain_tx_id" text,
  "receipt_hash" text,
  "status" text,
  "user_id" text,
  "wallet_address" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.layer2_bridge_receipts enable row level security;
drop policy if exists "service_role_all_layer2_bridge_receipts" on public.layer2_bridge_receipts;
create policy "service_role_all_layer2_bridge_receipts" on public.layer2_bridge_receipts for all to service_role using (true) with check (true);

create table if not exists public.layer2_state_snapshots (
  id uuid primary key default gen_random_uuid(),
  "block_number" boolean,
  "merkle_root" text,
  "total_supply" numeric,
  "wallet_count" numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.layer2_state_snapshots enable row level security;
drop policy if exists "service_role_all_layer2_state_snapshots" on public.layer2_state_snapshots;
create policy "service_role_all_layer2_state_snapshots" on public.layer2_state_snapshots for all to service_role using (true) with check (true);

create table if not exists public.mfa_settings (
  id uuid primary key default gen_random_uuid(),
  "backup_codes" text,
  "sms_code" text,
  "sms_code_expires_at" timestamptz,
  "sms_enabled" text,
  "sms_phone" text,
  "totp_enabled" text,
  "totp_secret" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.mfa_settings enable row level security;
drop policy if exists "service_role_all_mfa_settings" on public.mfa_settings;
create policy "service_role_all_mfa_settings" on public.mfa_settings for all to service_role using (true) with check (true);

create table if not exists public.oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  "access_token" text,
  "expires_at" timestamptz,
  "provider" text,
  "scope" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.oauth_tokens enable row level security;
drop policy if exists "service_role_all_oauth_tokens" on public.oauth_tokens;
create policy "service_role_all_oauth_tokens" on public.oauth_tokens for all to service_role using (true) with check (true);

create table if not exists public.parental_consent (
  id uuid primary key default gen_random_uuid(),
  "consent_method" text,
  "consent_status" text,
  "expires_at" timestamptz,
  "metadata" jsonb,
  "parent_email" text,
  "parent_name" text,
  "revoked_at" timestamptz,
  "revoked_reason" text,
  "user_id" text,
  "verification_token" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.parental_consent enable row level security;
drop policy if exists "service_role_all_parental_consent" on public.parental_consent;
create policy "service_role_all_parental_consent" on public.parental_consent for all to service_role using (true) with check (true);

create table if not exists public.parental_consent_audit (
  id uuid primary key default gen_random_uuid(),
  "details" jsonb,
  "ip_address" text,
  "user_agent" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.parental_consent_audit enable row level security;
drop policy if exists "service_role_all_parental_consent_audit" on public.parental_consent_audit;
create policy "service_role_all_parental_consent_audit" on public.parental_consent_audit for all to service_role using (true) with check (true);

create table if not exists public.payment_state_transitions (
  id uuid primary key default gen_random_uuid(),
  "billing_ledger_id" text,
  "from_state" text,
  "metadata" jsonb,
  "to_state" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payment_state_transitions enable row level security;
drop policy if exists "service_role_all_payment_state_transitions" on public.payment_state_transitions;
create policy "service_role_all_payment_state_transitions" on public.payment_state_transitions for all to service_role using (true) with check (true);

create table if not exists public.refund_log (
  id uuid primary key default gen_random_uuid(),
  "activated_at" timestamptz,
  "current_period_ends_at" timestamptz,
  "original_amount" numeric,
  "payment_id" text,
  "reason" text,
  "refund_amount" numeric,
  "refund_type" text,
  "refunded_at" timestamptz,
  "status" text,
  "user_id" text,
  "webhook_attempt_count" numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.refund_log enable row level security;
drop policy if exists "service_role_all_refund_log" on public.refund_log;
create policy "service_role_all_refund_log" on public.refund_log for all to service_role using (true) with check (true);

create table if not exists public.report_cache (
  id uuid primary key default gen_random_uuid(),
  "begin_date" date,
  "cache_key" text,
  "data" jsonb,
  "end_date" date,
  "expires_at" timestamptz,
  "generated_at" timestamptz,
  "params" jsonb,
  "report_type" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.report_cache enable row level security;
drop policy if exists "service_role_all_report_cache" on public.report_cache;
create policy "service_role_all_report_cache" on public.report_cache for all to service_role using (true) with check (true);

create table if not exists public.retention_campaign_events (
  id uuid primary key default gen_random_uuid(),
  "clicked_at" timestamptz,
  "converted_at" timestamptz,
  "email_id" text,
  "opened_at" timestamptz,
  "sent_at" timestamptz,
  "sequence_id" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.retention_campaign_events enable row level security;
drop policy if exists "service_role_all_retention_campaign_events" on public.retention_campaign_events;
create policy "service_role_all_retention_campaign_events" on public.retention_campaign_events for all to service_role using (true) with check (true);

create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  "event_type" text,
  "service" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.security_events enable row level security;
drop policy if exists "service_role_all_security_events" on public.security_events;
create policy "service_role_all_security_events" on public.security_events for all to service_role using (true) with check (true);

create table if not exists public.smart_tv_commands (
  id uuid primary key default gen_random_uuid(),
  "executed_at" timestamptz,
  "smart_tv_id" text,
  "status" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.smart_tv_commands enable row level security;
drop policy if exists "service_role_all_smart_tv_commands" on public.smart_tv_commands;
create policy "service_role_all_smart_tv_commands" on public.smart_tv_commands for all to service_role using (true) with check (true);

create table if not exists public.smart_tv_sessions (
  id uuid primary key default gen_random_uuid(),
  "app_name" text,
  "co2_grams_avoided" numeric,
  "duration_minutes" numeric,
  "mode" text,
  "smart_tv_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.smart_tv_sessions enable row level security;
drop policy if exists "service_role_all_smart_tv_sessions" on public.smart_tv_sessions;
create policy "service_role_all_smart_tv_sessions" on public.smart_tv_sessions for all to service_role using (true) with check (true);

create table if not exists public.subscription_changes (
  id uuid primary key default gen_random_uuid(),
  "change_reason" text,
  "change_type" text,
  "credit_amount" numeric,
  "enabled_prorating" text,
  "new_amount" numeric,
  "new_plan_id" text,
  "old_amount" numeric,
  "old_plan_id" text,
  "prorated_amount" numeric,
  "subscription_id" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.subscription_changes enable row level security;
drop policy if exists "service_role_all_subscription_changes" on public.subscription_changes;
create policy "service_role_all_subscription_changes" on public.subscription_changes for all to service_role using (true) with check (true);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  "feature_name" text,
  "last_heartbeat" text,
  "sentiment" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
drop policy if exists "service_role_all_support_tickets" on public.support_tickets;
create policy "service_role_all_support_tickets" on public.support_tickets for all to service_role using (true) with check (true);

create table if not exists public.tampering_events (
  id uuid primary key default gen_random_uuid(),
  "agent_pid" text,
  "correlation_id" text,
  "details" jsonb,
  "device_id" text,
  "event_type" text,
  "hostname" text,
  "organization_id" text,
  "platform" text,
  "reported_at" timestamptz,
  "severity" text,
  "timestamp" timestamptz,
  "user" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tampering_events enable row level security;
drop policy if exists "service_role_all_tampering_events" on public.tampering_events;
create policy "service_role_all_tampering_events" on public.tampering_events for all to service_role using (true) with check (true);

create table if not exists public.tenant_members (
  id uuid primary key default gen_random_uuid(),
  "role" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tenant_members enable row level security;
drop policy if exists "service_role_all_tenant_members" on public.tenant_members;
create policy "service_role_all_tenant_members" on public.tenant_members for all to service_role using (true) with check (true);

create table if not exists public.upsell_interactions (
  id uuid primary key default gen_random_uuid(),
  "campaign_id" text,
  "user_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.upsell_interactions enable row level security;
drop policy if exists "service_role_all_upsell_interactions" on public.upsell_interactions;
create policy "service_role_all_upsell_interactions" on public.upsell_interactions for all to service_role using (true) with check (true);

create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  "duration_minutes" numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.usage_logs enable row level security;
drop policy if exists "service_role_all_usage_logs" on public.usage_logs;
create policy "service_role_all_usage_logs" on public.usage_logs for all to service_role using (true) with check (true);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  "action" text,
  "ip_address" text,
  "processed" text,
  "processed_at" timestamptz,
  "processing_error" text,
  "provider" text,
  "raw_body" text,
  "received_at" timestamptz,
  "resource_id" text,
  "signature_valid" text,
  "source" text,
  "timestamp_valid" text,
  "topic" text,
  "webhook_event_id" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.webhook_events enable row level security;
drop policy if exists "service_role_all_webhook_events" on public.webhook_events;
create policy "service_role_all_webhook_events" on public.webhook_events for all to service_role using (true) with check (true);

create table if not exists public.wellness_scores (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.wellness_scores enable row level security;
drop policy if exists "service_role_all_wellness_scores" on public.wellness_scores;
create policy "service_role_all_wellness_scores" on public.wellness_scores for all to service_role using (true) with check (true);

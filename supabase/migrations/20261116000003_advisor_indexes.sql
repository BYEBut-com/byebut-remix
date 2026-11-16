-- Supabase Database Advisor remediation (2026-11-15) — indices
-- 1) duplicate_index: elimina indices no-unicos redundantes cubiertos por un indice UNIQUE
--    sobre las mismas columnas (el UNIQUE ya sirve las mismas busquedas).
-- 2) unindexed_foreign_keys: agrega indices para FKs sin cobertura.
--    Los indices parciales "WHERE col IS NOT NULL" se reemplazan por equivalentes full
--    (el advisor exige indice no parcial; la cobertura funcional es identica).

-- ===== duplicate_index: drops =====
DROP INDEX IF EXISTS public.idx_api_keys_key_hash;
DROP INDEX IF EXISTS public.bye_token_revenue_transaction_id_idx;
DROP INDEX IF EXISTS public.carbon_emission_factors_region_code_idx;
DROP INDEX IF EXISTS public.idx_carbon_purchases_idempotency;
DROP INDEX IF EXISTS public.idx_carbon_purchases_reference;
DROP INDEX IF EXISTS public.carbon_savings_log_verification_hash_idx;
DROP INDEX IF EXISTS public.data_consent_records_user_id_idx;
DROP INDEX IF EXISTS public.idx_device_commands_idempotency_key;
DROP INDEX IF EXISTS public.idx_device_unlock_tokens_device_id;
DROP INDEX IF EXISTS public.idx_devices_device_id;
DROP INDEX IF EXISTS public.idx_notification_preferences_user_id;
DROP INDEX IF EXISTS public.idx_organizations_slug;
DROP INDEX IF EXISTS public.idx_platform_connections_user_platform;
DROP INDEX IF EXISTS public.idx_prediction_accuracy_metrics_by_domain_domain;
DROP INDEX IF EXISTS public.idx_prediction_execution_records_prediction_id;
DROP INDEX IF EXISTS public.idx_referral_programs_segment;
DROP INDEX IF EXISTS public.idx_subscriptions_external_ref;
DROP INDEX IF EXISTS public.idx_subscriptions_user;
DROP INDEX IF EXISTS public.idx_user_referrals_referred;
DROP INDEX IF EXISTS public.idx_user_segment_profiles_user_id;
DROP INDEX IF EXISTS public.idx_webauthn_passkeys_credential_id;
-- audit_log: dos indices identicos (created_at DESC); se conserva idx_audit_log_created_at
DROP INDEX IF EXISTS public.idx_audit_log_event_timestamp_desc;

-- ===== unindexed_foreign_keys: indices faltantes =====
CREATE INDEX IF NOT EXISTS idx_activity_logs_organization_id ON public.activity_logs (organization_id);
CREATE INDEX IF NOT EXISTS idx_bye_token_pricing_created_by ON public.bye_token_pricing (created_by);
CREATE INDEX IF NOT EXISTS idx_bye_token_revenue_pricing_id ON public.bye_token_revenue (pricing_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_organization_id ON public.carbon_credits (organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_orders_listing_id ON public.carbon_orders (listing_id);
CREATE INDEX IF NOT EXISTS idx_class_sessions_teacher_id ON public.class_sessions (teacher_id);
CREATE INDEX IF NOT EXISTS idx_deletion_requests_cancelled_by ON public.deletion_requests (cancelled_by);
CREATE INDEX IF NOT EXISTS idx_device_enrollments_device_id ON public.device_enrollments (device_id);
CREATE INDEX IF NOT EXISTS idx_validaciones_cruzadas_insight_reemplazo ON intelligence.validaciones_cruzadas (insight_reemplazo_id);
CREATE INDEX IF NOT EXISTS idx_organizations_owner_id ON public.organizations (owner_id);
CREATE INDEX IF NOT EXISTS idx_performance_based_contracts_organization_id ON public.performance_based_contracts (organization_id);
CREATE INDEX IF NOT EXISTS idx_unknown_unknowns_feedback_id ON public.unknown_unknowns (feedback_id);

-- ===== indices parciales IS NOT NULL -> full (cobertura FK equivalente) =====
DROP INDEX IF EXISTS public.idx_verification_codes_user;
DROP INDEX IF EXISTS public.idx_verification_codes_device;
DROP INDEX IF EXISTS public.bye_token_revenue_ledger_entry_id_idx;
CREATE INDEX IF NOT EXISTS idx_verification_codes_user_id ON public.verification_codes (user_id);
CREATE INDEX IF NOT EXISTS idx_verification_codes_device_id ON public.verification_codes (device_id);
CREATE INDEX IF NOT EXISTS idx_bye_token_revenue_ledger_entry_id ON public.bye_token_revenue (ledger_entry_id);

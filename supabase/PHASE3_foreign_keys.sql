-- =============================================================================
-- FASE 3: AGREGAR TODAS LAS FOREIGN KEYS
-- =============================================================================
-- ⚠️ EJECUTAR DESPUÉS DE FASE 2
-- ⚠️ Si hay datos huérfanos, estos queries FALLARÁN
-- Solución: Primero limpiar datos huérfanos (ver comments)
-- =============================================================================

BEGIN;

-- =============================================================================
-- SECTION 1: CORE USER/PROFILE REFERENCES
-- =============================================================================

-- Asumimos que luego de Fase 2, TODO apunta a 'profiles' (no users_backup)
-- Si tu aplicación usa users_backup, reemplazar 'profiles' → 'users_backup'

\echo '=== SECTION 1: Core User/Profile FKs ==='

-- DEVICES
ALTER TABLE devices 
ADD CONSTRAINT fk_devices_owner_id 
FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE devices 
ADD CONSTRAINT fk_devices_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL;

-- [OPTIONAL] Si child_id debe referenciar children tabla
-- ALTER TABLE devices 
-- ADD CONSTRAINT fk_devices_child_id 
-- FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE SET NULL;

-- CHILDREN
ALTER TABLE children 
ADD CONSTRAINT fk_children_parent_id 
FOREIGN KEY (parent_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- RELAY_SESSIONS (E2E encrypted)
ALTER TABLE relay_sessions 
ADD CONSTRAINT fk_relay_sessions_owner_user_id 
FOREIGN KEY (owner_user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- SUBSCRIPTIONS (1:1 relationship, UNIQUE)
ALTER TABLE subscriptions 
ADD CONSTRAINT fk_subscriptions_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- CURFEW_CONFIGS
ALTER TABLE curfew_configs 
ADD CONSTRAINT fk_curfew_configs_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE curfew_configs 
ADD CONSTRAINT fk_curfew_configs_device_id 
FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE SET NULL;

-- RULES
ALTER TABLE rules 
ADD CONSTRAINT fk_rules_owner_id 
FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE rules 
ADD CONSTRAINT fk_rules_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 2: ORGANIZATION REFERENCES
-- =============================================================================

\echo '=== SECTION 2: Organization FKs ==='

-- ORGANIZATIONS
ALTER TABLE organizations 
ADD CONSTRAINT fk_organizations_owner_user_id 
FOREIGN KEY (owner_user_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE organizations 
ADD CONSTRAINT fk_organizations_created_by 
FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- ORGANIZATION_MEMBERS
ALTER TABLE organization_members 
ADD CONSTRAINT fk_org_members_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE organization_members 
ADD CONSTRAINT fk_org_members_org_id 
FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- INVITATIONS
ALTER TABLE invitations 
ADD CONSTRAINT fk_invitations_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE invitations 
ADD CONSTRAINT fk_invitations_invited_by 
FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- DEVICE_GROUPS
ALTER TABLE device_groups 
ADD CONSTRAINT fk_device_groups_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE device_groups 
ADD CONSTRAINT fk_device_groups_parent_id 
FOREIGN KEY (parent_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- LOCATIONS
ALTER TABLE locations 
ADD CONSTRAINT fk_locations_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 3: ALERT & ACTIVITY LOGS
-- =============================================================================

\echo '=== SECTION 3: Alert & Activity Log FKs ==='

-- ALERTS
ALTER TABLE alerts 
ADD CONSTRAINT fk_alerts_device_id 
FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE;

ALTER TABLE alerts 
ADD CONSTRAINT fk_alerts_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE alerts 
ADD CONSTRAINT fk_alerts_parent_id 
FOREIGN KEY (parent_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- USAGE_LOGS
ALTER TABLE usage_logs 
ADD CONSTRAINT fk_usage_logs_device_id 
FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE;

ALTER TABLE usage_logs 
ADD CONSTRAINT fk_usage_logs_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE usage_logs 
ADD CONSTRAINT fk_usage_logs_child_id 
FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE SET NULL;

-- ACTIVITY_LOGS
ALTER TABLE activity_logs 
ADD CONSTRAINT fk_activity_logs_device_id 
FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE;

ALTER TABLE activity_logs 
ADD CONSTRAINT fk_activity_logs_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE activity_logs 
ADD CONSTRAINT fk_activity_logs_parent_id 
FOREIGN KEY (parent_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- AUDIT_LOG
ALTER TABLE audit_log 
ADD CONSTRAINT fk_audit_log_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE audit_log 
ADD CONSTRAINT fk_audit_log_device_id 
FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE SET NULL;

-- =============================================================================
-- SECTION 4: GAMIFICATION DOMAIN (XP, FAMILY)
-- =============================================================================

\echo '=== SECTION 4: Gamification FKs ==='

-- XP_TRANSACTIONS
ALTER TABLE xp_transactions 
ADD CONSTRAINT fk_xp_transactions_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- FAMILY_CHALLENGES
ALTER TABLE family_challenges 
ADD CONSTRAINT fk_family_challenges_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- FAMILY_CHALLENGES.family_id → ??? (NO FAMILY TABLE EXISTS!)
-- Create it if missing:
-- CREATE TABLE family (
--   id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--   user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
--   name VARCHAR(255),
--   created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
-- );
-- ALTER TABLE family_challenges ADD CONSTRAINT fk_family_challenges_family_id 
--   FOREIGN KEY (family_id) REFERENCES family(id) ON DELETE CASCADE;

-- KID_HABITS
ALTER TABLE kid_habits 
ADD CONSTRAINT fk_kid_habits_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- REWARD_REQUESTS
ALTER TABLE reward_requests 
ADD CONSTRAINT fk_reward_requests_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- FAMILY_MESSAGES
ALTER TABLE family_messages 
ADD CONSTRAINT fk_family_messages_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE family_messages 
ADD CONSTRAINT fk_family_messages_recipient_id 
FOREIGN KEY (recipient_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- WEEKEND_QUESTS
ALTER TABLE weekend_quests 
ADD CONSTRAINT fk_weekend_quests_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- MEDALS_OF_HONOR
ALTER TABLE medals_of_honor 
ADD CONSTRAINT fk_medals_of_honor_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- FAMILY_MEMBERS
ALTER TABLE family_members 
ADD CONSTRAINT fk_family_members_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- FAMILY_STATE
ALTER TABLE family_state 
ADD CONSTRAINT fk_family_state_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 5: CARBON/ESG DOMAIN
-- =============================================================================

\echo '=== SECTION 5: Carbon/ESG FKs ==='

-- ORGANIZATION_METRICS
ALTER TABLE organization_metrics 
ADD CONSTRAINT fk_org_metrics_org_id 
FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- ESG_REPORTS
ALTER TABLE esg_reports 
ADD CONSTRAINT fk_esg_reports_org_id 
FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- ESG_SCORES
ALTER TABLE esg_scores 
ADD CONSTRAINT fk_esg_scores_org_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- CARBON_PURCHASES
ALTER TABLE carbon_purchases 
ADD CONSTRAINT fk_carbon_purchases_org_id 
FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- CARBON_METRICS
ALTER TABLE carbon_metrics 
ADD CONSTRAINT fk_carbon_metrics_org_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- CARBON_CREDITS
ALTER TABLE carbon_credits 
ADD CONSTRAINT fk_carbon_credits_org_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- CARBON_AGGREGATED_METRICS
ALTER TABLE carbon_aggregated_metrics 
ADD CONSTRAINT fk_carbon_agg_metrics_org_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- CARBON_CERTIFICATIONS
ALTER TABLE carbon_certifications 
ADD CONSTRAINT fk_carbon_certs_org_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- CARBON_CREDIT_TRANSACTIONS
ALTER TABLE carbon_credit_transactions 
ADD CONSTRAINT fk_carbon_credit_tx_from_org 
FOREIGN KEY (from_organization_id) REFERENCES organizations(id) ON DELETE SET NULL;

ALTER TABLE carbon_credit_transactions 
ADD CONSTRAINT fk_carbon_credit_tx_to_org 
FOREIGN KEY (to_organization_id) REFERENCES organizations(id) ON DELETE SET NULL;

-- =============================================================================
-- SECTION 6: NOTIFICATIONS & PREFERENCES
-- =============================================================================

\echo '=== SECTION 6: Notification FKs ==='

-- NOTIFICATIONS
ALTER TABLE notifications 
ADD CONSTRAINT fk_notifications_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- NOTIFICATION_PREFERENCES
ALTER TABLE notification_preferences 
ADD CONSTRAINT fk_notif_prefs_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- USER_PREFERENCES
ALTER TABLE user_preferences 
ADD CONSTRAINT fk_user_prefs_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 7: ANALYTICS & EXPERIMENTS
-- =============================================================================

\echo '=== SECTION 7: Analytics & Experiment FKs ==='

-- ANALYTICS_REPORTS
ALTER TABLE analytics_reports 
ADD CONSTRAINT fk_analytics_reports_created_by 
FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE analytics_reports 
ADD CONSTRAINT fk_analytics_reports_org_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- REPORT_HISTORY
ALTER TABLE report_history 
ADD CONSTRAINT fk_report_history_report_id 
FOREIGN KEY (report_id) REFERENCES analytics_reports(id) ON DELETE CASCADE;

ALTER TABLE report_history 
ADD CONSTRAINT fk_report_history_generated_by 
FOREIGN KEY (generated_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- EXPERIMENT_ASSIGNMENTS
ALTER TABLE experiment_assignments 
ADD CONSTRAINT fk_exp_assignments_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- EXPERIMENT_EVENTS
ALTER TABLE experiment_events 
ADD CONSTRAINT fk_exp_events_assignment_id 
FOREIGN KEY (assignment_id) REFERENCES experiment_assignments(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 8: USER PROFILING & CHURN
-- =============================================================================

\echo '=== SECTION 8: User Profiling FKs ==='

-- CHURN_RISK_PROFILES
ALTER TABLE churn_risk_profiles 
ADD CONSTRAINT fk_churn_risk_profiles_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- CHURN_PREDICTIONS
-- (user_id is TEXT, needs CAST or CONVERSION)
-- ALTER TABLE churn_predictions 
-- ADD CONSTRAINT fk_churn_predictions_user_id 
-- FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- USER_SEGMENT_MEMBERSHIPS
-- (user_id is TEXT, needs CAST or CONVERSION)
-- ALTER TABLE user_segment_memberships 
-- ADD CONSTRAINT fk_user_segment_memberships_user_id 
-- FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- RECOMMENDATIONS
-- (user_id is TEXT, needs CAST or CONVERSION)
-- ALTER TABLE recommendations 
-- ADD CONSTRAINT fk_recommendations_user_id 
-- FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 9: FEATURE & SCREEN TIME LOGS
-- =============================================================================

\echo '=== SECTION 9: Feature/Screen Time Log FKs ==='

-- FEATURE_USAGE_LOGS
ALTER TABLE feature_usage_logs 
ADD CONSTRAINT fk_feature_usage_logs_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- SCREEN_TIME_LOGS
ALTER TABLE screen_time_logs 
ADD CONSTRAINT fk_screen_time_logs_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE screen_time_logs 
ADD CONSTRAINT fk_screen_time_logs_device_id 
FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE;

-- ENGAGEMENT_LOGS
ALTER TABLE engagement_logs 
ADD CONSTRAINT fk_engagement_logs_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 10: SUPPORT & COMPLIANCE
-- =============================================================================

\echo '=== SECTION 10: Support & Compliance FKs ==='

-- SUPPORT_TICKETS
ALTER TABLE support_tickets 
ADD CONSTRAINT fk_support_tickets_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- USER_CONSENTS
ALTER TABLE user_consents 
ADD CONSTRAINT fk_user_consents_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- USER_EMAIL_VERIFICATIONS
ALTER TABLE user_email_verifications 
ADD CONSTRAINT fk_user_email_verif_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- DELETION_REQUESTS
ALTER TABLE deletion_requests 
ADD CONSTRAINT fk_deletion_requests_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE deletion_requests 
ADD CONSTRAINT fk_deletion_requests_processed_by 
FOREIGN KEY (processed_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- VERIFICATION_CODES
ALTER TABLE verification_codes 
ADD CONSTRAINT fk_verification_codes_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- DATA_EXPORTS
ALTER TABLE data_exports 
ADD CONSTRAINT fk_data_exports_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 11: CONTENT & COMMUNITY
-- =============================================================================

\echo '=== SECTION 11: Content & Community FKs ==='

-- BLOG_POSTS
ALTER TABLE blog_posts 
ADD CONSTRAINT fk_blog_posts_category_id 
FOREIGN KEY (category_id) REFERENCES content_categories(id) ON DELETE SET NULL;

ALTER TABLE blog_posts 
ADD CONSTRAINT fk_blog_posts_author_id 
FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- BLOG_POST_TAGS
ALTER TABLE blog_post_tags 
ADD CONSTRAINT fk_blog_post_tags_post_id 
FOREIGN KEY (post_id) REFERENCES blog_posts(id) ON DELETE CASCADE;

ALTER TABLE blog_post_tags 
ADD CONSTRAINT fk_blog_post_tags_tag_id 
FOREIGN KEY (tag_id) REFERENCES content_tags(id) ON DELETE CASCADE;

-- GUIDE_DOWNLOADS
ALTER TABLE guide_downloads 
ADD CONSTRAINT fk_guide_downloads_guide_id 
FOREIGN KEY (guide_id) REFERENCES pdf_guides(id) ON DELETE CASCADE;

ALTER TABLE guide_downloads 
ADD CONSTRAINT fk_guide_downloads_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- COMMUNITY_GROUPS
ALTER TABLE community_groups 
ADD CONSTRAINT fk_community_groups_created_by 
FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- COMMUNITY_MEMBERS
ALTER TABLE community_members 
ADD CONSTRAINT fk_community_members_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE community_members 
ADD CONSTRAINT fk_community_members_group_id 
FOREIGN KEY (group_id) REFERENCES community_groups(id) ON DELETE CASCADE;

-- COMMUNITY_MESSAGES
ALTER TABLE community_messages 
ADD CONSTRAINT fk_community_messages_group_id 
FOREIGN KEY (group_id) REFERENCES community_groups(id) ON DELETE CASCADE;

ALTER TABLE community_messages 
ADD CONSTRAINT fk_community_messages_author_id 
FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE community_messages 
ADD CONSTRAINT fk_community_messages_reply_to_id 
FOREIGN KEY (reply_to_id) REFERENCES community_messages(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 12: DUNNING & ADMIN
-- =============================================================================

\echo '=== SECTION 12: Dunning & Admin FKs ==='

-- DUNNING_STATES
ALTER TABLE dunning_states 
ADD CONSTRAINT fk_dunning_states_subscription_id 
FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE;

ALTER TABLE dunning_states 
ADD CONSTRAINT fk_dunning_states_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- ADMIN_AUDIT_LOG
ALTER TABLE admin_audit_log 
ADD CONSTRAINT fk_admin_audit_log_admin_id 
FOREIGN KEY (admin_id) REFERENCES profiles(id) ON DELETE SET NULL;

-- UPSELL_INTERACTIONS
ALTER TABLE upsell_interactions 
ADD CONSTRAINT fk_upsell_interactions_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- RETENTION_CAMPAIGN_EVENTS
ALTER TABLE retention_campaign_events 
ADD CONSTRAINT fk_retention_campaign_events_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- =============================================================================
-- SECTION 13: ML & DPA
-- =============================================================================

\echo '=== SECTION 13: ML & DPA FKs ==='

-- MALWARE_SCAN_LOGS
ALTER TABLE malware_scan_logs 
ADD CONSTRAINT fk_malware_scan_logs_uploaded_by 
FOREIGN KEY (uploaded_by) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE malware_scan_logs 
ADD CONSTRAINT fk_malware_scan_logs_reviewed_by 
FOREIGN KEY (reviewed_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- DPA_PROVIDERS: No user FKs needed (compliance/external table)

-- =============================================================================
-- SECTION 14: DEVICE UNLOCK TOKENS (SPECIAL - TYPE MISMATCH WARNING)
-- =============================================================================

\echo '=== SECTION 14: Device Unlock Tokens (TYPE MISMATCH!) ==='

-- ⚠️ WARNING: device_unlock_tokens.device_id is VARCHAR, devices.id is UUID
-- This will FAIL unless we convert device_unlock_tokens.device_id to UUID
-- OR change devices.id to VARCHAR

-- Solution: Create a CAST or convert the column
-- ALTER TABLE device_unlock_tokens 
-- ALTER COLUMN device_id TYPE uuid USING device_id::uuid;

-- ALTER TABLE device_unlock_tokens 
-- ADD CONSTRAINT fk_device_unlock_tokens_device_id 
-- FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE;

-- For now, just document this issue:
\echo '⚠️ MANUAL FIX NEEDED: device_unlock_tokens.device_id is VARCHAR but devices.id is UUID';
\echo 'See Fase 5 for data type standardization';

-- =============================================================================
-- FINAL CLEANUP
-- =============================================================================

\echo '=== VERIFICATION ==='
\echo 'All Foreign Keys created. Running validation query...';

SELECT constraint_name, table_name, column_name, foreign_table_name, foreign_column_name
FROM information_schema.key_column_usage
WHERE table_schema = 'public' AND foreign_table_name IS NOT NULL
ORDER BY table_name, column_name;

COMMIT;

\echo '=== FASE 3 COMPLETED ===';

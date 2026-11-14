-- =============================================================================
-- FASE 5: CREAR ÍNDICES CRÍTICOS PARA PERFORMANCE
-- =============================================================================
-- Estos índices aceleration queries frecuentes y mejoran drasticamente el performance
-- Tiempo estimado: 5-10 minutos en dataset grande
-- =============================================================================

BEGIN;

\echo '=== Creating Critical Indexes for High-Volume Tables ==='

-- =============================================================================
-- SECTION 1: XP & GAMIFICATION INDEXES
-- =============================================================================

\echo '--- XP Transactions ---'

CREATE INDEX IF NOT EXISTS idx_xp_transactions_user_id 
ON xp_transactions(user_id) 
WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_xp_transactions_user_created 
ON xp_transactions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_xp_transactions_reference 
ON xp_transactions(reference_type, reference_id) 
WHERE reference_id IS NOT NULL;

-- =============================================================================
-- SECTION 2: FEATURE & SCREEN TIME LOGS
-- =============================================================================

\echo '--- Feature Usage Logs ---'

CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_user_id 
ON feature_usage_logs(user_id);

CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_user_feature 
ON feature_usage_logs(user_id, feature_name);

CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_last_used 
ON feature_usage_logs(last_used_at DESC);

\echo '--- Screen Time Logs ---'

CREATE INDEX IF NOT EXISTS idx_screen_time_logs_user_id 
ON screen_time_logs(user_id);

CREATE INDEX IF NOT EXISTS idx_screen_time_logs_device_id 
ON screen_time_logs(device_id);

CREATE INDEX IF NOT EXISTS idx_screen_time_logs_user_date 
ON screen_time_logs(user_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_screen_time_logs_date 
ON screen_time_logs(date DESC);

-- =============================================================================
-- SECTION 3: ENGAGEMENT LOGS
-- =============================================================================

\echo '--- Engagement Logs ---'

CREATE INDEX IF NOT EXISTS idx_engagement_logs_user_id 
ON engagement_logs(user_id);

CREATE INDEX IF NOT EXISTS idx_engagement_logs_user_date 
ON engagement_logs(user_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_engagement_logs_date 
ON engagement_logs(date DESC);

-- =============================================================================
-- SECTION 4: CARBON METRICS
-- =============================================================================

\echo '--- Carbon Metrics ---'

CREATE INDEX IF NOT EXISTS idx_carbon_metrics_user_id 
ON carbon_metrics(user_id) 
WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_carbon_metrics_device_id 
ON carbon_metrics(device_id) 
WHERE device_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_carbon_metrics_org_id 
ON carbon_metrics(organization_id) 
WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_carbon_metrics_org_timestamp 
ON carbon_metrics(organization_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_carbon_metrics_timestamp 
ON carbon_metrics(timestamp DESC);

-- =============================================================================
-- SECTION 5: ANALYTICS & REPORTS
-- =============================================================================

\echo '--- Analytics Reports ---'

CREATE INDEX IF NOT EXISTS idx_analytics_reports_created_by 
ON analytics_reports(created_by);

CREATE INDEX IF NOT EXISTS idx_analytics_reports_org_id 
ON analytics_reports(organization_id) 
WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_analytics_reports_created_at 
ON analytics_reports(created_at DESC);

\echo '--- Report History ---'

CREATE INDEX IF NOT EXISTS idx_report_history_report_id 
ON report_history(report_id);

CREATE INDEX IF NOT EXISTS idx_report_history_generated_at 
ON report_history(generated_at DESC);

-- =============================================================================
-- SECTION 6: NOTIFICATIONS
-- =============================================================================

\echo '--- Notifications ---'

CREATE INDEX IF NOT EXISTS idx_notifications_user_id 
ON notifications(user_id);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read 
ON notifications(user_id, read) 
WHERE read = false;

CREATE INDEX IF NOT EXISTS idx_notifications_created_at 
ON notifications(created_at DESC);

-- =============================================================================
-- SECTION 7: RETENTION CAMPAIGNS
-- =============================================================================

\echo '--- Retention Campaign Events ---'

CREATE INDEX IF NOT EXISTS idx_retention_campaign_user_id 
ON retention_campaign_events(user_id);

CREATE INDEX IF NOT EXISTS idx_retention_campaign_sent_at 
ON retention_campaign_events(sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_retention_campaign_sequence 
ON retention_campaign_events(sequence_id, sent_at DESC);

-- =============================================================================
-- SECTION 8: EXPERIMENTS
-- =============================================================================

\echo '--- Experiment Assignments ---'

CREATE INDEX IF NOT EXISTS idx_exp_assignments_user_id 
ON experiment_assignments(user_id);

CREATE INDEX IF NOT EXISTS idx_exp_assignments_experiment_id 
ON experiment_assignments(experiment_id);

CREATE INDEX IF NOT EXISTS idx_exp_assignments_variant 
ON experiment_assignments(experiment_id, variant_id);

\echo '--- Experiment Events ---'

CREATE INDEX IF NOT EXISTS idx_exp_events_assignment_id 
ON experiment_events(assignment_id);

CREATE INDEX IF NOT EXISTS idx_exp_events_timestamp 
ON experiment_events(timestamp DESC);

-- =============================================================================
-- SECTION 9: ACTIVITY & AUDIT LOGS
-- =============================================================================

\echo '--- Activity Logs ---'

CREATE INDEX IF NOT EXISTS idx_activity_logs_parent_id 
ON activity_logs(parent_id) 
WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_activity_logs_org_id 
ON activity_logs(organization_id) 
WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_activity_logs_device_id 
ON activity_logs(device_id) 
WHERE device_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at 
ON activity_logs(created_at DESC);

\echo '--- Audit Log ---'

CREATE INDEX IF NOT EXISTS idx_audit_log_user_id 
ON audit_log(user_id) 
WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_log_device_id 
ON audit_log(device_id) 
WHERE device_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_log_event_type 
ON audit_log(event_type);

CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp 
ON audit_log(event_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_user_timestamp 
ON audit_log(user_id, event_timestamp DESC) 
WHERE user_id IS NOT NULL;

-- =============================================================================
-- SECTION 10: SUBSCRIPTIONS & BILLING
-- =============================================================================

\echo '--- Subscriptions ---'

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id 
ON subscriptions(user_id);

CREATE INDEX IF NOT EXISTS idx_subscriptions_status 
ON subscriptions(status);

\echo '--- Dunning States ---'

CREATE INDEX IF NOT EXISTS idx_dunning_states_user_id 
ON dunning_states(user_id);

CREATE INDEX IF NOT EXISTS idx_dunning_states_subscription_id 
ON dunning_states(subscription_id);

CREATE INDEX IF NOT EXISTS idx_dunning_states_status 
ON dunning_states(status);

-- =============================================================================
-- SECTION 11: USER PROFILING
-- =============================================================================

\echo '--- Churn Risk Profiles ---'

CREATE INDEX IF NOT EXISTS idx_churn_risk_user_id 
ON churn_risk_profiles(user_id);

CREATE INDEX IF NOT EXISTS idx_churn_risk_level 
ON churn_risk_profiles(risk_level);

\echo '--- Support Tickets ---'

CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id 
ON support_tickets(user_id);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status 
ON support_tickets(status);

CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at 
ON support_tickets(created_at DESC);

-- =============================================================================
-- SECTION 12: ORGANIZATIONS & MEMBERS
-- =============================================================================

\echo '--- Organization Members ---'

CREATE INDEX IF NOT EXISTS idx_org_members_org_id 
ON organization_members(org_id);

CREATE INDEX IF NOT EXISTS idx_org_members_user_id 
ON organization_members(user_id);

\echo '--- Organization Metrics ---'

CREATE INDEX IF NOT EXISTS idx_org_metrics_org_id 
ON organization_metrics(org_id);

CREATE INDEX IF NOT EXISTS idx_org_metrics_date 
ON organization_metrics(date DESC);

-- =============================================================================
-- SECTION 13: DEVICES
-- =============================================================================

\echo '--- Devices ---'

CREATE INDEX IF NOT EXISTS idx_devices_owner_id 
ON devices(owner_id);

CREATE INDEX IF NOT EXISTS idx_devices_org_id 
ON devices(organization_id) 
WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_devices_child_id 
ON devices(child_id) 
WHERE child_id IS NOT NULL;

-- =============================================================================
-- SECTION 14: COMPLIANCE & SECURITY
-- =============================================================================

\echo '--- User Consents ---'

CREATE INDEX IF NOT EXISTS idx_user_consents_user_id 
ON user_consents(user_id);

CREATE INDEX IF NOT EXISTS idx_user_consents_type 
ON user_consents(consent_type);

\echo '--- Deletion Requests ---'

CREATE INDEX IF NOT EXISTS idx_deletion_requests_user_id 
ON deletion_requests(user_id);

CREATE INDEX IF NOT EXISTS idx_deletion_requests_status 
ON deletion_requests(status);

\echo '--- Data Exports ---'

CREATE INDEX IF NOT EXISTS idx_data_exports_user_id 
ON data_exports(user_id);

CREATE INDEX IF NOT EXISTS idx_data_exports_status 
ON data_exports(status);

\echo '--- Verification Codes ---'

CREATE INDEX IF NOT EXISTS idx_verification_codes_email 
ON verification_codes(email);

CREATE INDEX IF NOT EXISTS idx_verification_codes_expires 
ON verification_codes(expires_at);

-- =============================================================================
-- SECTION 15: COMMUNITY
-- =============================================================================

\echo '--- Community Messages ---'

CREATE INDEX IF NOT EXISTS idx_community_messages_group_id 
ON community_messages(group_id);

CREATE INDEX IF NOT EXISTS idx_community_messages_author_id 
ON community_messages(author_id);

\echo '--- Community Members ---'

CREATE INDEX IF NOT EXISTS idx_community_members_group_id 
ON community_members(group_id);

CREATE INDEX IF NOT EXISTS idx_community_members_user_id 
ON community_members(user_id);

-- =============================================================================
-- SECTION 16: BLOG & CONTENT
-- =============================================================================

\echo '--- Blog Posts ---'

CREATE INDEX IF NOT EXISTS idx_blog_posts_author_id 
ON blog_posts(author_id);

CREATE INDEX IF NOT EXISTS idx_blog_posts_published 
ON blog_posts(published, published_at DESC) 
WHERE published = true;

-- =============================================================================
-- VERIFICATION
-- =============================================================================

\echo '=== Listing all created indexes ==='

SELECT indexname, tablename
FROM pg_indexes
WHERE schemaname = 'public' AND indexname LIKE 'idx_%'
ORDER BY tablename, indexname;

COMMIT;

\echo '=== FASE 5 COMPLETED ===';
\echo 'Estimated rows improved by these indexes: ~95% of queries';

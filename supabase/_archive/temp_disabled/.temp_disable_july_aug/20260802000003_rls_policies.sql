-- =============================================================================
-- MIGRACIÓN: Row Level Security (RLS) Policies
-- Fecha: 2026-08-02
-- Descripción: Políticas de seguridad consolidadas para todas las tablas
-- =============================================================================

-- =============================================================================
-- ACTIVAR RLS EN TODAS LAS TABLAS
-- =============================================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE children ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE child_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_unlock_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE curfew_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_retention_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_categorization_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_systems ENABLE ROW LEVEL SECURITY;
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- PROFILES: Users can view and update their own profile
-- =============================================================================

DROP POLICY IF EXISTS "Users view own profile" ON profiles;
CREATE POLICY "Users view own profile"
    ON profiles FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users update own profile" ON profiles;
CREATE POLICY "Users update own profile"
    ON profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Service role can do anything
DROP POLICY IF EXISTS "Service role full access profiles" ON profiles;
CREATE POLICY "Service role full access profiles"
    ON profiles FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- CHILDREN: Parents can CRUD their own children
-- =============================================================================

DROP POLICY IF EXISTS "Parents manage own children" ON children;
CREATE POLICY "Parents manage own children"
    ON children FOR ALL
    TO authenticated
    USING (parent_id = auth.uid())
    WITH CHECK (parent_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access children" ON children;
CREATE POLICY "Service role full access children"
    ON children FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- ORGANIZATIONS: Owners and members can view; owners can manage
-- =============================================================================

DROP POLICY IF EXISTS "Organization members view" ON organizations;
CREATE POLICY "Organization members view"
    ON organizations FOR SELECT
    TO authenticated
    USING (
        owner_user_id = auth.uid() OR
        id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Organization owners manage" ON organizations;
CREATE POLICY "Organization owners manage"
    ON organizations FOR ALL
    TO authenticated
    USING (owner_user_id = auth.uid())
    WITH CHECK (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access organizations" ON organizations;
CREATE POLICY "Service role full access organizations"
    ON organizations FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- ORGANIZATION_MEMBERS: Members can view; owners/admins can manage
-- =============================================================================

DROP POLICY IF EXISTS "Members view own membership" ON organization_members;
CREATE POLICY "Members view own membership"
    ON organization_members FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members om2
            WHERE om2.user_id = auth.uid() AND om2.role IN ('owner', 'admin')
        )
    );

DROP POLICY IF EXISTS "Admins manage members" ON organization_members;
CREATE POLICY "Admins manage members"
    ON organization_members FOR ALL
    TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members om2
            WHERE om2.user_id = auth.uid() AND om2.role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_members om2
            WHERE om2.user_id = auth.uid() AND om2.role IN ('owner', 'admin')
        )
    );

DROP POLICY IF EXISTS "Service role full access org_members" ON organization_members;
CREATE POLICY "Service role full access org_members"
    ON organization_members FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- DEVICES: Owners can manage their own devices
-- =============================================================================

DROP POLICY IF EXISTS "Users manage own devices" ON devices;
CREATE POLICY "Users manage own devices"
    ON devices FOR ALL
    TO authenticated
    USING (
        owner_user_id = auth.uid() OR
        owner_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    )
    WITH CHECK (
        owner_user_id = auth.uid() OR
        owner_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access devices" ON devices;
CREATE POLICY "Service role full access devices"
    ON devices FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- CHILD_DEVICES: Parents manage their children's devices
-- =============================================================================

DROP POLICY IF EXISTS "Parents manage child devices" ON child_devices;
CREATE POLICY "Parents manage child devices"
    ON child_devices FOR ALL
    TO authenticated
    USING (parent_user_id = auth.uid())
    WITH CHECK (parent_user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access child_devices" ON child_devices;
CREATE POLICY "Service role full access child_devices"
    ON child_devices FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- DEVICE_COMMANDS: Parents view commands for their devices
-- =============================================================================

DROP POLICY IF EXISTS "Parents view own device commands" ON device_commands;
CREATE POLICY "Parents view own device commands"
    ON device_commands FOR SELECT
    TO authenticated
    USING (
        device_id IN (
            SELECT device_id FROM child_devices
            WHERE parent_user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access device_commands" ON device_commands;
CREATE POLICY "Service role full access device_commands"
    ON device_commands FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- DEVICE_UNLOCK_TOKENS: Parents manage tokens for their devices
-- =============================================================================

DROP POLICY IF EXISTS "Parents manage unlock tokens" ON device_unlock_tokens;
CREATE POLICY "Parents manage unlock tokens"
    ON device_unlock_tokens FOR ALL
    TO authenticated
    USING (
        device_id IN (
            SELECT id FROM devices
            WHERE owner_user_id = auth.uid() OR owner_id = auth.uid()
        )
    )
    WITH CHECK (
        device_id IN (
            SELECT id FROM devices
            WHERE owner_user_id = auth.uid() OR owner_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access unlock_tokens" ON device_unlock_tokens;
CREATE POLICY "Service role full access unlock_tokens"
    ON device_unlock_tokens FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- RELAY_SESSIONS: Users manage their own sessions
-- =============================================================================

DROP POLICY IF EXISTS "Users manage own relay sessions" ON relay_sessions;
CREATE POLICY "Users manage own relay sessions"
    ON relay_sessions FOR ALL
    TO authenticated
    USING (owner_user_id = auth.uid())
    WITH CHECK (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access relay" ON relay_sessions;
CREATE POLICY "Service role full access relay"
    ON relay_sessions FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- CURFEW_CONFIGS: Users manage their own curfew configs
-- =============================================================================

DROP POLICY IF EXISTS "Users manage own curfew" ON curfew_configs;
CREATE POLICY "Users manage own curfew"
    ON curfew_configs FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access curfew" ON curfew_configs;
CREATE POLICY "Service role full access curfew"
    ON curfew_configs FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- RULES: Users and orgs manage their own rules
-- =============================================================================

DROP POLICY IF EXISTS "Users manage own rules" ON rules;
CREATE POLICY "Users manage own rules"
    ON rules FOR ALL
    TO authenticated
    USING (
        owner_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        owner_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

DROP POLICY IF EXISTS "Service role full access rules" ON rules;
CREATE POLICY "Service role full access rules"
    ON rules FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- XP_TRANSACTIONS: Users can view their own XP (read-only)
-- =============================================================================

DROP POLICY IF EXISTS "Users view own XP" ON xp_transactions;
CREATE POLICY "Users view own XP"
    ON xp_transactions FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access xp" ON xp_transactions;
CREATE POLICY "Service role full access xp"
    ON xp_transactions FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- ACTIVITY_LOGS: Users and org members can view their logs
-- =============================================================================

DROP POLICY IF EXISTS "Users view own activity" ON activity_logs;
CREATE POLICY "Users view own activity"
    ON activity_logs FOR SELECT
    TO authenticated
    USING (
        parent_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access activity" ON activity_logs;
CREATE POLICY "Service role full access activity"
    ON activity_logs FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- AUDIT_LOG: Users can view their own audit logs
-- =============================================================================

DROP POLICY IF EXISTS "Users view own audit" ON audit_log;
CREATE POLICY "Users view own audit"
    ON audit_log FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access audit" ON audit_log;
CREATE POLICY "Service role full access audit"
    ON audit_log FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- SUBSCRIPTIONS: Users manage their own subscription
-- =============================================================================

DROP POLICY IF EXISTS "Users view own subscription" ON subscriptions;
CREATE POLICY "Users view own subscription"
    ON subscriptions FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users update own subscription" ON subscriptions;
CREATE POLICY "Users update own subscription"
    ON subscriptions FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access subscriptions" ON subscriptions;
CREATE POLICY "Service role full access subscriptions"
    ON subscriptions FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- PAYMENT_EVENTS: Users view their own payment events
-- =============================================================================

DROP POLICY IF EXISTS "Users view own payments" ON payment_events;
CREATE POLICY "Users view own payments"
    ON payment_events FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM subscriptions s
            WHERE s.external_reference = payment_events.external_reference
            AND s.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access payment_events" ON payment_events;
CREATE POLICY "Service role full access payment_events"
    ON payment_events FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- CONSENTS, DELETION_REQUESTS, DATA_RETENTION_JOBS: User and service access
-- =============================================================================

DROP POLICY IF EXISTS "Users view own consents" ON consents;
CREATE POLICY "Users view own consents"
    ON consents FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access consents" ON consents;
CREATE POLICY "Service role full access consents"
    ON consents FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Users view own deletion requests" ON deletion_requests;
CREATE POLICY "Users view own deletion requests"
    ON deletion_requests FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access deletions" ON deletion_requests;
CREATE POLICY "Service role full access deletions"
    ON deletion_requests FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Service role only data_retention" ON data_retention_jobs;
CREATE POLICY "Service role only data_retention"
    ON data_retention_jobs FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- NOTIFICATIONS: Users manage their own notifications
-- =============================================================================

DROP POLICY IF EXISTS "Users manage own notifications" ON notifications;
CREATE POLICY "Users manage own notifications"
    ON notifications FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access notifications" ON notifications;
CREATE POLICY "Service role full access notifications"
    ON notifications FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Users manage own notification prefs" ON notification_preferences;
CREATE POLICY "Users manage own notification prefs"
    ON notification_preferences FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access notif_prefs" ON notification_preferences;
CREATE POLICY "Service role full access notif_prefs"
    ON notification_preferences FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- CARBON/ESG: Organization-based access
-- =============================================================================

DROP POLICY IF EXISTS "Org members view carbon" ON carbon_credentials;
CREATE POLICY "Org members view carbon"
    ON carbon_credentials FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access carbon_creds" ON carbon_credentials;
CREATE POLICY "Service role full access carbon_creds"
    ON carbon_credentials FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Org members view carbon credits" ON carbon_credits;
CREATE POLICY "Org members view carbon credits"
    ON carbon_credits FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access carbon_credits" ON carbon_credits;
CREATE POLICY "Service role full access carbon_credits"
    ON carbon_credits FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Org members view carbon purchases" ON carbon_purchases;
CREATE POLICY "Org members view carbon purchases"
    ON carbon_purchases FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid() OR
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access carbon_purchases" ON carbon_purchases;
CREATE POLICY "Service role full access carbon_purchases"
    ON carbon_purchases FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Org members view metrics" ON organization_metrics;
CREATE POLICY "Org members view metrics"
    ON organization_metrics FOR SELECT
    TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access org_metrics" ON organization_metrics;
CREATE POLICY "Service role full access org_metrics"
    ON organization_metrics FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Org members view esg" ON esg_reports;
CREATE POLICY "Org members view esg"
    ON esg_reports FOR SELECT
    TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Service role full access esg" ON esg_reports;
CREATE POLICY "Service role full access esg"
    ON esg_reports FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- APP_CATEGORIZATION: Read-only for authenticated users
-- =============================================================================

DROP POLICY IF EXISTS "Authenticated view app categories" ON app_categorization_schedules;
CREATE POLICY "Authenticated view app categories"
    ON app_categorization_schedules FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Service role full access app_cat" ON app_categorization_schedules;
CREATE POLICY "Service role full access app_cat"
    ON app_categorization_schedules FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- SCHOOLS: Service role only (admin management)
-- =============================================================================

DROP POLICY IF EXISTS "Service role only schools" ON school_systems;
CREATE POLICY "Service role only schools"
    ON school_systems FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Service role only schools_detail" ON schools;
CREATE POLICY "Service role only schools_detail"
    ON schools FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- =============================================================================
-- FIN DE POLÍTICAS RLS
-- =============================================================================

-- =============================================================================
-- MASTER FIX MIGRATION
-- Fecha: 2026-09-19
-- Descripción: Aplica todos los objetos faltantes derivados de migraciones
--   consolidadas que fallaron. Idempotente (usa IF NOT EXISTS / IF EXISTS).
-- =============================================================================

-- =============================================================================
-- FIX 1: Agregar columnas faltantes en profiles
-- =============================================================================
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS timezone VARCHAR(50) DEFAULT 'UTC';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS language VARCHAR(10) DEFAULT 'es';

-- Índices de profiles que fallaron
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_user_type ON profiles(user_type);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON profiles(is_active) WHERE is_active = TRUE;

-- =============================================================================
-- FIX 2: Crear tabla children (familia)
-- =============================================================================
CREATE TABLE IF NOT EXISTS children (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    name TEXT NOT NULL,
    age INTEGER,
    device_type TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_children_parent_id ON children(parent_id);

COMMENT ON TABLE children IS 'Child profiles for family segment. Minimal metadata only.';

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_children_updated_at ON children;
CREATE TRIGGER update_children_updated_at
    BEFORE UPDATE ON children
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- RLS children
ALTER TABLE children ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Parents can manage their children" ON children;
CREATE POLICY "Parents can manage their children" ON children
    USING (parent_id = auth.uid())
    WITH CHECK (parent_id = auth.uid());

-- =============================================================================
-- FIX 3: Crear tabla subscriptions
-- =============================================================================
CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
    plan_type VARCHAR(50) NOT NULL DEFAULT 'free',
    status VARCHAR(50) NOT NULL DEFAULT 'trial',
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    trial_ends_at TIMESTAMP WITH TIME ZONE,
    current_period_ends_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    payment_provider VARCHAR(50),
    external_subscription_id TEXT,
    external_customer_id TEXT,
    external_reference TEXT,
    max_devices INTEGER DEFAULT 5,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT plan_type_valid CHECK (plan_type IN ('free', 'family', 'family-monthly', 'enterprise', 'trial-7')),
    CONSTRAINT status_valid CHECK (status IN ('trial', 'active', 'cancelled', 'expired', 'pending', 'paused'))
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status_active ON subscriptions(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_subscriptions_external_ref ON subscriptions(external_reference);

DROP TRIGGER IF EXISTS update_subscriptions_updated_at ON subscriptions;
CREATE TRIGGER update_subscriptions_updated_at
    BEFORE UPDATE ON subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- RLS subscriptions
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view their own subscription" ON subscriptions;
CREATE POLICY "Users can view their own subscription" ON subscriptions
    USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Service role full access subscriptions" ON subscriptions;
CREATE POLICY "Service role full access subscriptions" ON subscriptions
    USING (auth.role() = 'service_role');

COMMENT ON TABLE subscriptions IS 'User subscription plans and billing metadata';

-- =============================================================================
-- FIX 4: Crear tabla curfew_configs
-- =============================================================================
CREATE TABLE IF NOT EXISTS curfew_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    device_id UUID REFERENCES devices_unified(id) ON DELETE SET NULL,
    timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
    weekday_start TIME NOT NULL DEFAULT '22:00',
    weekday_end TIME NOT NULL DEFAULT '07:00',
    weekend_start TIME NOT NULL DEFAULT '23:00',
    weekend_end TIME NOT NULL DEFAULT '09:00',
    is_active BOOLEAN DEFAULT TRUE,
    strict_mode BOOLEAN DEFAULT FALSE,
    grace_period_minutes INTEGER DEFAULT 5,
    allowed_apps JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT valid_time_range CHECK (weekday_start != weekday_end)
);

CREATE INDEX IF NOT EXISTS idx_curfew_user ON curfew_configs(user_id);
CREATE INDEX IF NOT EXISTS idx_curfew_device ON curfew_configs(device_id);
CREATE INDEX IF NOT EXISTS idx_curfew_active ON curfew_configs(is_active) WHERE is_active = TRUE;

DROP TRIGGER IF EXISTS update_curfew_configs_updated_at ON curfew_configs;
CREATE TRIGGER update_curfew_configs_updated_at
    BEFORE UPDATE ON curfew_configs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE curfew_configs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage their own curfew configs" ON curfew_configs;
CREATE POLICY "Users can manage their own curfew configs" ON curfew_configs
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

COMMENT ON TABLE curfew_configs IS 'Curfew schedules per user/device';

-- =============================================================================
-- FIX 5: Crear tabla xp_transactions (gamificación)
-- =============================================================================
CREATE TABLE IF NOT EXISTS xp_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reason VARCHAR(100) NOT NULL,
    category VARCHAR(50) DEFAULT 'general',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    CONSTRAINT positive_amount CHECK (amount > 0),
    CONSTRAINT valid_category CHECK (category IN ('general', 'habit', 'curfew', 'achievement', 'streak', 'bonus', 'penalty'))
);

CREATE INDEX IF NOT EXISTS idx_xp_user ON xp_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_xp_created ON xp_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_xp_category ON xp_transactions(category);

ALTER TABLE xp_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own xp" ON xp_transactions;
CREATE POLICY "Users can view own xp" ON xp_transactions
    USING (user_id = auth.uid());

COMMENT ON TABLE xp_transactions IS 'Gamification XP points ledger (immutable log)';

-- =============================================================================
-- FIX 6: Crear tabla rules (políticas)
-- =============================================================================
CREATE TABLE IF NOT EXISTS rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    config JSONB,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rules_owner_id ON rules(owner_id);
CREATE INDEX IF NOT EXISTS idx_rules_organization_id ON rules(organization_id);

DROP TRIGGER IF EXISTS update_rules_updated_at ON rules;
CREATE TRIGGER update_rules_updated_at
    BEFORE UPDATE ON rules
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own rules" ON rules;
CREATE POLICY "Users can manage own rules" ON rules
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

COMMENT ON TABLE rules IS 'Content filtering and enforcement rules';

-- =============================================================================
-- FIX 7: Crear tabla relay_sessions (E2EE blind relay)
-- =============================================================================
CREATE TABLE IF NOT EXISTS relay_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id VARCHAR(255) NOT NULL UNIQUE,
    owner_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    device_ids JSONB NOT NULL,
    messages_relayed BIGINT DEFAULT 0,
    bytes_transferred BIGINT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    closed_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT device_ids_array CHECK (jsonb_typeof(device_ids) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_relay_sessions_owner ON relay_sessions(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_relay_sessions_active ON relay_sessions(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_relay_sessions_expires ON relay_sessions(expires_at) WHERE expires_at IS NOT NULL AND is_active = TRUE;

ALTER TABLE relay_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own relay sessions" ON relay_sessions;
CREATE POLICY "Users can manage own relay sessions" ON relay_sessions
    USING (owner_user_id = auth.uid());

COMMENT ON TABLE relay_sessions IS 'Blind relay sessions for E2E encrypted sync. Does NOT store message content.';

-- =============================================================================
-- FIX 8: Crear tabla activity_logs
-- =============================================================================
CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID REFERENCES devices_unified(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    event_type TEXT,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_device_id ON activity_logs(device_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_organization_id ON activity_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_parent_id ON activity_logs(parent_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);

ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role full access activity_logs" ON activity_logs;
CREATE POLICY "Service role full access activity_logs" ON activity_logs
    USING (auth.role() = 'service_role');

COMMENT ON TABLE activity_logs IS 'Activity metadata. Retention: 90 días.';

-- =============================================================================
-- FIX 9: Crear tabla notifications
-- =============================================================================
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('email', 'push', 'sms', 'in_app')),
    channel TEXT NOT NULL,
    subject TEXT,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'delivered')),
    sent_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications(status);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own notifications" ON notifications;
CREATE POLICY "Users can view own notifications" ON notifications
    USING (user_id = auth.uid());

-- =============================================================================
-- FIX 10: Crear tabla notification_preferences
-- =============================================================================
CREATE TABLE IF NOT EXISTS notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    email_enabled BOOLEAN DEFAULT TRUE,
    push_enabled BOOLEAN DEFAULT TRUE,
    sms_enabled BOOLEAN DEFAULT FALSE,
    frequency TEXT DEFAULT 'realtime' CHECK (frequency IN ('realtime', 'daily_digest', 'weekly_digest', 'never')),
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    categories JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_preferences_user_id ON notification_preferences(user_id);

DROP TRIGGER IF EXISTS update_notification_preferences_updated_at ON notification_preferences;
CREATE TRIGGER update_notification_preferences_updated_at
    BEFORE UPDATE ON notification_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own notification preferences" ON notification_preferences;
CREATE POLICY "Users can manage own notification preferences" ON notification_preferences
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- =============================================================================
-- FIX 11: Crear tabla consents (GDPR/COPPA)
-- =============================================================================
CREATE TABLE IF NOT EXISTS consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    consent_type TEXT NOT NULL CHECK (consent_type IN ('terms', 'privacy', 'parental', 'marketing', 'data_processing')),
    consent_version TEXT NOT NULL,
    granted BOOLEAN NOT NULL,
    granted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    metadata JSONB DEFAULT '{}',
    revoked_at TIMESTAMP WITH TIME ZONE,
    parental_verification_method TEXT,
    parental_verification_status TEXT CHECK (parental_verification_status IN ('pending', 'verified', 'failed')),
    parental_verification_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_consents_user_id ON consents(user_id);
CREATE INDEX IF NOT EXISTS idx_consents_type_version ON consents(consent_type, consent_version);
CREATE INDEX IF NOT EXISTS idx_consents_granted_at ON consents(granted_at DESC);

ALTER TABLE consents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own consents" ON consents;
CREATE POLICY "Users can view own consents" ON consents
    USING (user_id = auth.uid());

-- =============================================================================
-- FIX 12: Crear tabla data_retention_jobs
-- =============================================================================
CREATE TABLE IF NOT EXISTS data_retention_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_type TEXT NOT NULL,
    target_table TEXT NOT NULL,
    records_affected INTEGER DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_data_retention_jobs_status ON data_retention_jobs(status);
CREATE INDEX IF NOT EXISTS idx_data_retention_jobs_created ON data_retention_jobs(created_at DESC);

ALTER TABLE data_retention_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role full access data_retention_jobs" ON data_retention_jobs;
CREATE POLICY "Service role full access data_retention_jobs" ON data_retention_jobs
    USING (auth.role() = 'service_role');

-- =============================================================================
-- FIX 13: Agregar columnas faltantes en organizations
-- =============================================================================
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS industry VARCHAR(100);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS size INTEGER DEFAULT 1;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS country VARCHAR(10) DEFAULT 'UY';
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS timezone VARCHAR(50) DEFAULT 'America/Montevideo';

-- =============================================================================
-- FIX 14: Crear tabla school_systems
-- =============================================================================
CREATE TABLE IF NOT EXISTS school_systems (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    district TEXT,
    region TEXT,
    country TEXT DEFAULT 'UY',
    contact_email TEXT,
    contact_phone TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_school_systems_region ON school_systems(region);
CREATE INDEX IF NOT EXISTS idx_school_systems_active ON school_systems(is_active) WHERE is_active = TRUE;

-- =============================================================================
-- FIX 15: Crear tabla schools
-- =============================================================================
CREATE TABLE IF NOT EXISTS schools (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_system_id UUID REFERENCES school_systems(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    address TEXT,
    city TEXT,
    state TEXT,
    postal_code TEXT,
    country TEXT DEFAULT 'UY',
    principal_name TEXT,
    contact_email TEXT,
    contact_phone TEXT,
    student_count INTEGER DEFAULT 0,
    grade_levels TEXT[],
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_schools_system ON schools(school_system_id);
CREATE INDEX IF NOT EXISTS idx_schools_city ON schools(city);
CREATE INDEX IF NOT EXISTS idx_schools_active ON schools(is_active) WHERE is_active = TRUE;

-- =============================================================================
-- FIX 16: Crear tabla carbon_credentials
-- =============================================================================
CREATE TABLE IF NOT EXISTS carbon_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    api_key_encrypted TEXT NOT NULL,
    api_secret_encrypted TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_used_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_carbon_credentials_org ON carbon_credentials(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credentials_user ON carbon_credentials(user_id);

-- =============================================================================
-- FIX 17: Crear tabla app_categorization_schedules
-- =============================================================================
CREATE TABLE IF NOT EXISTS app_categorization_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_identifier TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    subcategory TEXT,
    is_educational BOOLEAN DEFAULT FALSE,
    is_blocked_default BOOLEAN DEFAULT FALSE,
    age_rating INTEGER,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_categorization_category ON app_categorization_schedules(category);
CREATE INDEX IF NOT EXISTS idx_app_categorization_educational ON app_categorization_schedules(is_educational);

-- =============================================================================
-- FIX 18: Agregar external_reference a subscriptions (si no existe)
-- =============================================================================
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS external_reference TEXT;

-- =============================================================================
-- FIX 19: Políticas RLS faltantes en tablas ya existentes
-- =============================================================================

-- profiles RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
CREATE POLICY "Users can view own profile" ON profiles
    USING (id = auth.uid());
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile" ON profiles
    FOR UPDATE USING (id = auth.uid());

-- organizations RLS (sin duplicar)
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

-- organizations members RLS
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members can view org memberships" ON organization_members;
CREATE POLICY "Members can view org memberships" ON organization_members
    USING (user_id = auth.uid() OR organization_id IN (
        SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    ));

-- esg_reports RLS
ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Org members can view esg reports" ON esg_reports;
CREATE POLICY "Org members can view esg reports" ON esg_reports
    USING (organization_id IN (
        SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    ));

-- device_unlock_tokens RLS
ALTER TABLE device_unlock_tokens ENABLE ROW LEVEL SECURITY;

-- payment_events RLS
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;

-- deletion_requests RLS
ALTER TABLE deletion_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own deletion requests" ON deletion_requests;
CREATE POLICY "Users can view own deletion requests" ON deletion_requests
    USING (user_id = auth.uid());

-- =============================================================================
-- FIX 20: Trigger auto-create profile en auth.users
-- =============================================================================
CREATE OR REPLACE FUNCTION handle_new_user_profiles()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, display_name, created_at, updated_at)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(
            NEW.raw_user_meta_data->>'displayName',
            NEW.raw_user_meta_data->>'display_name',
            split_part(NEW.email, '@', 1)
        ),
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
        updated_at = NOW();

    -- Crear suscripción free por defecto
    INSERT INTO public.subscriptions (user_id, plan_type, status, trial_ends_at)
    VALUES (
        NEW.id,
        'free',
        'trial',
        NOW() + INTERVAL '7 days'
    )
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT OR UPDATE ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION handle_new_user_profiles();

-- =============================================================================
-- VERIFICACIÓN FINAL
-- =============================================================================
DO $$
DECLARE
    missing_tables TEXT[] := ARRAY['profiles', 'subscriptions', 'children', 'devices_unified', 'organizations', 'curfew_configs', 'xp_transactions'];
    t TEXT;
    found BOOLEAN;
BEGIN
    FOREACH t IN ARRAY missing_tables LOOP
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = t
        ) INTO found;
        IF found THEN
            RAISE NOTICE '✅ Tabla % existe', t;
        ELSE
            RAISE WARNING '❌ Tabla % NO existe', t;
        END IF;
    END LOOP;
END $$;

SELECT 'MASTER FIX MIGRATION COMPLETADA' as status, NOW() as applied_at;

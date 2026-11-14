-- =============================================================================
-- MIGRACIÓN CONSOLIDADA PARTE 2: Tablas de audit, subscriptions, pagos
-- Fecha: 2026-08-02
-- Continuación de 20260802000001
-- =============================================================================

-- =============================================================================
-- SECCIÓN 14: ACTIVITY_LOGS (logs de actividad - metadata solamente)
-- =============================================================================

CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID REFERENCES devices(id) ON DELETE CASCADE,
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

COMMENT ON TABLE activity_logs IS 'Activity metadata. Retention: 90 días. Sensitive minor data is NOT stored here.';

-- =============================================================================
-- SECCIÓN 15: AUDIT_LOG (eventos de seguridad y compliance)
-- =============================================================================

CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    event_type VARCHAR(50) NOT NULL,
    event_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    additional_metadata JSONB,
    success BOOLEAN NOT NULL,
    failure_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_event_timestamp_desc ON audit_log(event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_user_timestamp ON audit_log(user_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_event_type ON audit_log(event_type);

COMMENT ON TABLE audit_log IS 'Security and compliance events. Retention: 7 años (audit trail). Does NOT log sensitive minor data.';

-- =============================================================================
-- SECCIÓN 16: SUBSCRIPTIONS (planes y facturación)
-- =============================================================================

CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
    
    -- Plan details
    plan_type VARCHAR(50) NOT NULL DEFAULT 'free',
    status VARCHAR(50) NOT NULL DEFAULT 'trial',
    
    -- Billing timestamps
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    trial_ends_at TIMESTAMP WITH TIME ZONE,
    current_period_ends_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    
    -- Payment provider (MercadoPago, Stripe, etc.)
    payment_provider VARCHAR(50),
    external_subscription_id TEXT,
    external_customer_id TEXT,
    external_reference TEXT,
    
    -- Limits
    max_devices INTEGER DEFAULT 5,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT plan_type_valid CHECK (plan_type IN ('free', 'family', 'family-monthly', 'enterprise')),
    CONSTRAINT status_valid CHECK (status IN ('trial', 'active', 'cancelled', 'expired', 'pending', 'paused'))
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status_active ON subscriptions(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_subscriptions_external_ref ON subscriptions(external_reference);

COMMENT ON TABLE subscriptions IS 'User subscription plans and billing metadata';
COMMENT ON COLUMN subscriptions.external_reference IS 'Reference ID for payment reconciliation';

CREATE TRIGGER update_subscriptions_updated_at
    BEFORE UPDATE ON subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 17: PAYMENT_EVENTS (audit trail de webhooks de pago)
-- =============================================================================

CREATE TABLE IF NOT EXISTS payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id TEXT NOT NULL,
    payment_id TEXT,
    external_reference TEXT,
    status TEXT NOT NULL,
    amount DECIMAL(10,2),
    currency VARCHAR(3),
    topic TEXT NOT NULL,
    action TEXT,
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_events_event_id ON payment_events(event_id);
CREATE INDEX IF NOT EXISTS idx_payment_events_payment_id ON payment_events(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_events_external_reference ON payment_events(external_reference);
CREATE INDEX IF NOT EXISTS idx_payment_events_status ON payment_events(status);
CREATE INDEX IF NOT EXISTS idx_payment_events_received_at ON payment_events(received_at);

COMMENT ON TABLE payment_events IS 'Audit log of payment webhook events for reconciliation and idempotency';

-- =============================================================================
-- SECCIÓN 18: CONSENTS (registro de consentimientos GDPR/COPPA)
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
    
    -- Verificación parental (COPPA compliance)
    parental_verification_method TEXT,
    parental_verification_status TEXT CHECK (parental_verification_status IN ('pending', 'verified', 'failed')),
    parental_verification_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_consents_user_id ON consents(user_id);
CREATE INDEX IF NOT EXISTS idx_consents_type_version ON consents(consent_type, consent_version);
CREATE INDEX IF NOT EXISTS idx_consents_granted_at ON consents(granted_at DESC);

COMMENT ON TABLE consents IS 'GDPR/COPPA consent records with parental verification tracking';

-- =============================================================================
-- SECCIÓN 19: DELETION_REQUESTS (solicitudes de eliminación GDPR)
-- =============================================================================

CREATE TABLE IF NOT EXISTS deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    email TEXT NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'failed')),
    requested_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    scheduled_deletion_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_deletion_requests_user_id ON deletion_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_deletion_requests_status ON deletion_requests(status);
CREATE INDEX IF NOT EXISTS idx_deletion_requests_scheduled ON deletion_requests(scheduled_deletion_at);

COMMENT ON TABLE deletion_requests IS 'GDPR right to erasure (Art. 17) deletion requests';

-- =============================================================================
-- SECCIÓN 20: DATA_RETENTION_JOBS (trabajos de retención de datos)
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

COMMENT ON TABLE data_retention_jobs IS 'Automated data retention and cleanup job tracking';

-- =============================================================================
-- SECCIÓN 21: NOTIFICATIONS (notificaciones push/email/SMS)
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

COMMENT ON TABLE notifications IS 'Multi-channel notification queue and delivery tracking';

-- =============================================================================
-- SECCIÓN 22: NOTIFICATION_PREFERENCES (preferencias de notificaciones)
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

COMMENT ON TABLE notification_preferences IS 'User notification preferences and quiet hours';

CREATE TRIGGER update_notification_preferences_updated_at
    BEFORE UPDATE ON notification_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 23: CARBON_CREDENTIALS (credenciales de carbono - sostenibilidad)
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

COMMENT ON TABLE carbon_credentials IS 'Encrypted carbon offset provider credentials';

CREATE TRIGGER update_carbon_credentials_updated_at
    BEFORE UPDATE ON carbon_credentials
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 24: CARBON_CREDITS (créditos de carbono)
-- =============================================================================

CREATE TABLE IF NOT EXISTS carbon_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    amount_kg DECIMAL(10, 2) NOT NULL,
    price_usd DECIMAL(10, 2),
    provider TEXT,
    certificate_url TEXT,
    purchased_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_carbon_credits_org ON carbon_credits(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_user ON carbon_credits(user_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_purchased ON carbon_credits(purchased_at DESC);

COMMENT ON TABLE carbon_credits IS 'Purchased carbon offset credits for ESG reporting';

-- =============================================================================
-- SECCIÓN 25: CARBON_PURCHASES (historial de compras de carbono)
-- =============================================================================

CREATE TABLE IF NOT EXISTS carbon_purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    amount_kg DECIMAL(10,2) NOT NULL,
    price_usd DECIMAL(10,2) NOT NULL,
    provider TEXT NOT NULL,
    certificate_url TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
    purchased_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_carbon_purchases_org ON carbon_purchases(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_user ON carbon_purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_status ON carbon_purchases(status);

COMMENT ON TABLE carbon_purchases IS 'Purchase transaction history for carbon credits';

-- =============================================================================
-- SECCIÓN 26: ORGANIZATION_METRICS (métricas de organizaciones)
-- =============================================================================

CREATE TABLE IF NOT EXISTS organization_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
    metric_name TEXT NOT NULL,
    metric_value DECIMAL(12, 2) NOT NULL,
    unit TEXT,
    period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_organization_metrics_org ON organization_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_metrics_name ON organization_metrics(metric_name);
CREATE INDEX IF NOT EXISTS idx_organization_metrics_period ON organization_metrics(period_start, period_end);

COMMENT ON TABLE organization_metrics IS 'Time-series metrics for organization dashboards and reporting';

-- =============================================================================
-- SECCIÓN 27: ESG_REPORTS (reportes ESG - Environmental, Social, Governance)
-- =============================================================================

CREATE TABLE IF NOT EXISTS esg_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
    report_type TEXT NOT NULL CHECK (report_type IN ('monthly', 'quarterly', 'annual', 'custom')),
    period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    data JSONB NOT NULL,
    status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    published_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_esg_reports_org ON esg_reports(organization_id);
CREATE INDEX IF NOT EXISTS idx_esg_reports_type ON esg_reports(report_type);
CREATE INDEX IF NOT EXISTS idx_esg_reports_period ON esg_reports(period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_esg_reports_status ON esg_reports(status);

COMMENT ON TABLE esg_reports IS 'ESG (Environmental, Social, Governance) reports for corporate compliance';

CREATE TRIGGER update_esg_reports_updated_at
    BEFORE UPDATE ON esg_reports
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 28: APP_CATEGORIZATION_SCHEDULES (clasificación de apps)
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

COMMENT ON TABLE app_categorization_schedules IS 'Application categorization database for content filtering';

CREATE TRIGGER update_app_categorization_schedules_updated_at
    BEFORE UPDATE ON app_categorization_schedules
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 29: SCHOOL_SYSTEMS (sistemas escolares)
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

COMMENT ON TABLE school_systems IS 'School district and system management';

CREATE TRIGGER update_school_systems_updated_at
    BEFORE UPDATE ON school_systems
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 30: SCHOOLS (escuelas individuales)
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

COMMENT ON TABLE schools IS 'Individual school records within school systems';

CREATE TRIGGER update_schools_updated_at
    BEFORE UPDATE ON schools
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- FIN DE MIGRACIÓN CONSOLIDADA PARTE 2
-- =============================================================================

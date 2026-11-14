-- Database Functions and Triggers for Business Logic
-- Migration: 20260821000004_database_functions_triggers.sql
-- Description: Implements business logic in the database layer

-- ==========================================
-- UTILITY FUNCTIONS
-- ==========================================

-- Function to generate UUID v4
CREATE OR REPLACE FUNCTION generate_uuid()
RETURNS UUID AS $$
BEGIN
    RETURN gen_random_uuid();
END;
$$ LANGUAGE plpgsql;

-- Function to get current timestamp with timezone
CREATE OR REPLACE FUNCTION current_timestamp_tz()
RETURNS TIMESTAMP WITH TIME ZONE AS $$
BEGIN
    RETURN NOW();
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- USER PROFILE FUNCTIONS
-- ==========================================

-- Function to create profile on user signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, avatar_url, created_at, updated_at)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.raw_user_meta_data->>'avatar_url',
        NOW(),
        NOW()
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create profile on user signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION handle_new_user();

-- Function to update profile updated_at timestamp
CREATE OR REPLACE FUNCTION update_profile_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update profile timestamp
DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_profile_timestamp();

-- ==========================================
-- CHILD MANAGEMENT FUNCTIONS
-- ==========================================

-- Function to calculate child's total XP
CREATE OR REPLACE FUNCTION calculate_child_total_xp(child_id TEXT)
RETURNS INTEGER AS $$
DECLARE
    total_xp INTEGER;
BEGIN
    SELECT COALESCE(SUM(xp_amount), 0) INTO total_xp
    FROM xp_transactions
    WHERE child_id = child_id AND transaction_type = 'earned';
    
    RETURN total_xp;
END;
$$ LANGUAGE plpgsql;

-- Function to update child's level based on XP
CREATE OR REPLACE FUNCTION update_child_level()
RETURNS TRIGGER AS $$
DECLARE
    total_xp INTEGER;
    new_level INTEGER;
BEGIN
    IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND (NEW.xp_amount IS DISTINCT FROM OLD.xp_amount OR NEW.transaction_type IS DISTINCT FROM OLD.transaction_type)) THEN
        total_xp = calculate_child_total_xp(NEW.child_id);
        
        -- Calculate level (simple formula: level = sqrt(xp / 100))
        new_level = FLOOR(SQRT(total_xp::FLOAT / 100.0))::INTEGER + 1;
        
        UPDATE children
        SET level = new_level, total_xp = total_xp, updated_at = NOW()
        WHERE id = NEW.child_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update child level on XP transaction
DROP TRIGGER IF EXISTS update_child_level_on_xp ON xp_transactions;
CREATE TRIGGER update_child_level_on_xp
    AFTER INSERT OR UPDATE ON xp_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_child_level();

-- ==========================================
-- DEVICE MANAGEMENT FUNCTIONS
-- ==========================================

-- Function to update device last_seen timestamp
CREATE OR REPLACE FUNCTION update_device_last_seen()
RETURNS TRIGGER AS $$
BEGIN
    NEW.last_seen = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update device last_seen on any update
DROP TRIGGER IF EXISTS update_device_last_seen_trigger ON devices;
CREATE TRIGGER update_device_last_seen_trigger
    BEFORE UPDATE ON devices
    FOR EACH ROW
    EXECUTE FUNCTION update_device_last_seen();

-- Function to check device online status
CREATE OR REPLACE FUNCTION check_device_online_status()
RETURNS TRIGGER AS $$
BEGIN
    -- Mark device as offline if last_seen is more than 5 minutes ago
    IF NEW.last_seen < NOW() - INTERVAL '5 minutes' THEN
        NEW.is_online = false;
    ELSE
        NEW.is_online = true;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to check device online status
DROP TRIGGER IF EXISTS check_device_online_status_trigger ON devices;
CREATE TRIGGER check_device_online_status_trigger
    BEFORE UPDATE ON devices
    FOR EACH ROW
    EXECUTE FUNCTION check_device_online_status();

-- ==========================================
-- NOTIFICATION FUNCTIONS
-- ==========================================

-- Function to create notification for user
CREATE OR REPLACE FUNCTION create_notification(
    user_id TEXT,
    title TEXT,
    message TEXT,
    notification_type TEXT DEFAULT 'info',
    metadata JSONB DEFAULT '{}'
) RETURNS UUID AS $$
DECLARE
    notification_id UUID;
BEGIN
    INSERT INTO notifications (user_id, title, message, type, metadata, created_at, read_at)
    VALUES (user_id, title, message, notification_type, metadata, NOW(), NULL)
    RETURNING id INTO notification_id;
    
    RETURN notification_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to mark notification as read
CREATE OR REPLACE FUNCTION mark_notification_read(notification_id TEXT, user_id TEXT)
RETURNS BOOLEAN AS $$
BEGIN
    UPDATE notifications
    SET read_at = NOW()
    WHERE id = notification_id::UUID AND user_id = user_id;
    
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to mark all notifications as read for user
CREATE OR REPLACE FUNCTION mark_all_notifications_read(user_id TEXT)
RETURNS INTEGER AS $$
DECLARE
    updated_count INTEGER;
BEGIN
    UPDATE notifications
    SET read_at = NOW()
    WHERE user_id = user_id AND read_at IS NULL;
    
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    RETURN updated_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- CURFEW FUNCTIONS
-- ==========================================

-- Function to check if curfew is active for device
CREATE OR REPLACE FUNCTION is_curfew_active(device_id TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    curfew_active BOOLEAN;
    curfew_current_time TIME;
    curfew_current_day TEXT;
BEGIN
    curfew_current_time = NOW()::TIME;
    curfew_current_day = TO_CHAR(NOW(), 'Day');
    
    SELECT EXISTS (
        SELECT 1 FROM curfew_configs cc
        JOIN devices d ON d.child_id = cc.child_id
        WHERE d.id = device_id
        AND cc.is_active = true
        AND cc.start_time <= curfew_current_time
        AND cc.end_time >= curfew_current_time
        AND (cc.days_of_week IS NULL OR curfew_current_day = ANY(cc.days_of_week))
    ) INTO curfew_active;
    
    RETURN curfew_active;
END;
$$ LANGUAGE plpgsql;

-- Function to create curfew violation notification
CREATE OR REPLACE FUNCTION create_curfew_violation(device_id TEXT)
RETURNS UUID AS $$
DECLARE
    child_id TEXT;
    parent_id TEXT;
    notification_id UUID;
BEGIN
    SELECT child_id INTO child_id FROM devices WHERE id = device_id;
    SELECT parent_id INTO parent_id FROM children WHERE id = child_id;
    
    notification_id = create_notification(
        parent_id,
        'Curfew Violation',
        format('Device %s violated curfew rules', device_id),
        'alert',
        jsonb_build_object('device_id', device_id, 'child_id', child_id, 'timestamp', NOW())
    );
    
    RETURN notification_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- CARBON ENGINE FUNCTIONS
-- ==========================================

-- Function to calculate carbon savings from screen time
CREATE OR REPLACE FUNCTION calculate_carbon_savings(
    screen_time_hours DECIMAL,
    device_type TEXT,
    energy_efficiency DECIMAL
)
RETURNS DECIMAL AS $$
DECLARE
    co2_factor DECIMAL;
    energy_saved DECIMAL;
    co2_saved DECIMAL;
BEGIN
    -- CO2 factors by device type (kg CO2 per kWh)
    CASE device_type
        WHEN 'smartphone' THEN co2_factor := 0.5;
        WHEN 'tablet' THEN co2_factor := 0.7;
        WHEN 'laptop' THEN co2_factor := 1.2;
        WHEN 'desktop' THEN co2_factor := 1.5;
        WHEN 'server' THEN co2_factor := 2.0;
        ELSE co2_factor := 1.0;
    END CASE;
    
    -- Calculate energy saved (kWh)
    energy_saved := screen_time_hours * energy_efficiency;
    
    -- Calculate CO2 saved (kg)
    co2_saved := energy_saved * co2_factor;
    
    RETURN co2_saved;
END;
$$ LANGUAGE plpgsql;

-- Function to generate carbon credit from savings
CREATE OR REPLACE FUNCTION generate_carbon_credit(
    organization_id TEXT,
    co2_grams DECIMAL,
    energy_saved_kwh DECIMAL
)
RETURNS TEXT AS $$
DECLARE
    credit_id TEXT;
    certification_id TEXT;
BEGIN
    -- Generate unique credit ID
    credit_id := 'CC-' || organization_id || '-' || TO_CHAR(NOW(), 'YYYYMMDD-HH24MISS');
    
    -- Determine certification level based on amount
    IF co2_grams >= 10000 THEN
        certification_id := 'platinum';
    ELSIF co2_grams >= 5000 THEN
        certification_id := 'gold';
    ELSIF co2_grams >= 1000 THEN
        certification_id := 'silver';
    ELSE
        certification_id := 'bronze';
    END IF;
    
    -- Insert carbon credit
    INSERT INTO carbon_credits (
        credit_id,
        organization_id,
        co2_grams,
        co2_tonnes,
        energy_saved_kwh,
        status,
        issued_at,
        expires_at,
        certification_id,
        certification_level
    ) VALUES (
        credit_id,
        organization_id,
        co2_grams,
        co2_grams / 1000000.0,
        energy_saved_kwh,
        'active',
        NOW(),
        NOW() + INTERVAL '1 year',
        credit_id,
        certification_id
    );
    
    RETURN credit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to aggregate carbon metrics daily
CREATE OR REPLACE FUNCTION aggregate_carbon_metrics_daily()
RETURNS INTEGER AS $$
DECLARE
    aggregated_count INTEGER;
BEGIN
    -- Aggregate metrics by organization for the current day
    INSERT INTO carbon_aggregated_metrics (
        organization_id,
        period_start,
        period_end,
        period_type,
        total_energy_saved_kwh,
        total_co2_saved_grams,
        total_co2_saved_tonnes,
        device_count,
        employee_count,
        monetary_value_usd,
        productivity_value_usd,
        total_value_usd,
        carbon_credit_market_value,
        carbon_intensity_avg,
        energy_efficiency_score,
        wellness_score,
        total_credits_issued,
        active_credits,
        used_credits,
        expired_credits,
        metadata
    )
    SELECT
        organization_id,
        DATE_TRUNC('day', NOW()) as period_start,
        DATE_TRUNC('day', NOW()) + INTERVAL '1 day' - INTERVAL '1 second' as period_end,
        'daily' as period_type,
        SUM(total_energy_saved_kwh),
        SUM(co2_saved_grams),
        SUM(co2_equivalent_tonnes),
        COUNT(DISTINCT device_id),
        COUNT(DISTINCT user_id),
        SUM(productivity_value_usd),
        SUM(productivity_value_usd),
        SUM(productivity_value_usd),
        0,
        AVG(co2_saved_grams / NULLIF(device_count, 0)),
        0,
        0,
        0,
        0,
        0,
        0,
        '{}'::jsonb
    FROM carbon_metrics
    WHERE timestamp >= DATE_TRUNC('day', NOW())
    AND timestamp < DATE_TRUNC('day', NOW()) + INTERVAL '1 day'
    GROUP BY organization_id
    ON CONFLICT (organization_id, period_start, period_end, period_type)
    DO UPDATE SET
        total_energy_saved_kwh = EXCLUDED.total_energy_saved_kwh,
        total_co2_saved_grams = EXCLUDED.total_co2_saved_grams,
        total_co2_saved_tonnes = EXCLUDED.total_co2_saved_tonnes,
        device_count = EXCLUDED.device_count,
        employee_count = EXCLUDED.employee_count,
        monetary_value_usd = EXCLUDED.monetary_value_usd,
        productivity_value_usd = EXCLUDED.productivity_value_usd,
        total_value_usd = EXCLUDED.total_value_usd,
        updated_at = NOW();
    
    GET DIAGNOSTICS aggregated_count = ROW_COUNT;
    RETURN aggregated_count;
END;
$$ LANGUAGE plpgsql;

-- Function to expire carbon credits
CREATE OR REPLACE FUNCTION expire_carbon_credits()
RETURNS INTEGER AS $$
DECLARE
    expired_count INTEGER;
BEGIN
    -- Update expired carbon credits
    UPDATE carbon_credits
    SET status = 'expired',
        updated_at = NOW()
    WHERE status = 'active'
    AND expires_at <= NOW();
    
    GET DIAGNOSTICS expired_count = ROW_COUNT;
    RETURN expired_count;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate ESG scores for all organizations
CREATE OR REPLACE FUNCTION calculate_all_esg_scores()
RETURNS INTEGER AS $$
DECLARE
    org_record RECORD;
    calculated_count INTEGER := 0;
BEGIN
    -- Loop through all organizations and calculate ESG scores
    FOR org_record IN SELECT id FROM organizations LOOP
        BEGIN
            PERFORM calculate_esg_score(org_record.id);
            calculated_count := calculated_count + 1;
        EXCEPTION WHEN OTHERS THEN
            -- Log error but continue with next organization
            RAISE NOTICE 'Error calculating ESG score for organization %: %', org_record.id, SQLERRM;
        END;
    END LOOP;
    
    RETURN calculated_count;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- ESG SCORING FUNCTIONS
-- ==========================================

-- Function to calculate ESG score for organization
CREATE OR REPLACE FUNCTION calculate_esg_score(organization_id TEXT)
RETURNS DECIMAL AS $$
DECLARE
    environmental_score DECIMAL;
    social_score DECIMAL;
    governance_score DECIMAL;
    total_score DECIMAL;
BEGIN
    -- Environmental score (based on carbon savings)
    SELECT COALESCE(
        LEAST(
            (SUM(co2_saved_grams) / 10000.0) * 100,
            100
        ),
        0
    ) INTO environmental_score
    FROM carbon_metrics
    WHERE organization_id = organization_id
    AND timestamp > NOW() - INTERVAL '30 days';
    
    -- Social score (based on employee wellness)
    social_score := 75; -- Placeholder for now
    
    -- Governance score (based on compliance)
    governance_score := 80; -- Placeholder for now
    
    -- Calculate weighted average
    total_score := (environmental_score * 0.4) + (social_score * 0.3) + (governance_score * 0.3);
    
    -- Update or insert ESG score
    INSERT INTO esg_scores (
        organization_id,
        score,
        environmental,
        social,
        governance,
        carbon_intensity,
        energy_efficiency,
        waste_reduction,
        wellness_score,
        esg_compliance,
        certification_level,
        calculation_metadata,
        calculated_at,
        updated_at
    ) VALUES (
        organization_id,
        total_score,
        environmental_score,
        social_score,
        governance_score,
        environmental_score / 10.0,
        environmental_score / 10.0,
        0,
        social_score / 10.0,
        'compliant',
        CASE
            WHEN total_score >= 90 THEN 'platinum'
            WHEN total_score >= 75 THEN 'gold'
            WHEN total_score >= 60 THEN 'silver'
            ELSE 'bronze'
        END,
        jsonb_build_object('calculated_at', NOW(), 'method', 'weighted_average'),
        NOW(),
        NOW()
    )
    ON CONFLICT (organization_id)
    DO UPDATE SET
        score = EXCLUDED.score,
        environmental = EXCLUDED.environmental,
        social = EXCLUDED.social,
        governance = EXCLUDED.governance,
        carbon_intensity = EXCLUDED.carbon_intensity,
        energy_efficiency = EXCLUDED.energy_efficiency,
        wellness_score = EXCLUDED.wellness_score,
        esg_compliance = EXCLUDED.esg_compliance,
        certification_level = EXCLUDED.certification_level,
        calculation_metadata = EXCLUDED.calculation_metadata,
        calculated_at = EXCLUDED.calculated_at,
        updated_at = EXCLUDED.updated_at;
    
    RETURN total_score;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- AUDIT FUNCTIONS
-- ==========================================

-- Function to log audit trail
CREATE OR REPLACE FUNCTION log_audit(
    organization_id TEXT,
    user_id TEXT,
    action TEXT,
    resource_type TEXT,
    resource_id TEXT,
    status TEXT DEFAULT 'success',
    metadata JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
    audit_id UUID;
BEGIN
    INSERT INTO audit_logs (
        organization_id,
        user_id,
        action,
        resource_type,
        resource_id,
        ip_address,
        user_agent,
        timestamp,
        status,
        data_sensitivity,
        encrypted_content,
        encryption_iv,
        content_hash,
        metadata
    ) VALUES (
        organization_id,
        user_id,
        action,
        resource_type,
        resource_id,
        '127.0.0.1', -- Placeholder
        'system',
        NOW(),
        status,
        'internal',
        encode(digest(metadata::text, 'sha256'), 'hex'),
        encode(gen_random_bytes(16), 'hex'),
        encode(digest(metadata::text, 'sha256'), 'hex'),
        metadata
    )
    RETURNING id INTO audit_id;
    
    RETURN audit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- SCHEDULED JOBS (via pg_cron if available)
-- ==========================================

-- Note: These require pg_cron extension to be installed
-- Uncomment if pg_cron is available in your Supabase project

-- Run carbon aggregation daily at midnight
SELECT cron.schedule(
  'aggregate-carbon-metrics',
  '0 0 * * *',
  'SELECT aggregate_carbon_metrics_daily()'
);

-- Expire carbon credits daily at 1 AM
SELECT cron.schedule(
  'expire-carbon-credits',
  '0 1 * * *',
  'SELECT expire_carbon_credits()'
);

-- Calculate ESG scores daily at 2 AM
SELECT cron.schedule(
  'calculate-esg-scores',
  '0 2 * * *',
  'SELECT calculate_all_esg_scores()'
);

-- ==========================================
-- INDEXES FOR PERFORMANCE
-- ==========================================

-- Indexes for frequently queried columns (only if column exists)
DO $$
BEGIN
    -- Profiles
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'email') THEN
        CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
        RAISE NOTICE 'Created index idx_profiles_email';
    END IF;
    
    -- Devices
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'devices' AND column_name = 'user_id') THEN
        CREATE INDEX IF NOT EXISTS idx_devices_user_id ON devices(user_id);
        RAISE NOTICE 'Created index idx_devices_user_id';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'devices' AND column_name = 'child_id') THEN
        CREATE INDEX IF NOT EXISTS idx_devices_child_id ON devices(child_id);
        RAISE NOTICE 'Created index idx_devices_child_id';
    END IF;
    
    -- Children
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'children' AND column_name = 'parent_id') THEN
        CREATE INDEX IF NOT EXISTS idx_children_parent_id ON children(parent_id);
        RAISE NOTICE 'Created index idx_children_parent_id';
    END IF;
    
    -- Notifications
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'user_id') THEN
        CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
        RAISE NOTICE 'Created index idx_notifications_user_id';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'read_at') THEN
        CREATE INDEX IF NOT EXISTS idx_notifications_read_at ON notifications(read_at);
        RAISE NOTICE 'Created index idx_notifications_read_at';
    END IF;
    
    -- XP Transactions
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'xp_transactions' AND column_name = 'child_id') THEN
        CREATE INDEX IF NOT EXISTS idx_xp_transactions_child_id ON xp_transactions(child_id);
        RAISE NOTICE 'Created index idx_xp_transactions_child_id';
    END IF;
    
    -- Carbon Metrics
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'carbon_metrics' AND column_name = 'organization_id') THEN
        CREATE INDEX IF NOT EXISTS idx_carbon_metrics_org_timestamp ON carbon_metrics(organization_id, timestamp DESC);
        RAISE NOTICE 'Created index idx_carbon_metrics_org_timestamp';
    END IF;
    
    -- ESG Scores
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'esg_scores' AND column_name = 'organization_id') THEN
        CREATE INDEX IF NOT EXISTS idx_esg_scores_org_id ON esg_scores(organization_id);
        RAISE NOTICE 'Created index idx_esg_scores_org_id';
    END IF;
    
    -- Audit Logs
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'organization_id') THEN
        CREATE INDEX IF NOT EXISTS idx_audit_logs_org_timestamp ON audit_logs(organization_id, timestamp DESC);
        RAISE NOTICE 'Created index idx_audit_logs_org_timestamp';
    END IF;
END $$;

-- ==========================================
-- COMPLETION
-- ==========================================

-- Log migration completion
DO $$
BEGIN
    RAISE NOTICE 'Database functions and triggers migration completed successfully';
END
$$;

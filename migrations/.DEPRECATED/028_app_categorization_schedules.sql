-- Migration: Application Categorization and Configurable Schedules
-- Description: Tables for app categorization and enforcement schedules
-- Version: 028

-- Application Categories Table
CREATE TABLE IF NOT EXISTS app_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    icon VARCHAR(50),
    color VARCHAR(7), -- Hex color
    is_productive BOOLEAN NOT NULL DEFAULT FALSE,
    is_restricted BOOLEAN NOT NULL DEFAULT FALSE,
    default_time_limit_minutes INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Application Registry Table
CREATE TABLE IF NOT EXISTS app_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_name VARCHAR(255) NOT NULL,
    package_name VARCHAR(255), -- For Android
    bundle_id VARCHAR(255), -- For iOS
    process_name VARCHAR(255), -- For Windows/Mac
    platform VARCHAR(20) NOT NULL, -- 'android', 'ios', 'windows', 'mac'
    category_id UUID REFERENCES app_categories(id) ON DELETE SET NULL,
    is_system_app BOOLEAN NOT NULL DEFAULT FALSE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(platform, package_name),
    UNIQUE(platform, bundle_id),
    UNIQUE(platform, process_name)
);

-- Enforcement Schedules Table
CREATE TABLE IF NOT EXISTS enforcement_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    schedule_type VARCHAR(20) NOT NULL CHECK (schedule_type IN ('daily', 'weekly', 'custom')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    days_of_week INTEGER[], -- Array of day numbers (0-6, Sunday=0)
    enforcement_action VARCHAR(20) NOT NULL CHECK (enforcement_action IN ('block_all', 'block_restricted', 'allow_productive', 'pause_all')),
    exceptions JSONB DEFAULT '[]', -- Array of exception objects
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Screen Time Sessions with App Categorization
CREATE TABLE IF NOT EXISTS screen_time_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
    app_id UUID REFERENCES app_registry(id) ON DELETE SET NULL,
    category_id UUID REFERENCES app_categories(id) ON DELETE SET NULL,
    session_start TIMESTAMP WITH TIME ZONE NOT NULL,
    session_end TIMESTAMP WITH TIME ZONE,
    duration_minutes INTEGER NOT NULL DEFAULT 0,
    was_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    enforcement_rule_id UUID,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_app_categories_name ON app_categories(name);
CREATE INDEX IF NOT EXISTS idx_app_registry_platform ON app_registry(platform);
CREATE INDEX IF NOT EXISTS idx_app_registry_category ON app_registry(category_id);
CREATE INDEX IF NOT EXISTS idx_enforcement_schedules_device ON enforcement_schedules(child_device_id);
CREATE INDEX IF NOT EXISTS idx_enforcement_schedules_active ON enforcement_schedules(is_active);
CREATE INDEX IF NOT EXISTS idx_screen_time_sessions_device ON screen_time_sessions(child_device_id);
CREATE INDEX IF NOT EXISTS idx_screen_time_sessions_app ON screen_time_sessions(app_id);
CREATE INDEX IF NOT EXISTS idx_screen_time_sessions_category ON screen_time_sessions(category_id);
CREATE INDEX IF NOT EXISTS idx_screen_time_sessions_start ON screen_time_sessions(session_start);

-- RLS Policies
ALTER TABLE app_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE enforcement_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE screen_time_sessions ENABLE ROW LEVEL SECURITY;

-- App Categories RLS (read-only for users, service role can manage)
CREATE POLICY "Users can view app categories"
    ON app_categories FOR SELECT
    USING (true);

CREATE POLICY "Service role can manage app categories"
    ON app_categories FOR ALL
    USING (auth.role() = 'service_role');

-- App Registry RLS
CREATE POLICY "Users can view app registry"
    ON app_registry FOR SELECT
    USING (true);

CREATE POLICY "Service role can manage app registry"
    ON app_registry FOR ALL
    USING (auth.role() = 'service_role');

-- Enforcement Schedules RLS
CREATE POLICY "Users can view own device schedules"
    ON enforcement_schedules FOR SELECT
    USING (
        child_device_id IN (
            SELECT id FROM child_devices WHERE parent_user_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage enforcement schedules"
    ON enforcement_schedules FOR ALL
    USING (auth.role() = 'service_role');

-- Screen Time Sessions RLS
CREATE POLICY "Users can view own device sessions"
    ON screen_time_sessions FOR SELECT
    USING (
        child_device_id IN (
            SELECT id FROM child_devices WHERE parent_user_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage screen time sessions"
    ON screen_time_sessions FOR ALL
    USING (auth.role() = 'service_role');

-- Triggers for updated_at
CREATE TRIGGER update_app_categories_updated_at
    BEFORE UPDATE ON app_categories
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_app_registry_updated_at
    BEFORE UPDATE ON app_registry
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_enforcement_schedules_updated_at
    BEFORE UPDATE ON enforcement_schedules
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_screen_time_sessions_updated_at
    BEFORE UPDATE ON screen_time_sessions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Seed default application categories
INSERT INTO app_categories (name, description, icon, color, is_productive, is_restricted, default_time_limit_minutes) VALUES
    ('Social Media', 'Social networking and communication apps', 'message-circle', '#3B82F6', false, true, 30),
    ('Games', 'Gaming and entertainment apps', 'gamepad-2', '#EF4444', false, true, 60),
    ('Productivity', 'Work and productivity tools', 'briefcase', '#10B981', true, false, null),
    ('Education', 'Learning and educational apps', 'book-open', '#8B5CF6', true, false, null),
    ('Entertainment', 'Streaming and media consumption', 'play-circle', '#F59E0B', false, true, 90),
    ('Communication', 'Messaging and calling apps', 'phone', '#06B6D4', false, false, null),
    ('Health & Fitness', 'Health and wellness apps', 'heart', '#EC4899', true, false, null),
    ('Utilities', 'System utilities and tools', 'settings', '#6B7280', true, false, null),
    ('Shopping', 'E-commerce and shopping apps', 'shopping-cart', '#F97316', false, true, 30),
    ('News', 'News and information apps', 'newspaper', '#6366F1', false, false, null)
ON CONFLICT (name) DO NOTHING;

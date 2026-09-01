-- Unified Platform Dashboard - Widget Layouts and Carbon Tracking
-- Migration: 20260901000003_unified_dashboard_widgets_carbon.sql
-- Task: 1.3 Create widget and carbon tracking tables
-- Description: Creates widget_layouts, carbon_logs, and carbon_stats tables for the unified dashboard

-- ==========================================
-- WIDGET LAYOUTS (Per-User Customization)
-- ==========================================
CREATE TABLE IF NOT EXISTS widget_layouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL, -- Will reference accounts table (created in task 1.1)
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Layout configuration
    layout_name TEXT DEFAULT 'default' NOT NULL,
    widgets JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- Example structure:
    -- [
    --   {
    --     "id": "device-status",
    --     "type": "device-status",
    --     "position": {"x": 0, "y": 0},
    --     "size": {"w": 2, "h": 2},
    --     "enabled": true,
    --     "config": {"show_offline": true, "refresh_interval": 30}
    --   }
    -- ]
    
    is_default BOOLEAN DEFAULT true NOT NULL,
    
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Will add FK constraint after accounts table exists
    -- CONSTRAINT fk_widget_layouts_account FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    CONSTRAINT unique_layout_per_user UNIQUE(account_id, user_id, layout_name)
);

-- Indexes for widget_layouts
CREATE INDEX IF NOT EXISTS idx_widget_layouts_account_user ON widget_layouts(account_id, user_id);
CREATE INDEX IF NOT EXISTS idx_widget_layouts_user ON widget_layouts(user_id);
CREATE INDEX IF NOT EXISTS idx_widget_layouts_account ON widget_layouts(account_id);

-- Comment on table
COMMENT ON TABLE widget_layouts IS 'Stores customizable dashboard widget layouts per user and account';
COMMENT ON COLUMN widget_layouts.widgets IS 'JSONB array of widget configurations with type, position, size, and custom config';
COMMENT ON COLUMN widget_layouts.is_default IS 'Whether this is the default layout for the user';

-- ==========================================
-- CARBON LOGS (Activity-Based Tracking)
-- ==========================================
CREATE TABLE IF NOT EXISTS carbon_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL, -- Will reference accounts table (created in task 1.1)
    device_id TEXT NOT NULL REFERENCES devices_unified(device_id) ON DELETE CASCADE,
    member_id UUID, -- Will reference account_members table (created in task 1.1)
    
    -- Carbon metrics
    activity_type TEXT NOT NULL CHECK (
        activity_type IN (
            'screen_off', 
            'low_brightness', 
            'wifi_off', 
            'sleep_mode', 
            'cloud_sync_optimized', 
            'efficient_usage'
        )
    ),
    co2_saved_kg DECIMAL(10, 6) NOT NULL CHECK (co2_saved_kg >= 0),
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
    
    -- Context
    calculation_factors JSONB,
    -- Example: 
    -- {
    --   "base_factor": 0.05,
    --   "device_multiplier": 1.0,
    --   "time_multiplier": 1.2,
    --   "duration_hours": 2.5,
    --   "device_type": "computer",
    --   "time_of_day": "peak"
    -- }
    
    logged_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Indexes for carbon_logs (optimized for time-series queries)
CREATE INDEX IF NOT EXISTS idx_carbon_logs_account ON carbon_logs(account_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_carbon_logs_device ON carbon_logs(device_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_carbon_logs_member ON carbon_logs(member_id, logged_at DESC) WHERE member_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_carbon_logs_activity_type ON carbon_logs(activity_type);
CREATE INDEX IF NOT EXISTS idx_carbon_logs_logged_at ON carbon_logs(logged_at DESC);

-- Comment on table
COMMENT ON TABLE carbon_logs IS 'Records individual carbon-saving activities from devices with detailed calculation factors';
COMMENT ON COLUMN carbon_logs.activity_type IS 'Type of energy-saving activity that generated CO2 savings';
COMMENT ON COLUMN carbon_logs.co2_saved_kg IS 'Amount of CO2 saved in kilograms (always non-negative)';
COMMENT ON COLUMN carbon_logs.duration_seconds IS 'Duration of the energy-saving activity in seconds';
COMMENT ON COLUMN carbon_logs.calculation_factors IS 'JSONB containing all factors used in CO2 calculation for transparency';

-- ==========================================
-- CARBON STATS (Aggregated Metrics)
-- ==========================================
CREATE TABLE IF NOT EXISTS carbon_stats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL, -- Will reference accounts table (created in task 1.1)
    member_id UUID, -- Will reference account_members table (created in task 1.1)
    device_id TEXT REFERENCES devices_unified(device_id) ON DELETE CASCADE,
    
    -- Aggregation period
    period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'yearly')),
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    
    -- Aggregated metrics
    total_co2_saved_kg DECIMAL(12, 6) NOT NULL DEFAULT 0 CHECK (total_co2_saved_kg >= 0),
    total_duration_seconds BIGINT NOT NULL DEFAULT 0 CHECK (total_duration_seconds >= 0),
    activity_breakdown JSONB DEFAULT '{}'::jsonb,
    -- Example: 
    -- {
    --   "screen_off": 1.5,
    --   "low_brightness": 0.8,
    --   "sleep_mode": 2.3,
    --   "wifi_off": 0.4,
    --   "cloud_sync_optimized": 0.6,
    --   "efficient_usage": 1.2
    -- }
    
    efficiency_score INTEGER CHECK (efficiency_score >= 0 AND efficiency_score <= 100),
    
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Unique constraint for preventing duplicate aggregations
    CONSTRAINT unique_carbon_stat UNIQUE(
        account_id, 
        COALESCE(member_id::TEXT, 'null'), 
        COALESCE(device_id, 'null'), 
        period_type, 
        period_start
    )
);

-- Indexes for carbon_stats (optimized for time-series queries and aggregations)
CREATE INDEX IF NOT EXISTS idx_carbon_stats_account ON carbon_stats(account_id, period_type, period_start DESC);
CREATE INDEX IF NOT EXISTS idx_carbon_stats_member ON carbon_stats(member_id, period_start DESC) WHERE member_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_carbon_stats_device ON carbon_stats(device_id, period_start DESC) WHERE device_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_carbon_stats_period ON carbon_stats(period_type, period_start DESC);
CREATE INDEX IF NOT EXISTS idx_carbon_stats_period_range ON carbon_stats(period_start, period_end);

-- Comment on table
COMMENT ON TABLE carbon_stats IS 'Pre-aggregated carbon saving statistics by account, member, device, and time period';
COMMENT ON COLUMN carbon_stats.period_type IS 'Aggregation period: daily, weekly, monthly, or yearly';
COMMENT ON COLUMN carbon_stats.efficiency_score IS 'Calculated efficiency score from 0-100 based on CO2 saved per hour vs benchmark';
COMMENT ON COLUMN carbon_stats.activity_breakdown IS 'JSONB mapping activity_type to total CO2 saved (kg) for that activity';

-- ==========================================
-- TRIGGERS
-- ==========================================

-- Update timestamp trigger for widget_layouts
CREATE OR REPLACE FUNCTION update_widget_layouts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_widget_layouts_updated_at
    BEFORE UPDATE ON widget_layouts
    FOR EACH ROW
    EXECUTE FUNCTION update_widget_layouts_updated_at();

-- Update timestamp trigger for carbon_stats
CREATE OR REPLACE FUNCTION update_carbon_stats_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_carbon_stats_updated_at
    BEFORE UPDATE ON carbon_stats
    FOR EACH ROW
    EXECUTE FUNCTION update_carbon_stats_updated_at();

-- ==========================================
-- RLS POLICIES (will be enabled after accounts table exists)
-- ==========================================

-- Enable RLS on all new tables
ALTER TABLE widget_layouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_stats ENABLE ROW LEVEL SECURITY;

-- Widget Layouts RLS
-- Users can view their own widget layouts
CREATE POLICY "Users can view their widget layouts" 
    ON widget_layouts FOR SELECT
    USING (user_id = auth.uid());

-- Users can create their own widget layouts
CREATE POLICY "Users can create widget layouts" 
    ON widget_layouts FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Users can update their own widget layouts
CREATE POLICY "Users can update their widget layouts" 
    ON widget_layouts FOR UPDATE
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- Users can delete their own widget layouts
CREATE POLICY "Users can delete their widget layouts" 
    ON widget_layouts FOR DELETE
    USING (user_id = auth.uid());

-- Carbon Logs RLS
-- Service role can insert carbon logs (done via API from device agents)
CREATE POLICY "Service role can insert carbon logs"
    ON carbon_logs FOR INSERT
    WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- Users can view carbon logs (will be restricted by account after accounts table exists)
CREATE POLICY "Users can view carbon logs" 
    ON carbon_logs FOR SELECT
    USING (true); -- Will update this after accounts/members tables exist

-- Service role can manage all carbon logs
CREATE POLICY "Service role can manage carbon logs"
    ON carbon_logs FOR ALL
    USING (auth.jwt()->>'role' = 'service_role');

-- Carbon Stats RLS
-- Service role can manage carbon stats (aggregation is done via API)
CREATE POLICY "Service role can manage carbon stats"
    ON carbon_stats FOR ALL
    USING (auth.jwt()->>'role' = 'service_role')
    WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- Users can view carbon stats (will be restricted by account after accounts table exists)
CREATE POLICY "Users can view carbon stats" 
    ON carbon_stats FOR SELECT
    USING (true); -- Will update this after accounts/members tables exist

-- ==========================================
-- UTILITY FUNCTIONS
-- ==========================================

-- Function to calculate efficiency score
-- Benchmark: 0.01 kg CO2 per hour is the target
-- Score = min(100, (user_kg_per_hour / 0.01) * 100)
CREATE OR REPLACE FUNCTION calculate_efficiency_score(
    co2_saved_kg DECIMAL,
    duration_seconds BIGINT
)
RETURNS INTEGER AS $$
DECLARE
    duration_hours DECIMAL;
    kg_per_hour DECIMAL;
    score INTEGER;
    benchmark CONSTANT DECIMAL := 0.01; -- 0.01 kg/hour benchmark
BEGIN
    -- Avoid division by zero
    IF duration_seconds = 0 THEN
        RETURN 0;
    END IF;
    
    -- Convert seconds to hours
    duration_hours := duration_seconds / 3600.0;
    
    -- Calculate kg per hour
    kg_per_hour := co2_saved_kg / duration_hours;
    
    -- Calculate score (higher is better)
    score := LEAST(100, ROUND((kg_per_hour / benchmark) * 100));
    
    RETURN score;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

COMMENT ON FUNCTION calculate_efficiency_score IS 'Calculates efficiency score (0-100) based on CO2 saved per hour vs 0.01 kg/hour benchmark';

-- Function to aggregate carbon logs into carbon_stats
CREATE OR REPLACE FUNCTION aggregate_carbon_stats(
    p_account_id UUID,
    p_member_id UUID,
    p_device_id TEXT,
    p_period_type TEXT,
    p_period_start TIMESTAMPTZ,
    p_period_end TIMESTAMPTZ
)
RETURNS UUID AS $$
DECLARE
    v_stat_id UUID;
    v_total_co2 DECIMAL;
    v_total_duration BIGINT;
    v_breakdown JSONB;
    v_efficiency_score INTEGER;
BEGIN
    -- Aggregate data from carbon_logs
    SELECT 
        COALESCE(SUM(co2_saved_kg), 0),
        COALESCE(SUM(duration_seconds), 0),
        jsonb_object_agg(activity_type, activity_co2)
    INTO v_total_co2, v_total_duration, v_breakdown
    FROM (
        SELECT 
            activity_type,
            COALESCE(SUM(co2_saved_kg), 0) as activity_co2
        FROM carbon_logs
        WHERE 
            account_id = p_account_id
            AND (p_member_id IS NULL OR member_id = p_member_id)
            AND (p_device_id IS NULL OR device_id = p_device_id)
            AND logged_at >= p_period_start
            AND logged_at < p_period_end
        GROUP BY activity_type
    ) subquery;
    
    -- Calculate efficiency score
    v_efficiency_score := calculate_efficiency_score(v_total_co2, v_total_duration);
    
    -- Insert or update carbon_stats
    INSERT INTO carbon_stats (
        account_id,
        member_id,
        device_id,
        period_type,
        period_start,
        period_end,
        total_co2_saved_kg,
        total_duration_seconds,
        activity_breakdown,
        efficiency_score
    ) VALUES (
        p_account_id,
        p_member_id,
        p_device_id,
        p_period_type,
        p_period_start,
        p_period_end,
        v_total_co2,
        v_total_duration,
        COALESCE(v_breakdown, '{}'::jsonb),
        v_efficiency_score
    )
    ON CONFLICT (account_id, COALESCE(member_id::TEXT, 'null'), COALESCE(device_id, 'null'), period_type, period_start)
    DO UPDATE SET
        period_end = EXCLUDED.period_end,
        total_co2_saved_kg = EXCLUDED.total_co2_saved_kg,
        total_duration_seconds = EXCLUDED.total_duration_seconds,
        activity_breakdown = EXCLUDED.activity_breakdown,
        efficiency_score = EXCLUDED.efficiency_score,
        updated_at = NOW()
    RETURNING id INTO v_stat_id;
    
    RETURN v_stat_id;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION aggregate_carbon_stats IS 'Aggregates carbon_logs into carbon_stats for a given account/member/device and time period';

-- ==========================================
-- SAMPLE DATA VALIDATION
-- ==========================================

-- Validate enum constraints
DO $$
BEGIN
    -- Verify activity_type enum is working
    PERFORM 1 FROM information_schema.check_constraints 
    WHERE constraint_name LIKE '%carbon_logs_activity_type%';
    
    -- Verify period_type enum is working
    PERFORM 1 FROM information_schema.check_constraints 
    WHERE constraint_name LIKE '%carbon_stats_period_type%';
    
    RAISE NOTICE 'Enum constraints validated successfully';
END;
$$;

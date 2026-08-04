-- ByeBut Remix - Screen Time Tracking
-- PostgreSQL / Supabase compatible
--
-- This migration adds support for tracking screen time on child devices.
-- Screen time sessions are reported by the device agent and aggregated by the backend.
--
-- Created: 2026-07-28
-- Version: 3.0

-- =============================================================================
-- SCREEN_TIME_SESSIONS TABLE
-- Stores individual screen time sessions reported by device agents
-- =============================================================================
CREATE TABLE screen_time_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
    
    -- Session data
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    duration_minutes INTEGER NOT NULL,
    
    -- Optional: active window/app
    active_window VARCHAR(255),
    app_name VARCHAR(100),
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT duration_positive CHECK (duration_minutes > 0),
    CONSTRAINT end_after_start CHECK (end_time > start_time)
);

CREATE INDEX idx_screen_time_sessions_device ON screen_time_sessions(child_device_id);
CREATE INDEX idx_screen_time_sessions_date ON screen_time_sessions(start_time DESC);
CREATE INDEX idx_screen_time_sessions_device_date ON screen_time_sessions(child_device_id, start_time DESC);

COMMENT ON TABLE screen_time_sessions IS 'Individual screen time sessions reported by device agents';
COMMENT ON COLUMN screen_time_sessions.duration_minutes IS 'Duration of the session in minutes';
COMMENT ON COLUMN screen_time_sessions.active_window IS 'Title of the active window during the session (optional)';
COMMENT ON COLUMN screen_time_sessions.app_name IS 'Name of the active application (optional)';

-- =============================================================================
-- SCREEN_TIME_DAILY_SUMMARY TABLE
-- Stores aggregated screen time data per device per day
-- =============================================================================
CREATE TABLE screen_time_daily_summary (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
    
    -- Date
    date DATE NOT NULL,
    
    -- Aggregated data
    total_minutes INTEGER NOT NULL DEFAULT 0,
    session_count INTEGER NOT NULL DEFAULT 0,
    
    -- Limits
    daily_limit_minutes INTEGER,
    limit_exceeded BOOLEAN DEFAULT FALSE,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(child_device_id, date),
    CONSTRAINT total_minutes_positive CHECK (total_minutes >= 0),
    CONSTRAINT session_count_positive CHECK (session_count >= 0)
);

CREATE INDEX idx_screen_time_daily_summary_device_date ON screen_time_daily_summary(child_device_id, date DESC);

COMMENT ON TABLE screen_time_daily_summary IS 'Aggregated screen time data per device per day';
COMMENT ON COLUMN screen_time_daily_summary.total_minutes IS 'Total screen time in minutes for the day';
COMMENT ON COLUMN screen_time_daily_summary.daily_limit_minutes IS 'Configured daily limit in minutes (optional)';
COMMENT ON COLUMN screen_time_daily_summary.limit_exceeded IS 'Whether the daily limit was exceeded';

-- =============================================================================
-- FUNCTIONS AND TRIGGERS
-- =============================================================================

-- Auto-update updated_at timestamp for screen_time_daily_summary
CREATE OR REPLACE FUNCTION update_screen_time_daily_summary_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_screen_time_daily_summary_updated_at
    BEFORE UPDATE ON screen_time_daily_summary
    FOR EACH ROW
    EXECUTE FUNCTION update_screen_time_daily_summary_updated_at();

-- Function to update or create daily summary when a session is inserted
CREATE OR REPLACE FUNCTION update_daily_summary_on_session_insert()
RETURNS TRIGGER AS $$
DECLARE
    summary_date DATE;
BEGIN
    summary_date := DATE(NEW.start_time);
    
    INSERT INTO screen_time_daily_summary (
        child_device_id,
        date,
        total_minutes,
        session_count,
        daily_limit_minutes,
        limit_exceeded
    )
    VALUES (
        NEW.child_device_id,
        summary_date,
        NEW.duration_minutes,
        1,
        NULL, -- Will be updated by separate logic
        FALSE
    )
    ON CONFLICT (child_device_id, date)
    DO UPDATE SET
        total_minutes = screen_time_daily_summary.total_minutes + NEW.duration_minutes,
        session_count = screen_time_daily_summary.session_count + 1,
        updated_at = NOW();
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_daily_summary_on_session_insert
    AFTER INSERT ON screen_time_sessions
    FOR EACH ROW
    EXECUTE FUNCTION update_daily_summary_on_session_insert();

-- Function to get screen time for a device on a specific date
CREATE OR REPLACE FUNCTION get_screen_time_for_date(p_device_id UUID, p_date DATE)
RETURNS TABLE (
    total_minutes INTEGER,
    session_count BIGINT,
    sessions JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COALESCE(s.total_minutes, 0) as total_minutes,
        COALESCE(s.session_count, 0) as session_count,
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'start_time', sess.start_time,
                        'end_time', sess.end_time,
                        'duration_minutes', sess.duration_minutes,
                        'active_window', sess.active_window,
                        'app_name', sess.app_name
                    )
                )
                FROM screen_time_sessions sess
                WHERE sess.child_device_id = p_device_id
                AND DATE(sess.start_time) = p_date
            ),
            '[]'::jsonb
        ) as sessions
    FROM screen_time_daily_summary s
    WHERE s.child_device_id = p_device_id
    AND s.date = p_date;
    
    -- If no summary exists, return zeros
    IF NOT FOUND THEN
        RETURN QUERY SELECT 0, 0, '[]'::jsonb;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to check if daily limit is exceeded
CREATE OR REPLACE FUNCTION check_daily_limit_exceeded(p_device_id UUID, p_date DATE)
RETURNS BOOLEAN AS $$
DECLARE
    limit_minutes INTEGER;
    total_minutes INTEGER;
BEGIN
    -- Get daily limit from child device settings (or from a future settings table)
    -- For MVP, we'll use a default limit of 120 minutes (2 hours)
    limit_minutes := COALESCE(
        (SELECT daily_limit_minutes FROM screen_time_daily_summary 
         WHERE child_device_id = p_device_id AND date = p_date),
        120
    );
    
    -- Get total minutes for the day
    total_minutes := COALESCE(
        (SELECT total_minutes FROM screen_time_daily_summary 
         WHERE child_device_id = p_device_id AND date = p_date),
        0
    );
    
    -- Update limit_exceeded flag
    UPDATE screen_time_daily_summary
    SET limit_exceeded = (total_minutes >= limit_minutes)
    WHERE child_device_id = p_device_id AND date = p_date;
    
    RETURN total_minutes >= limit_minutes;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- SECURITY POLICIES (Row Level Security)
-- =============================================================================

-- Enable RLS on screen_time_sessions
ALTER TABLE screen_time_sessions ENABLE ROW LEVEL SECURITY;

-- Parents can only see screen time sessions for their child devices
CREATE POLICY screen_time_sessions_select_own ON screen_time_sessions
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM child_devices 
            WHERE child_devices.id = screen_time_sessions.child_device_id 
            AND child_devices.parent_user_id = current_setting('app.user_id', TRUE)::UUID
        )
    );

-- Enable RLS on screen_time_daily_summary
ALTER TABLE screen_time_daily_summary ENABLE ROW LEVEL SECURITY;

-- Parents can only see daily summaries for their child devices
CREATE POLICY screen_time_daily_summary_select_own ON screen_time_daily_summary
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM child_devices 
            WHERE child_devices.id = screen_time_daily_summary.child_device_id 
            AND child_devices.parent_user_id = current_setting('app.user_id', TRUE)::UUID
        )
    );

-- Device agents can insert screen time sessions
CREATE POLICY screen_time_sessions_insert_device ON screen_time_sessions
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM child_devices 
            WHERE child_devices.id = screen_time_sessions.child_device_id 
            AND child_devices.device_id = current_setting('app.device_id', TRUE)
        )
    );

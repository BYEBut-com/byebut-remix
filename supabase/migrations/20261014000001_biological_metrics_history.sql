-- Biological Metrics History Table
-- Stores historical snapshots of biological system metrics
-- Retention: 90 days (managed via cron job)
-- Created: 2026-10-14
-- Purpose: Enable time-series analysis and performance trending

CREATE TABLE IF NOT EXISTS biological_metrics_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    system_type TEXT NOT NULL CHECK (system_type IN ('mitochondrial', 'octopus', 'shark', 'immune')),
    metrics_json JSONB NOT NULL DEFAULT '{}',
    efficiency_score DECIMAL(5, 2) CHECK (efficiency_score >= 0 AND efficiency_score <= 100),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance: order by most frequently queried column first
CREATE INDEX IF NOT EXISTS idx_bmh_timestamp ON biological_metrics_history(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_bmh_system_type ON biological_metrics_history(system_type);
CREATE INDEX IF NOT EXISTS idx_bmh_user_id ON biological_metrics_history(user_id);
-- Composite index for common filtering pattern
CREATE INDEX IF NOT EXISTS idx_bmh_user_system_time ON biological_metrics_history(user_id, system_type, timestamp DESC);

-- RLS: Each user sees only their own metrics
ALTER TABLE biological_metrics_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can insert metrics"
    ON biological_metrics_history FOR INSERT
    WITH CHECK (true);

CREATE POLICY "Users can view their own metrics"
    ON biological_metrics_history FOR SELECT
    USING (auth.uid()::uuid = user_id OR auth.jwt() ->> 'role' = 'admin');

-- Retention policy documentation
-- DELETE FROM biological_metrics_history WHERE created_at < NOW() - INTERVAL '90 days';
-- Run via pg_cron: SELECT cron.schedule('clean_bio_metrics', '0 2 * * *', 
--   'DELETE FROM biological_metrics_history WHERE created_at < NOW() - INTERVAL ''90 days''');

COMMENT ON TABLE biological_metrics_history IS 'Historical snapshots of biological system metrics (90-day retention)';
COMMENT ON COLUMN biological_metrics_history.metrics_json IS 'Complete metrics snapshot including energy efficiency, error rates, homeostasis, etc.';
COMMENT ON COLUMN biological_metrics_history.efficiency_score IS 'Normalized efficiency metric (0-100) for quick filtering';

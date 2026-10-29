-- Biological Alerts Table
-- Stores alerts triggered by threshold breaches in biological systems
-- Created: 2026-10-14
-- Purpose: Enable real-time alerting and historical audit trail of system anomalies

CREATE TABLE IF NOT EXISTS biological_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    alert_type TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'WARNING', 'INFO')),
    message TEXT NOT NULL,
    system_type TEXT CHECK (system_type IN ('mitochondrial', 'octopus', 'shark', 'immune')),
    metrics_snapshot JSONB DEFAULT '{}',
    auto_resolved BOOLEAN DEFAULT FALSE,
    resolved_at TIMESTAMPTZ,
    -- ✅ FIX 3: Ensure user_id is not null for audit trail
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes optimized for alert querying patterns
CREATE INDEX IF NOT EXISTS idx_ba_timestamp ON biological_alerts(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_ba_severity ON biological_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_ba_user_id ON biological_alerts(user_id);
-- Composite index for unresolved alerts query
CREATE INDEX IF NOT EXISTS idx_ba_unresolved ON biological_alerts(auto_resolved, timestamp DESC) 
    WHERE auto_resolved = FALSE;

-- RLS: Each user sees only their own alerts; admins see all
ALTER TABLE biological_alerts ENABLE ROW LEVEL SECURITY;

-- ✅ FIX 3: Add CHECK constraint to ensure service role inserts always have user_id
CREATE POLICY "Service role can insert alerts with valid user_id"
    ON biological_alerts FOR INSERT
    WITH CHECK (user_id IS NOT NULL);

CREATE POLICY "Users can view their own alerts"
    ON biological_alerts FOR SELECT
    USING (auth.uid()::uuid = user_id);

CREATE POLICY "Admins can view all alerts"
    ON biological_alerts FOR SELECT
    USING (auth.jwt() ->> 'role' = 'admin');

CREATE POLICY "Admins can update alerts"
    ON biological_alerts FOR UPDATE
    USING (auth.jwt() ->> 'role' = 'admin')
    WITH CHECK (auth.jwt() ->> 'role' = 'admin');

COMMENT ON TABLE biological_alerts IS 'Real-time alerts from biological system anomaly detection';
COMMENT ON COLUMN biological_alerts.severity IS 'Alert severity: CRITICAL (< 70% efficiency), WARNING (80-90% homeostasis), INFO (events)';
COMMENT ON COLUMN biological_alerts.metrics_snapshot IS 'Full system metrics at time of alert for investigation';
COMMENT ON COLUMN biological_alerts.auto_resolved IS 'TRUE if alert automatically cleared by recovery action';

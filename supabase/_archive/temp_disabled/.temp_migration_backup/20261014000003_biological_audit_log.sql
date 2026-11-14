-- Biological Audit Log Table
-- Comprehensive audit trail of all biological system actions
-- Retention: 1 year (managed via cron job)
-- Created: 2026-10-14
-- Purpose: Enable compliance, forensics, and system change tracking

CREATE TABLE IF NOT EXISTS biological_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    component TEXT NOT NULL CHECK (component IN ('mitochondrial', 'octopus', 'shark', 'immune', 'system')),
    details_json JSONB DEFAULT '{}',
    status TEXT NOT NULL CHECK (status IN ('success', 'failure', 'pending')),
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes optimized for audit log queries
CREATE INDEX IF NOT EXISTS idx_bal_timestamp ON biological_audit_log(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_bal_user_id ON biological_audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_bal_action ON biological_audit_log(action);
CREATE INDEX IF NOT EXISTS idx_bal_component ON biological_audit_log(component);
-- Composite index for user action history
CREATE INDEX IF NOT EXISTS idx_bal_user_action_time ON biological_audit_log(user_id, action, timestamp DESC);

-- RLS: Service role can insert; users see their own; admins see all
ALTER TABLE biological_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can insert audit logs"
    ON biological_audit_log FOR INSERT
    WITH CHECK (true);

CREATE POLICY "Users can view their own audit logs"
    ON biological_audit_log FOR SELECT
    USING (auth.uid()::uuid = user_id);

CREATE POLICY "Admins can view all audit logs"
    ON biological_audit_log FOR SELECT
    USING (auth.jwt() ->> 'role' = 'admin');

COMMENT ON TABLE biological_audit_log IS 'Audit trail of all biological system actions (1-year retention for compliance)';
COMMENT ON COLUMN biological_audit_log.action IS 'Type of action performed (apoptosis, scan, repair, etc.)';
COMMENT ON COLUMN biological_audit_log.component IS 'Which biological subsystem executed the action';
COMMENT ON COLUMN biological_audit_log.details_json IS 'Contextual details: parameters, results, error messages';
COMMENT ON COLUMN biological_audit_log.status IS 'Outcome: success, failure, or pending (for retried actions)';
COMMENT ON COLUMN biological_audit_log.ip_address IS 'Client IP for security investigation (NULL for service-initiated actions)';

-- Retention policy documentation
-- DELETE FROM biological_audit_log WHERE created_at < NOW() - INTERVAL '1 year';
-- Run via pg_cron: SELECT cron.schedule('clean_bio_audit', '0 3 * * *', 
--   'DELETE FROM biological_audit_log WHERE created_at < NOW() - INTERVAL ''1 year''');

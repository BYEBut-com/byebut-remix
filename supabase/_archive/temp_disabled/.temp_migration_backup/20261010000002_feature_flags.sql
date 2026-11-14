-- Feature Flags System
-- Allows safe rollouts and A/B testing of new features
-- Created: 2026-10-10
-- Purpose: Enable feature flags with gradual rollout support

CREATE TABLE IF NOT EXISTS feature_flags (
    name TEXT PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT false,
    percentage INTEGER NOT NULL DEFAULT 0 CHECK (percentage >= 0 AND percentage <= 100),
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS: Only admins can modify feature flags (all users can read)
ALTER TABLE feature_flags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view feature flags"
    ON feature_flags FOR SELECT
    USING (true);

CREATE POLICY "Admins can insert feature flags"
    ON feature_flags FOR INSERT
    WITH CHECK (auth.jwt() ->> 'role' = 'admin');

CREATE POLICY "Admins can update feature flags"
    ON feature_flags FOR UPDATE
    USING (auth.jwt() ->> 'role' = 'admin');

CREATE POLICY "Admins can delete feature flags"
    ON feature_flags FOR DELETE
    USING (auth.jwt() ->> 'role' = 'admin');

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_feature_flags_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER feature_flags_updated_at
    BEFORE UPDATE ON feature_flags
    FOR EACH ROW
    EXECUTE FUNCTION update_feature_flags_updated_at();

-- Insert default feature flags
INSERT INTO feature_flags (name, enabled, percentage, description) VALUES
    ('autonomous_agent', false, 0, 'Autonomous Development Agent (full-stack app generation)'),
    ('drp_orchestrator', true, 100, 'Disaster Recovery Orchestrator'),
    ('esg_reporting', true, 100, 'ESG Reporting Engine (GRI 305, SASB, TCFD)'),
    ('biomimesis', false, 0, 'Biomimesis Simulator (shark immune, octopus brain)'),
    ('nuclear_iaea', false, 0, 'Nuclear IAEA Integration (NECT, NWI, NMS, NSI)')
ON CONFLICT (name) DO NOTHING;

-- Comment
COMMENT ON TABLE feature_flags IS 'Feature flags for safe rollouts and A/B testing';

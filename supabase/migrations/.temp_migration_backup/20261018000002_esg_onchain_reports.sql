-- ESG Onchain Reports Migration for ByeBut Chain L1
-- Created: 2026-10-18
-- Purpose: Off-chain backup for blockchain ESG reports

-- Table: blockchain_esg_reports
CREATE TABLE IF NOT EXISTS blockchain_esg_reports (
    report_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_id TEXT NOT NULL,
    standard TEXT NOT NULL,
    period_start BIGINT NOT NULL,
    period_end BIGINT NOT NULL,
    period_label TEXT NOT NULL,
    report_data JSONB NOT NULL,
    report_hash BYTEA NOT NULL,
    merkle_root BYTEA,
    block_number BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_blockchain_esg_reports_entity_id ON blockchain_esg_reports(entity_id);
CREATE INDEX IF NOT EXISTS idx_blockchain_esg_reports_standard ON blockchain_esg_reports(standard);
CREATE INDEX IF NOT EXISTS idx_blockchain_esg_reports_period ON blockchain_esg_reports(period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_blockchain_esg_reports_block_number ON blockchain_esg_reports(block_number);

-- Row Level Security (RLS) policies
ALTER TABLE blockchain_esg_reports ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read reports for their own entities
CREATE POLICY "Users can read own entity reports"
    ON blockchain_esg_reports
    FOR SELECT
    USING (
        auth.uid() IN (
            SELECT user_id FROM devices_unified WHERE entity_id = blockchain_esg_reports.entity_id
        )
    );

-- Policy: Service role can read all reports
CREATE POLICY "Service role can read all reports"
    ON blockchain_esg_reports
    FOR SELECT
    TO service_role
    USING (true);

-- Policy: Service role can insert reports
CREATE POLICY "Service role can insert reports"
    ON blockchain_esg_reports
    FOR INSERT
    TO service_role
    WITH CHECK (true);

-- Function: Insert ESG report
CREATE OR REPLACE FUNCTION insert_blockchain_esg_report(
    p_entity_id TEXT,
    p_standard TEXT,
    p_period_start BIGINT,
    p_period_end BIGINT,
    p_period_label TEXT,
    p_report_data JSONB,
    p_report_hash BYTEA,
    p_merkle_root BYTEA,
    p_block_number BIGINT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_report_id UUID;
BEGIN
    INSERT INTO blockchain_esg_reports (
        entity_id,
        standard,
        period_start,
        period_end,
        period_label,
        report_data,
        report_hash,
        merkle_root,
        block_number
    )
    VALUES (
        p_entity_id,
        p_standard,
        p_period_start,
        p_period_end,
        p_period_label,
        p_report_data,
        p_report_hash,
        p_merkle_root,
        p_block_number
    )
    RETURNING report_id INTO v_report_id;

    RETURN v_report_id;
END;
$$;

-- Function: Get ESG reports by entity
CREATE OR REPLACE FUNCTION get_esg_reports_by_entity(
    p_entity_id TEXT
)
RETURNS TABLE (
    report_id UUID,
    entity_id TEXT,
    standard TEXT,
    period_start BIGINT,
    period_end BIGINT,
    period_label TEXT,
    report_data JSONB,
    report_hash BYTEA,
    merkle_root BYTEA,
    block_number BIGINT,
    created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT
        report_id,
        entity_id,
        standard,
        period_start,
        period_end,
        period_label,
        report_data,
        report_hash,
        merkle_root,
        block_number,
        created_at
    FROM blockchain_esg_reports
    WHERE entity_id = p_entity_id
    ORDER BY period_start DESC;
$$;

-- Function: Get ESG reports by standard
CREATE OR REPLACE FUNCTION get_esg_reports_by_standard(
    p_standard TEXT
)
RETURNS TABLE (
    report_id UUID,
    entity_id TEXT,
    standard TEXT,
    period_start BIGINT,
    period_end BIGINT,
    period_label TEXT,
    report_data JSONB,
    report_hash BYTEA,
    merkle_root BYTEA,
    block_number BIGINT,
    created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT
        report_id,
        entity_id,
        standard,
        period_start,
        period_end,
        period_label,
        report_data,
        report_hash,
        merkle_root,
        block_number,
        created_at
    FROM blockchain_esg_reports
    WHERE standard = p_standard
    ORDER BY period_start DESC;
$$;

-- Function: Get ESG reports summary
CREATE OR REPLACE FUNCTION get_esg_reports_summary()
RETURNS TABLE (
    standard TEXT,
    report_count BIGINT,
    latest_report_date TIMESTAMPTZ,
    total_entities BIGINT
)
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT
        standard,
        COUNT(*) as report_count,
        MAX(created_at) as latest_report_date,
        COUNT(DISTINCT entity_id) as total_entities
    FROM blockchain_esg_reports
    GROUP BY standard
    ORDER BY report_count DESC;
$$;

-- Grant permissions
GRANT USAGE ON SCHEMA public TO anon_users, authenticated;
GRANT SELECT ON blockchain_esg_reports TO anon_users, authenticated;
GRANT EXECUTE ON FUNCTION insert_blockchain_esg_report TO authenticated;
GRANT EXECUTE ON FUNCTION get_esg_reports_by_entity TO authenticated;
GRANT EXECUTE ON FUNCTION get_esg_reports_by_standard TO authenticated;
GRANT EXECUTE ON FUNCTION get_esg_reports_summary TO authenticated;

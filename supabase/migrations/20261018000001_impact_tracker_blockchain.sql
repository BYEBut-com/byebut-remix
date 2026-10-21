-- Impact Tracker Blockchain Integration
-- Off-chain backup table for blockchain impact proofs
-- Migration: 20261018000001_impact_tracker_blockchain.sql

-- Create blockchain_impact_proofs table for off-chain backup
CREATE TABLE IF NOT EXISTS blockchain_impact_proofs (
    proof_id TEXT PRIMARY KEY,
    device_id TEXT NOT NULL,
    impact_type TEXT NOT NULL CHECK (impact_type IN ('Carbon', 'Energy', 'Wellness', 'Esg', 'ScreenTime')),
    value REAL NOT NULL CHECK (value >= 0),
    timestamp INTEGER NOT NULL,
    signature BYTEA NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}',
    block_number INTEGER,
    merkle_root BYTEA,
    created_at INTEGER DEFAULT (strftime('%s', 'now')),
    updated_at INTEGER DEFAULT (strftime('%s', 'now')),

    -- Foreign key to devices_unified
    CONSTRAINT fk_device
        FOREIGN KEY (device_id)
        REFERENCES devices_unified(device_id)
        ON DELETE CASCADE
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_blockchain_impact_proofs_device_id
    ON blockchain_impact_proofs(device_id);

CREATE INDEX IF NOT EXISTS idx_blockchain_impact_proofs_impact_type
    ON blockchain_impact_proofs(impact_type);

CREATE INDEX IF NOT EXISTS idx_blockchain_impact_proofs_timestamp
    ON blockchain_impact_proofs(timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_blockchain_impact_proofs_block_number
    ON blockchain_impact_proofs(block_number);

-- Composite index for common queries
CREATE INDEX IF NOT EXISTS idx_blockchain_impact_proofs_device_type_timestamp
    ON blockchain_impact_proofs(device_id, impact_type, timestamp DESC);

-- Enable Row Level Security
ALTER TABLE blockchain_impact_proofs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Service role can do everything
CREATE POLICY "Service role can do anything"
    ON blockchain_impact_proofs
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Authenticated users can read proofs for their own devices
CREATE POLICY "Users can read own device proofs"
    ON blockchain_impact_proofs
    FOR SELECT
    TO authenticated
    USING (
        device_id IN (
            SELECT device_id FROM devices_unified
            WHERE owner_id = auth.uid()
        )
    );

-- Authenticated users can insert proofs for their own devices
CREATE POLICY "Users can insert own device proofs"
    ON blockchain_impact_proofs
    FOR INSERT
    TO authenticated
    WITH CHECK (
        device_id IN (
            SELECT device_id FROM devices_unified
            WHERE owner_id = auth.uid()
        )
    );

-- Organization members can read proofs for organization devices
CREATE POLICY "Organization members can read org proofs"
    ON blockchain_impact_proofs
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM devices_unified du
            JOIN organization_members om ON du.owner_id = om.user_id
            WHERE du.device_id = blockchain_impact_proofs.device_id
            AND om.organization_id = (
                SELECT organization_id FROM organization_members
                WHERE user_id = auth.uid()
                LIMIT 1
            )
        )
    );

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_blockchain_impact_proofs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = strftime('%s', 'now');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at
CREATE TRIGGER blockchain_impact_proofs_updated_at
    BEFORE UPDATE ON blockchain_impact_proofs
    FOR EACH ROW
    EXECUTE FUNCTION update_blockchain_impact_proofs_updated_at();

-- Function to get total impact by device
CREATE OR REPLACE FUNCTION get_total_impact_by_device(p_device_id TEXT)
RETURNS REAL AS $$
    SELECT COALESCE(SUM(value), 0)
    FROM blockchain_impact_proofs
    WHERE device_id = p_device_id;
$$ LANGUAGE sql STABLE;

-- Function to get total impact by type
CREATE OR REPLACE FUNCTION get_total_impact_by_type(p_impact_type TEXT)
RETURNS REAL AS $$
    SELECT COALESCE(SUM(value), 0)
    FROM blockchain_impact_proofs
    WHERE impact_type = p_impact_type;
$$ LANGUAGE sql STABLE;

-- Function to get impact proofs for a time range
CREATE OR REPLACE FUNCTION get_impact_proofs_by_time_range(
    p_start_timestamp INTEGER,
    p_end_timestamp INTEGER
)
RETURNS TABLE (
    proof_id TEXT,
    device_id TEXT,
    impact_type TEXT,
    value REAL,
    timestamp INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        bip.proof_id,
        bip.device_id,
        bip.impact_type,
        bip.value,
        bip.timestamp
    FROM blockchain_impact_proofs bip
    WHERE bip.timestamp >= p_start_timestamp
    AND bip.timestamp <= p_end_timestamp
    ORDER BY bip.timestamp DESC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Comments for documentation
COMMENT ON TABLE blockchain_impact_proofs IS 'Off-chain backup table for blockchain impact proofs from ByeBut Chain L1';
COMMENT ON COLUMN blockchain_impact_proofs.proof_id IS 'Unique identifier for the impact proof';
COMMENT ON COLUMN blockchain_impact_proofs.device_id IS 'Device identifier (from devices_unified)';
COMMENT ON COLUMN blockchain_impact_proofs.impact_type IS 'Type of impact (Carbon, Energy, Wellness, Esg, ScreenTime)';
COMMENT ON COLUMN blockchain_impact_proofs.value IS 'Numeric value of impact (unit depends on impact_type)';
COMMENT ON COLUMN blockchain_impact_proofs.timestamp IS 'UNIX timestamp when proof was generated';
COMMENT ON COLUMN blockchain_impact_proofs.signature IS 'HMAC-SHA256 signature verifying proof authenticity';
COMMENT ON COLUMN blockchain_impact_proofs.metadata IS 'Additional metadata for audit trail (JSONB)';
COMMENT ON COLUMN blockchain_impact_proofs.block_number IS 'Block number where proof was included (optional)';
COMMENT ON COLUMN blockchain_impact_proofs.merkle_root IS 'Merkle root hash for batch verification (optional)';

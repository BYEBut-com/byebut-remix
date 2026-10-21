-- Carbon Credits Migration for ByeBut Chain L1
-- Created: 2026-10-18
-- Purpose: Off-chain backup for blockchain carbon credits

-- Table: blockchain_carbon_credits
CREATE TABLE IF NOT EXISTS blockchain_carbon_credits (
    credit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    standard TEXT NOT NULL,
    methodology_id TEXT NOT NULL,
    amount_tonnes REAL NOT NULL,
    vintage_year INTEGER NOT NULL,
    project_id TEXT NOT NULL,
    verifier_id TEXT NOT NULL,
    owner_address TEXT NOT NULL,
    minted_at BIGINT NOT NULL,
    expiration_date BIGINT,
    retired BOOLEAN DEFAULT FALSE,
    retired_at BIGINT,
    retirement_reason TEXT,
    metadata JSONB NOT NULL,
    block_number BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_carbon_credits_owner ON blockchain_carbon_credits(owner_address);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_standard ON blockchain_carbon_credits(standard);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_project ON blockchain_carbon_credits(project_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_block_number ON blockchain_carbon_credits(block_number);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_retired ON blockchain_carbon_credits(retired);

-- Row Level Security (RLS) policies
ALTER TABLE blockchain_carbon_credits ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read their own carbon credits
CREATE POLICY "Users can read own carbon credits"
    ON blockchain_carbon_credits
    FOR SELECT
    USING (
        owner_address IN (
            SELECT wallet_address FROM devices_unified WHERE user_id = auth.uid()
        )
    );

-- Policy: Service role can read all credits
CREATE POLICY "Service role can read all credits"
    ON blockchain_carbon_credits
    FOR SELECT
    TO service_role
    USING (true);

-- Policy: Service role can insert credits
CREATE POLICY "Service role can insert credits"
    ON blockchain_carbon_credits
    FOR INSERT
    TO service_role
    WITH CHECK (true);

-- Policy: Service role can update credits
CREATE POLICY "Service role can update credits"
    ON blockchain_carbon_credits
    FOR UPDATE
    TO service_role
    WITH CHECK (true);

-- Function: Insert carbon credit
CREATE OR REPLACE FUNCTION insert_blockchain_carbon_credit(
    p_standard TEXT,
    p_methodology_id TEXT,
    p_amount_tonnes REAL,
    p_vintage_year INTEGER,
    p_project_id TEXT,
    p_verifier_id TEXT,
    p_owner_address TEXT,
    p_minted_at BIGINT,
    p_expiration_date BIGINT,
    p_metadata JSONB,
    p_block_number BIGINT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_credit_id UUID;
BEGIN
    INSERT INTO blockchain_carbon_credits (
        standard,
        methodology_id,
        amount_tonnes,
        vintage_year,
        project_id,
        verifier_id,
        owner_address,
        minted_at,
        expiration_date,
        metadata,
        block_number
    )
    VALUES (
        p_standard,
        p_methodology_id,
        p_amount_tonnes,
        p_vintage_year,
        p_project_id,
        p_verifier_id,
        p_owner_address,
        p_minted_at,
        p_expiration_date,
        p_metadata,
        p_block_number
    )
    RETURNING credit_id INTO v_credit_id;

    RETURN v_credit_id;
END;
$$;

-- Function: Get carbon credits by owner
CREATE OR REPLACE FUNCTION get_carbon_credits_by_owner(
    p_owner_address TEXT
)
RETURNS TABLE (
    credit_id UUID,
    standard TEXT,
    methodology_id TEXT,
    amount_tonnes REAL,
    vintage_year INTEGER,
    project_id TEXT,
    verifier_id TEXT,
    owner_address TEXT,
    minted_at BIGINT,
    expiration_date BIGINT,
    retired BOOLEAN,
    retired_at BIGINT,
    retirement_reason TEXT,
    metadata JSONB,
    block_number BIGINT,
    created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT
        credit_id,
        standard,
        methodology_id,
        amount_tonnes,
        vintage_year,
        project_id,
        verifier_id,
        owner_address,
        minted_at,
        expiration_date,
        retired,
        retired_at,
        retirement_reason,
        metadata,
        block_number,
        created_at
    FROM blockchain_carbon_credits
    WHERE owner_address = p_owner_address
    ORDER BY minted_at DESC;
$$;

-- Function: Get carbon credits by standard
CREATE OR REPLACE FUNCTION get_carbon_credits_by_standard(
    p_standard TEXT
)
RETURNS TABLE (
    credit_id UUID,
    standard TEXT,
    methodology_id TEXT,
    amount_tonnes REAL,
    vintage_year INTEGER,
    project_id TEXT,
    verifier_id TEXT,
    owner_address TEXT,
    minted_at BIGINT,
    expiration_date BIGINT,
    retired BOOLEAN,
    retired_at BIGINT,
    retirement_reason TEXT,
    metadata JSONB,
    block_number BIGINT,
    created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT
        credit_id,
        standard,
        methodology_id,
        amount_tonnes,
        vintage_year,
        project_id,
        verifier_id,
        owner_address,
        minted_at,
        expiration_date,
        retired,
        retired_at,
        retirement_reason,
        metadata,
        block_number,
        created_at
    FROM blockchain_carbon_credits
    WHERE standard = p_standard
    ORDER BY minted_at DESC;
$$;

-- Function: Get total carbon credits by standard
CREATE OR REPLACE FUNCTION get_total_carbon_credits_by_standard(
    p_standard TEXT
)
RETURNS REAL
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT COALESCE(SUM(amount_tonnes), 0.0)
    FROM blockchain_carbon_credits
    WHERE standard = p_standard
    AND retired = FALSE;
$$;

-- Function: Get carbon credits summary
CREATE OR REPLACE FUNCTION get_carbon_credits_summary()
RETURNS TABLE (
    standard TEXT,
    total_credits REAL,
    total_value REAL,
    credits_count BIGINT,
    active_credits BIGINT,
    retired_credits BIGINT
)
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT
        standard,
        COALESCE(SUM(amount_tonnes), 0.0) as total_credits,
        COALESCE(SUM(amount_tonnes * 10.0), 0.0) as total_value, -- Assume $10/tonne
        COUNT(*) as credits_count,
        COUNT(*) FILTER (WHERE retired = FALSE) as active_credits,
        COUNT(*) FILTER (WHERE retired = TRUE) as retired_credits
    FROM blockchain_carbon_credits
    GROUP BY standard
    ORDER BY total_credits DESC;
$$;

-- Grant permissions
GRANT USAGE ON SCHEMA public TO anon_users, authenticated;
GRANT SELECT ON blockchain_carbon_credits TO anon_users, authenticated;
GRANT EXECUTE ON FUNCTION insert_blockchain_carbon_credit TO authenticated;
GRANT EXECUTE ON FUNCTION get_carbon_credits_by_owner TO authenticated;
GRANT EXECUTE ON FUNCTION get_carbon_credits_by_standard TO authenticated;
GRANT EXECUTE ON FUNCTION get_total_carbon_credits_by_standard TO authenticated;
GRANT EXECUTE ON FUNCTION get_carbon_credits_summary TO authenticated;

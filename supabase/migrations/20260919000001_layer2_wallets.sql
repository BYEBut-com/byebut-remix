-- Layer 2 Wallet Tables for $BYE Token
-- Migration: 20260919000001
-- Purpose: Store wallet addresses and Layer 2 state references

-- Table: bye_wallets
-- Stores wallet addresses linked to users and Layer 2 state
CREATE TABLE IF NOT EXISTS bye_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    wallet_address TEXT NOT NULL UNIQUE,
    balance NUMERIC(18, 6) NOT NULL DEFAULT 0,
    staked NUMERIC(18, 6) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT positive_balance CHECK (balance >= 0),
    CONSTRAINT positive_staked CHECK (staked >= 0)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_bye_wallets_user_id ON bye_wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_bye_wallets_address ON bye_wallets(wallet_address);

-- Table: layer2_state_snapshots
-- Stores Merkle root snapshots for Layer 2 state verification
CREATE TABLE IF NOT EXISTS layer2_state_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merkle_root TEXT NOT NULL,
    block_number BIGINT NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    wallet_count INTEGER NOT NULL DEFAULT 0,
    total_supply NUMERIC(18, 6) NOT NULL DEFAULT 0,
    
    -- Constraints
    UNIQUE (block_number)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_layer2_state_block_number ON layer2_state_snapshots(block_number);
CREATE INDEX IF NOT EXISTS idx_layer2_state_timestamp ON layer2_state_snapshots(timestamp DESC);

-- Table: layer2_bridge_receipts
-- Stores cryptographic receipts for bridge operations between Layer 2 and off-chain
CREATE TABLE IF NOT EXISTS layer2_bridge_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_hash TEXT NOT NULL UNIQUE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    wallet_address TEXT NOT NULL,
    bridge_type TEXT NOT NULL CHECK (bridge_type IN ('deposit', 'withdraw', 'sync')),
    amount NUMERIC(18, 6),
    merkle_root TEXT NOT NULL,
    layer2_tx_hash TEXT,
    offchain_tx_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ,
    
    -- Constraints
    CONSTRAINT positive_amount CHECK (amount >= 0)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_layer2_bridge_receipt_hash ON layer2_bridge_receipts(receipt_hash);
CREATE INDEX IF NOT EXISTS idx_layer2_bridge_user_id ON layer2_bridge_receipts(user_id);
CREATE INDEX IF NOT EXISTS idx_layer2_bridge_wallet ON layer2_bridge_receipts(wallet_address);
CREATE INDEX IF NOT EXISTS idx_layer2_bridge_status ON layer2_bridge_receipts(status);

-- Table: layer2_fraud_proofs
-- Stores fraud proofs for challenging invalid state transitions
CREATE TABLE IF NOT EXISTS layer2_fraud_proofs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transition_index BIGINT NOT NULL,
    challenger_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    proof_data JSONB NOT NULL,
    is_valid BOOLEAN,
    verified_at TIMESTAMPTZ,
    reward_amount NUMERIC(18, 6),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Constraints
    UNIQUE (transition_index)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_layer2_fraud_transition ON layer2_fraud_proofs(transition_index);
CREATE INDEX IF NOT EXISTS idx_layer2_fraud_challenger ON layer2_fraud_proofs(challenger_user_id);

-- Row Level Security (RLS)
ALTER TABLE bye_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE layer2_state_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE layer2_bridge_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE layer2_fraud_proofs ENABLE ROW LEVEL SECURITY;

-- RLS Policies for bye_wallets
-- Users can only see their own wallets
CREATE POLICY "Users can view own wallets"
    ON bye_wallets FOR SELECT
    USING (auth.uid() = user_id);

-- Service role can insert/update wallets
CREATE POLICY "Service role can manage wallets"
    ON bye_wallets FOR ALL
    TO service_role
    USING (true);

-- RLS Policies for layer2_state_snapshots
-- Public can read state snapshots (for verification)
CREATE POLICY "Public can read state snapshots"
    ON layer2_state_snapshots FOR SELECT
    TO anon, authenticated
    USING (true);

-- Service role can insert snapshots
CREATE POLICY "Service role can insert snapshots"
    ON layer2_state_snapshots FOR INSERT
    TO service_role
    WITH CHECK (true);

-- RLS Policies for layer2_bridge_receipts
-- Users can view their own bridge receipts
CREATE POLICY "Users can view own bridge receipts"
    ON layer2_bridge_receipts FOR SELECT
    USING (auth.uid() = user_id);

-- Service role can manage bridge receipts
CREATE POLICY "Service role can manage bridge receipts"
    ON layer2_bridge_receipts FOR ALL
    TO service_role
    USING (true);

-- RLS Policies for layer2_fraud_proofs
-- Users can view their own fraud proofs
CREATE POLICY "Users can view own fraud proofs"
    ON layer2_fraud_proofs FOR SELECT
    USING (auth.uid() = challenger_user_id);

-- Service role can manage fraud proofs
CREATE POLICY "Service role can manage fraud proofs"
    ON layer2_fraud_proofs FOR ALL
    TO service_role
    USING (true);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_bye_wallets_updated_at
    BEFORE UPDATE ON bye_wallets
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE bye_wallets IS 'Custodial wallets for $BYE token Layer 2';
COMMENT ON TABLE layer2_state_snapshots IS 'Merkle root snapshots for Layer 2 state verification';
COMMENT ON TABLE layer2_bridge_receipts IS 'Cryptographic receipts for Layer 2 bridge operations';
COMMENT ON TABLE layer2_fraud_proofs IS 'Fraud proofs for challenging invalid state transitions';

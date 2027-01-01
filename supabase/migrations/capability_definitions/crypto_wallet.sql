-- Capability: crypto_wallet
-- Purpose: Base tables for Web3 / blockchain wallet integration
-- Status: Reference template (inject into generated app schema)

-- Table: user_wallets
-- Stores connected wallet addresses and metadata
CREATE TABLE IF NOT EXISTS user_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wallet_address TEXT NOT NULL,
  chain_id INTEGER NOT NULL, -- 1=Ethereum, 137=Polygon, etc.
  wallet_type TEXT NOT NULL, -- 'metamask' | 'walletconnect' | 'coinbase' | 'ledger'
  verified BOOLEAN DEFAULT false,
  verification_signature TEXT,
  verification_message TEXT,
  verified_at TIMESTAMPTZ,
  balance_cached NUMERIC(38,18), -- last known balance
  balance_cached_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, wallet_address, chain_id)
);

CREATE INDEX idx_user_wallets_user_id ON user_wallets(user_id);
CREATE INDEX idx_user_wallets_wallet_address ON user_wallets(wallet_address);
CREATE INDEX idx_user_wallets_chain_id ON user_wallets(chain_id);

ALTER TABLE user_wallets ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_own_wallets ON user_wallets
  USING (user_id = auth.uid());

-- Table: wallet_transactions
-- Audit log of transactions initiated through the app
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES user_wallets(id) ON DELETE CASCADE,
  transaction_hash TEXT UNIQUE,
  chain_id INTEGER NOT NULL,
  to_address TEXT NOT NULL,
  amount NUMERIC(38,18) NOT NULL,
  token_contract TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'confirmed' | 'failed' | 'cancelled'
  block_number BIGINT,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_wallet_transactions_user_id ON wallet_transactions(user_id);
CREATE INDEX idx_wallet_transactions_wallet_id ON wallet_transactions(wallet_id);
CREATE INDEX idx_wallet_transactions_tx_hash ON wallet_transactions(transaction_hash);
CREATE INDEX idx_wallet_transactions_status ON wallet_transactions(status);

ALTER TABLE wallet_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_own_transactions ON wallet_transactions
  USING (user_id = auth.uid());

-- Table: wallet_nft_holdings
-- Track NFT ownership for asset-gated features
CREATE TABLE IF NOT EXISTS wallet_nft_holdings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES user_wallets(id) ON DELETE CASCADE,
  contract_address TEXT NOT NULL,
  token_id TEXT NOT NULL,
  chain_id INTEGER NOT NULL,
  collection_name TEXT,
  metadata_uri TEXT,
  discovered_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(wallet_id, contract_address, token_id)
);

CREATE INDEX idx_wallet_nft_holdings_user_id ON wallet_nft_holdings(user_id);
CREATE INDEX idx_wallet_nft_holdings_contract_address ON wallet_nft_holdings(contract_address);

ALTER TABLE wallet_nft_holdings ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_own_nfts ON wallet_nft_holdings
  USING (user_id = auth.uid());

-- Function: Verify wallet signature (called by backend)
CREATE OR REPLACE FUNCTION verify_wallet_signature(
  wallet_address TEXT,
  message TEXT,
  signature TEXT,
  chain_id INT
) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
BEGIN
  -- In production: call ecrecover via external service or Rust bridge
  -- This is a placeholder; actual implementation requires cryptographic library
  RETURN false;
END;
$$;

-- Function: Get user's NFT collections (helper)
CREATE OR REPLACE FUNCTION get_user_nft_collections(user_id_param UUID)
RETURNS TABLE (
  collection_name TEXT,
  contract_address TEXT,
  count BIGINT,
  chain_id INTEGER
) LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    wnh.collection_name,
    wnh.contract_address,
    COUNT(*)::BIGINT,
    wnh.chain_id
  FROM wallet_nft_holdings wnh
  WHERE wnh.user_id = user_id_param
  GROUP BY wnh.collection_name, wnh.contract_address, wnh.chain_id;
END;
$$;

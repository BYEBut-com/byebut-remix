-- Migration: nft_achievements table with RLS by user_id
-- Task: 20.1 Migración `nft_achievements` con RLS por `user_id`
-- Validates Requirements: 5.2

-- Create the nft_achievements table
CREATE TABLE IF NOT EXISTS nft_achievements (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id          TEXT UNIQUE,                         -- blockchain token ID; null until minted on-chain
  user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_type  TEXT NOT NULL CHECK (achievement_type IN (
    'curfew_streak',
    'screen_time_reduction',
    'content_compliance_streak',
    'wellness_challenge'
  )),
  verified_data_hash TEXT NOT NULL,                      -- hash of verification metadata
  minted_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  on_chain_tx       TEXT,                                -- nullable; null if NEXT_PUBLIC_BLOCKCHAIN_ENABLED=false (off-chain mode)
  is_listed         BOOLEAN NOT NULL DEFAULT false,
  listing_price_bye NUMERIC(18,6),                       -- nullable; price in $BYE if listed for sale
  is_retired        BOOLEAN NOT NULL DEFAULT false       -- true if NFT has been retired (e.g., used for carbon credit)
);

-- Create index on user_id for RLS enforcement and fast queries
CREATE INDEX IF NOT EXISTS nft_achievements_user_id_idx 
  ON nft_achievements(user_id);

-- Create index on minted_at for time-range queries (e.g., "achievements this month")
CREATE INDEX IF NOT EXISTS nft_achievements_minted_at_idx 
  ON nft_achievements(minted_at DESC);

-- Create composite index for common query patterns (user achievements ordered by date)
CREATE INDEX IF NOT EXISTS nft_achievements_user_minted_idx 
  ON nft_achievements(user_id, minted_at DESC);

-- Enable Row Level Security
ALTER TABLE nft_achievements ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only SELECT their own NFTs
CREATE POLICY nft_achievements_select_own ON nft_achievements
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can UPDATE their own NFTs (e.g., list for sale, retire)
CREATE POLICY nft_achievements_update_own ON nft_achievements
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: Only service_role can INSERT new NFTs (via backend minting service)
CREATE POLICY nft_achievements_insert_service_role ON nft_achievements
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

-- Policy: Prevent DELETE by users and even service_role (NFTs are immutable)
CREATE POLICY nft_achievements_no_delete ON nft_achievements
  FOR DELETE
  USING (false);

-- Add comments for documentation
COMMENT ON TABLE nft_achievements IS
  'Stores metadata for NFT achievements representing milestones in wellness and digital wellbeing.
   Requirement 5.2: Each NFT is linked to a user and can be minted on-chain (Solana) or stored off-chain.
   Requirement 5.1: NFTs are acuñados when users reach verified milestones (curfew streaks, screen time reduction, etc.).
   Requirement 5.5: Can be listed for sale in the marketplace at a price in $BYE tokens.';

COMMENT ON COLUMN nft_achievements.token_id IS
  'Unique blockchain token ID from Solana (if NEXT_PUBLIC_BLOCKCHAIN_ENABLED=true); null if off-chain mode';

COMMENT ON COLUMN nft_achievements.verified_data_hash IS
  'SHA-256 or similar hash of the verification data that authorized this achievement (e.g., curfew compliance log)';

COMMENT ON COLUMN nft_achievements.on_chain_tx IS
  'Solana transaction hash if this NFT was minted on-chain; null if NEXT_PUBLIC_BLOCKCHAIN_ENABLED=false';

COMMENT ON COLUMN nft_achievements.is_listed IS
  'true if this NFT is currently listed for sale in the marketplace; false if held by owner';

COMMENT ON COLUMN nft_achievements.listing_price_bye IS
  'Price in $BYE tokens if is_listed=true; null if not for sale';

COMMENT ON COLUMN nft_achievements.is_retired IS
  'true if this NFT has been retired (e.g., used to mint a Carbon NFT or fulfilled its purpose); immutable once set';


-- Migration: bye_token_transactions table with RLS by user_id
-- Task: 11.1 Migración `bye_token_transactions` con RLS por `user_id`
-- Validates Requirements: 3.2, 3.6

-- Create the bye_token_transactions table
CREATE TABLE IF NOT EXISTS bye_token_transactions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_bye   NUMERIC(18,6) NOT NULL,
  reason       TEXT NOT NULL CHECK (reason IN (
    'data_opt_in',
    'wellness_achievement',
    'staking_reward',
    'referral',
    'b2b_distribution'
  )),
  tx_hash      TEXT,                                    -- nullable; null in off-chain mode
  reference_id TEXT,                                    -- achievement_id, package_id, staking_position_id, etc.
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create index on user_id for fast queries and RLS enforcement
CREATE INDEX IF NOT EXISTS bye_token_transactions_user_id_idx 
  ON bye_token_transactions(user_id);

-- Create index on created_at for time-range queries (e.g., monthly settlements)
CREATE INDEX IF NOT EXISTS bye_token_transactions_created_at_idx 
  ON bye_token_transactions(created_at);

-- Enable Row Level Security
ALTER TABLE bye_token_transactions ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only SELECT their own transactions
CREATE POLICY bye_token_transactions_select_own ON bye_token_transactions
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Only service_role can INSERT new transactions
CREATE POLICY bye_token_transactions_insert_service_role ON bye_token_transactions
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

-- Policy: Prevent UPDATE (immutable transaction log)
CREATE POLICY bye_token_transactions_no_update ON bye_token_transactions
  FOR UPDATE
  USING (false);

-- Policy: Prevent DELETE (immutable transaction log)
CREATE POLICY bye_token_transactions_no_delete ON bye_token_transactions
  FOR DELETE
  USING (false);

-- Add comment to table for documentation
COMMENT ON TABLE bye_token_transactions IS
  'Immutable transaction log for $BYE token transfers. Each row records a transfer from the Treasury to a user.
   Requirement 3.2: Records token distribution with user_id, amount, reason, tx_hash (on-chain).
   Requirement 3.6: Supports balance queries via user_id and transaction history.
   Requirement 11.1: Enables revenue tracking and liquidation reports.';

COMMENT ON COLUMN bye_token_transactions.reason IS
  'Classification of reward trigger: data_opt_in, wellness_achievement, staking_reward, referral, b2b_distribution';

COMMENT ON COLUMN bye_token_transactions.tx_hash IS
  'On-chain transaction hash if NEXT_PUBLIC_BLOCKCHAIN_ENABLED=true; null for off-chain mode';

COMMENT ON COLUMN bye_token_transactions.reference_id IS
  'External identifier linking to the source (achievement_id from nft_achievements, package_id from data packages, etc.)';

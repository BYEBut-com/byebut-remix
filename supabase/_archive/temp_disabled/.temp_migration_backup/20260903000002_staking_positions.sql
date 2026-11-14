-- Migration: staking_positions table with 30-day minimum period constraint
-- Task: 11.2 Migración `staking_positions` con constraint de período mínimo
-- Validates Requirements: 3.4

-- Create the staking_positions table
CREATE TABLE IF NOT EXISTS staking_positions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  staked_amount  NUMERIC(18,6) NOT NULL CHECK (staked_amount > 0),
  apy_decimal    NUMERIC(6,4) NOT NULL,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_reward_at TIMESTAMPTZ,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT staking_positions_min_period CHECK (
    last_reward_at IS NULL OR last_reward_at >= started_at + INTERVAL '30 days'
  )
);

-- Create index on user_id for fast queries and RLS enforcement
CREATE INDEX IF NOT EXISTS staking_positions_user_id_idx 
  ON staking_positions(user_id);

-- Create index on started_at for time-range queries (e.g., calculating total staked)
CREATE INDEX IF NOT EXISTS staking_positions_started_at_idx 
  ON staking_positions(started_at);

-- Create index on is_active for filtering active positions
CREATE INDEX IF NOT EXISTS staking_positions_is_active_idx 
  ON staking_positions(is_active);

-- Enable Row Level Security
ALTER TABLE staking_positions ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only SELECT their own staking positions
CREATE POLICY staking_positions_select_own ON staking_positions
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can INSERT their own staking positions
CREATE POLICY staking_positions_insert_own ON staking_positions
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can UPDATE their own staking positions (e.g., to deactivate or record rewards)
CREATE POLICY staking_positions_update_own ON staking_positions
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can DELETE their own staking positions if needed (e.g., cleanup after unstaking)
CREATE POLICY staking_positions_delete_own ON staking_positions
  FOR DELETE
  USING (auth.uid() = user_id);

-- Add comments to table for documentation
COMMENT ON TABLE staking_positions IS
  'Tracks user staking positions in $BYE tokens. Each row represents an active stake.
   Requirement 3.4: Supports staking with APY calculation and 30-day minimum period enforcement before reward accrual.
   Constraint: last_reward_at can only be set after 30 days from started_at to prevent premature reward claims.';

COMMENT ON COLUMN staking_positions.staked_amount IS
  'Amount of $BYE tokens staked in this position. Must be > 0. Represented as NUMERIC(18,6) for precision.';

COMMENT ON COLUMN staking_positions.apy_decimal IS
  'Annual Percentage Yield expressed as a decimal (e.g., 0.1500 = 15% APY).
   Used to calculate `reward = staked_amount × (apy_decimal / 365) × days_elapsed` for days_elapsed >= 30.';

COMMENT ON COLUMN staking_positions.started_at IS
  'Timestamp when the staking position was created. Used to enforce the 30-day minimum period.';

COMMENT ON COLUMN staking_positions.last_reward_at IS
  'Timestamp of the most recent reward accrual. NULL until first reward is calculated.
   Must satisfy: last_reward_at >= started_at + INTERVAL ''30 days'' to ensure minimum staking period.
   Null values bypass the constraint (allowing initial state without rewards).';

COMMENT ON COLUMN staking_positions.is_active IS
  'Boolean flag indicating whether this staking position is currently active.
   When false, the position has been closed or unstaked, but the record is retained for audit trail.';

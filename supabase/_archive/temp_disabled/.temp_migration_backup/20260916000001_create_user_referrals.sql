-- Migration: Create user_referrals table with RLS and anti-abuse constraints
-- Purpose: Real Win-Win Referral system tracking and reward distribution
-- Date: 2026-09-16

CREATE TABLE IF NOT EXISTS user_referrals (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id        UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code           TEXT NOT NULL,
  status                  TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'rewarded', 'churned')),
  referrer_tokens_awarded NUMERIC(18,6) NOT NULL DEFAULT 100,
  referred_tokens_awarded NUMERIC(18,6) NOT NULL DEFAULT 50,
  referrer_bonus_days     INTEGER NOT NULL DEFAULT 30,
  referred_bonus_days     INTEGER NOT NULL DEFAULT 30,
  eco_sprouts_awarded     INTEGER NOT NULL DEFAULT 25,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  rewarded_at             TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT no_self_referrals CHECK (referrer_user_id <> referred_user_id)
);

-- Indices for rapid lookup and performance
CREATE INDEX IF NOT EXISTS idx_user_referrals_referrer ON user_referrals(referrer_user_id);
CREATE INDEX IF NOT EXISTS idx_user_referrals_referred ON user_referrals(referred_user_id);
CREATE INDEX IF NOT EXISTS idx_user_referrals_code ON user_referrals(lower(referral_code));
CREATE INDEX IF NOT EXISTS idx_user_referrals_created_at ON user_referrals(created_at DESC);

-- Enable Row Level Security
ALTER TABLE user_referrals ENABLE ROW LEVEL SECURITY;

-- RLS: Users can view referrals where they are the referrer or referred
CREATE POLICY "Users can view their own referral records"
  ON user_referrals FOR SELECT
  USING (auth.uid() = referrer_user_id OR auth.uid() = referred_user_id);

-- RLS: Service role or authenticated users can insert during registration
CREATE POLICY "Service role can insert referral records"
  ON user_referrals FOR INSERT
  WITH CHECK (auth.role() = 'service_role' OR auth.uid() IS NOT NULL);

CREATE POLICY "Service role can update referral records"
  ON user_referrals FOR UPDATE
  USING (auth.role() = 'service_role');

-- Grant permissions
GRANT SELECT ON user_referrals TO authenticated;
GRANT ALL ON user_referrals TO service_role;

COMMENT ON TABLE user_referrals IS 'Tracks win-win referrals: bonuses awarded to both referrer and invited user ($BYE tokens, trial days, eco sprouts)';

-- ============================================================================
-- MIGRATION: Referral Programs Segment-Aware (2026-11-08)
-- ============================================================================
-- Purpose: Create referral_programs table with segment-aware reward rules.
--          Extend user_referrals with segment and program tracking.
--
-- Tables:
-- 1. referral_programs — Segment-aware referral rules (families, enterprise, tech-startups)
--
-- Alterations:
-- - ALTER TABLE user_referrals ADD segment, program_id, status_changed_at
--
-- Seeding:
-- - 3 referral_programs rows with different reward structures by segment
-- ============================================================================

-- ============================================================================
-- 1. REFERRAL_PROGRAMS — Segment-aware referral rules
-- ============================================================================

CREATE TABLE IF NOT EXISTS referral_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  segment TEXT NOT NULL CHECK (segment IN (
    'families', 'enterprise', 'schools', 'government', 'healthcare',
    'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg'
  )),
  
  -- Rule configuration as JSONB
  -- Structure:
  -- {
  --   "referrer_reward_tokens": 100,        (optional, for token-based segments)
  --   "referrer_reward_days": 30,           (optional, for trial-based)
  --   "referrer_discount_pct": 20,          (optional, for discount-based)
  --   "referred_reward_tokens": 50,
  --   "referred_reward_days": 30,
  --   "referred_discount_pct": 10,
  --   "channels": ["email", "telegram"],    (required)
  --   "virality": "rewarded|discount|community"  (required)
  -- }
  rule_json JSONB NOT NULL CHECK (
    rule_json->>'channels' IS NOT NULL AND
    rule_json->>'virality' IS NOT NULL
  ),
  
  -- Active flag
  active BOOLEAN DEFAULT TRUE,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_segment_program UNIQUE (segment),
  CONSTRAINT valid_virality CHECK (
    rule_json->>'virality' IN ('rewarded', 'discount', 'community')
  )
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_referral_programs_segment 
  ON referral_programs(segment);
CREATE INDEX IF NOT EXISTS idx_referral_programs_active 
  ON referral_programs(active) WHERE active = TRUE;

COMMENT ON TABLE referral_programs IS 
  'Segment-aware referral reward rules. Each segment has one active program. Rules configured via JSONB with channel list and virality lever (rewarded|discount|community).';

-- ============================================================================
-- 2. ALTER TABLE user_referrals — Add segment-aware columns
-- ============================================================================

-- Add segment column (links to referral_programs.segment)
ALTER TABLE user_referrals ADD COLUMN IF NOT EXISTS segment TEXT 
  DEFAULT 'families' CHECK (segment IN (
    'families', 'enterprise', 'schools', 'government', 'healthcare',
    'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg'
  ));

-- Add program_id column (links to referral_programs.id)
ALTER TABLE user_referrals ADD COLUMN IF NOT EXISTS program_id UUID 
  REFERENCES referral_programs(id) ON DELETE SET NULL;

-- Add status_changed_at column for audit trail
ALTER TABLE user_referrals ADD COLUMN IF NOT EXISTS status_changed_at TIMESTAMP WITH TIME ZONE
  DEFAULT NOW();

-- Create indexes on new columns
CREATE INDEX IF NOT EXISTS idx_user_referrals_segment 
  ON user_referrals(segment);
CREATE INDEX IF NOT EXISTS idx_user_referrals_program_id 
  ON user_referrals(program_id);
CREATE INDEX IF NOT EXISTS idx_user_referrals_status_changed_at 
  ON user_referrals(status_changed_at DESC);

COMMENT ON COLUMN user_referrals.segment IS 
  'Segment where referral occurred (auto-populated from referrer segment).';
COMMENT ON COLUMN user_referrals.program_id IS 
  'Referral program used (FK to referral_programs.id). Enables tracking which rule set was applied.';
COMMENT ON COLUMN user_referrals.status_changed_at IS 
  'Timestamp when status last changed (audit trail).';

-- ============================================================================
-- 3. RLS (Row-Level Security)
-- ============================================================================

ALTER TABLE referral_programs ENABLE ROW LEVEL SECURITY;

-- Referral programs are world-readable (no sensitive data)
CREATE POLICY "Everyone can view active referral programs"
  ON referral_programs FOR SELECT
  USING (active = TRUE);

CREATE POLICY "Service role full access to referral programs"
  ON referral_programs FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- ============================================================================
-- 4. UPDATE user_referrals RLS for segment column (append to existing policies)
-- ============================================================================

-- Note: Existing RLS policies on user_referrals remain unchanged.
-- The new segment and program_id columns follow existing RLS logic:
-- - Users can SELECT own referrals
-- - Service role can INSERT/UPDATE

-- ============================================================================
-- 5. SEED DATA — Insert 3 referral_programs
-- ============================================================================

INSERT INTO referral_programs (segment, rule_json, active, created_at, updated_at)
VALUES
  (
    'families',
    '{
      "referrer_reward_tokens": 100,
      "referrer_reward_days": 30,
      "referred_reward_tokens": 50,
      "referred_reward_days": 30,
      "channels": ["email", "telegram", "whatsapp"],
      "virality": "rewarded"
    }'::JSONB,
    TRUE,
    NOW(),
    NOW()
  ),
  (
    'enterprise',
    '{
      "referrer_discount_pct": 20,
      "referred_discount_pct": 10,
      "channels": ["linkedin", "email"],
      "virality": "discount"
    }'::JSONB,
    TRUE,
    NOW(),
    NOW()
  ),
  (
    'tech-startups',
    '{
      "referrer_reward_tokens": 500,
      "referrer_reward_days": 60,
      "referred_reward_tokens": 250,
      "referred_reward_days": 30,
      "channels": ["github", "reddit", "discord"],
      "virality": "community"
    }'::JSONB,
    TRUE,
    NOW(),
    NOW()
  )
ON CONFLICT (segment) DO UPDATE SET
  rule_json = EXCLUDED.rule_json,
  updated_at = NOW();

-- ============================================================================
-- 6. GRANTS
-- ============================================================================

REVOKE ALL ON public.referral_programs FROM PUBLIC, anon;
GRANT SELECT ON public.referral_programs TO authenticated, anon;
GRANT ALL ON public.referral_programs TO service_role;

-- user_referrals grants remain unchanged from original migration
GRANT SELECT ON user_referrals TO authenticated;
GRANT ALL ON user_referrals TO service_role;

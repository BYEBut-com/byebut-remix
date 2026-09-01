-- ============================================
-- UNIFIED PLATFORM DASHBOARD: NFT & Gamification Tables
-- Created: 2026-09-01
-- Purpose: NFT marketplace, eco points, family challenges, and device onboarding
-- Spec: .kiro/specs/unified-platform-dashboard/design.md §3.1
-- Task: 1.4 Create NFT and gamification tables
-- ============================================

-- ============================================
-- ENUMS: NFT Types and Rarities
-- ============================================

-- NFT type enum
CREATE TYPE nft_type AS ENUM (
  'achievement_badge',
  'premium_skin',
  'power_up',
  'carbon_credit'
);

-- NFT rarity enum
CREATE TYPE nft_rarity AS ENUM (
  'common',
  'rare',
  'epic',
  'legendary'
);

-- NFT acquisition type enum
CREATE TYPE nft_acquisition_type AS ENUM (
  'earned',
  'purchased',
  'gifted',
  'reward',
  'airdrop'
);

-- ============================================
-- ENUMS: Eco Points Transaction Types
-- ============================================

CREATE TYPE eco_transaction_type AS ENUM (
  'earned_carbon',
  'earned_challenge',
  'earned_achievement',
  'spent_nft',
  'spent_power_up',
  'spent_offset',
  'gifted',
  'admin_adjustment'
);

-- ============================================
-- ENUMS: Challenge Types
-- ============================================

CREATE TYPE challenge_type AS ENUM (
  'daily',
  'weekly',
  'monthly',
  'special_event'
);

CREATE TYPE challenge_goal_type AS ENUM (
  'screen_time_reduction',
  'co2_saved',
  'device_usage',
  'app_blocking'
);

CREATE TYPE challenge_status AS ENUM (
  'active',
  'completed',
  'expired',
  'cancelled'
);

-- ============================================
-- ENUMS: Onboarding Methods
-- ============================================

CREATE TYPE onboarding_method AS ENUM (
  'qr_code',
  'pin_code',
  'deep_link',
  'manual'
);

CREATE TYPE onboarding_status AS ENUM (
  'pending',
  'active',
  'completed',
  'expired',
  'cancelled'
);

CREATE TYPE device_platform AS ENUM (
  'windows',
  'macos',
  'linux',
  'ios',
  'android',
  'smart_tv'
);

-- ============================================
-- TABLE: nft_collection
-- ============================================
CREATE TABLE nft_collection (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  owner_member_id UUID NOT NULL REFERENCES account_members(id) ON DELETE CASCADE,
  
  -- NFT details
  nft_type nft_type NOT NULL,
  nft_id TEXT NOT NULL UNIQUE, -- Unique identifier (e.g., blockchain token ID)
  name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  rarity nft_rarity,
  
  -- Metadata
  attributes JSONB DEFAULT '{}'::jsonb,
  -- Example: {"power_up_type": "extra_screen_time", "duration_hours": 2, "expiry": "2026-12-31"}
  
  -- Acquisition
  acquisition_type nft_acquisition_type,
  acquisition_date TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  purchase_price_eco_points INTEGER,
  
  -- Status
  is_equipped BOOLEAN DEFAULT false,
  equipped_at TIMESTAMPTZ,
  is_tradeable BOOLEAN DEFAULT true,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ============================================
-- INDEXES: nft_collection
-- ============================================
CREATE INDEX idx_nft_collection_account ON nft_collection(account_id);
CREATE INDEX idx_nft_collection_owner ON nft_collection(owner_member_id);
CREATE INDEX idx_nft_collection_type_rarity ON nft_collection(nft_type, rarity);
CREATE INDEX idx_nft_collection_equipped ON nft_collection(owner_member_id, is_equipped) WHERE is_equipped = true;
CREATE INDEX idx_nft_collection_tradeable ON nft_collection(is_tradeable, nft_type) WHERE is_tradeable = true;

-- ============================================
-- TABLE: eco_points_transactions
-- ============================================
CREATE TABLE eco_points_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES account_members(id) ON DELETE CASCADE,
  
  -- Transaction details
  transaction_type eco_transaction_type NOT NULL,
  points INTEGER NOT NULL, -- Positive for earned, negative for spent
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  
  -- Context
  description TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  -- Example: {"challenge_id": "xyz", "nft_id": "abc", "co2_kg": 1.5}
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ============================================
-- INDEXES: eco_points_transactions
-- ============================================
CREATE INDEX idx_eco_points_account ON eco_points_transactions(account_id, created_at DESC);
CREATE INDEX idx_eco_points_member ON eco_points_transactions(member_id, created_at DESC);
CREATE INDEX idx_eco_points_member_balance ON eco_points_transactions(member_id, balance_after);
CREATE INDEX idx_eco_points_type ON eco_points_transactions(transaction_type, created_at DESC);

-- ============================================
-- TABLE: family_challenges
-- ============================================
CREATE TABLE family_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  
  -- Challenge details
  challenge_type challenge_type NOT NULL,
  challenge_name TEXT NOT NULL,
  challenge_description TEXT,
  
  -- Goals & rewards
  goal_type challenge_goal_type NOT NULL,
  goal_target JSONB NOT NULL,
  -- Example: {"target_hours": 2, "target_co2_kg": 5, "target_days": 7}
  
  reward_eco_points INTEGER NOT NULL DEFAULT 0,
  reward_nft_id TEXT REFERENCES nft_collection(nft_id) ON DELETE SET NULL,
  
  -- Status & progress
  status challenge_status DEFAULT 'active',
  progress JSONB DEFAULT '{}'::jsonb,
  -- Example: {"current_value": 1.5, "percentage": 30, "last_updated": "2026-09-01T12:00:00Z"}
  
  participants JSONB DEFAULT '[]'::jsonb,
  -- Example: [{"member_id": "uuid", "joined_at": "timestamp", "contribution": 0.5}]
  
  -- Timing
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  -- Constraints
  CONSTRAINT valid_date_range CHECK (end_date > start_date)
);

-- ============================================
-- INDEXES: family_challenges
-- ============================================
CREATE INDEX idx_family_challenges_account ON family_challenges(account_id, status, start_date DESC);
CREATE INDEX idx_family_challenges_status ON family_challenges(status, end_date) WHERE status IN ('active', 'pending');
CREATE INDEX idx_family_challenges_dates ON family_challenges(start_date, end_date);

-- ============================================
-- TABLE: onboarding_sessions
-- ============================================
CREATE TABLE onboarding_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Session type
  onboarding_method onboarding_method NOT NULL,
  
  -- Authentication
  session_token TEXT NOT NULL UNIQUE,
  pin_code TEXT, -- 6-digit PIN (only for pin_code method)
  qr_data TEXT, -- QR code payload (only for qr_code method)
  deep_link TEXT, -- Deep link URL (only for deep_link method)
  
  -- Target device info
  device_platform device_platform,
  device_metadata JSONB DEFAULT '{}'::jsonb,
  
  -- Status
  status onboarding_status DEFAULT 'pending',
  expires_at TIMESTAMPTZ NOT NULL, -- Default: 5 minutes for QR, 24 hours for PIN
  completed_at TIMESTAMPTZ,
  linked_device_id TEXT REFERENCES devices_unified(device_id) ON DELETE SET NULL,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ============================================
-- INDEXES: onboarding_sessions
-- ============================================
CREATE INDEX idx_onboarding_sessions_account ON onboarding_sessions(account_id, status);
CREATE INDEX idx_onboarding_sessions_token ON onboarding_sessions(session_token);
CREATE INDEX idx_onboarding_sessions_pin ON onboarding_sessions(pin_code) WHERE pin_code IS NOT NULL;
CREATE INDEX idx_onboarding_sessions_expires ON onboarding_sessions(expires_at) WHERE status = 'pending';
CREATE INDEX idx_onboarding_sessions_created_by ON onboarding_sessions(created_by_user_id, created_at DESC);

-- ============================================
-- TRIGGERS: Auto-update updated_at
-- ============================================

CREATE TRIGGER update_nft_collection_updated_at
  BEFORE UPDATE ON nft_collection
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_family_challenges_updated_at
  BEFORE UPDATE ON family_challenges
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_onboarding_sessions_updated_at
  BEFORE UPDATE ON onboarding_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- RLS: Enable on all tables
-- ============================================
ALTER TABLE nft_collection ENABLE ROW LEVEL SECURITY;
ALTER TABLE eco_points_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_sessions ENABLE ROW LEVEL SECURITY;

-- ============================================
-- RLS POLICIES: nft_collection
-- ============================================

-- Users can view NFTs in their accounts
CREATE POLICY "users_view_account_nfts"
  ON nft_collection FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Service role can manage NFTs (done via API)
CREATE POLICY "service_role_manage_nfts"
  ON nft_collection FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- RLS POLICIES: eco_points_transactions
-- ============================================

-- Users can view their own eco points transactions
CREATE POLICY "users_view_own_eco_points"
  ON eco_points_transactions FOR SELECT
  USING (
    member_id IN (
      SELECT id FROM account_members WHERE user_id = auth.uid()
    )
  );

-- Service role can insert eco points (done via API)
CREATE POLICY "service_role_insert_eco_points"
  ON eco_points_transactions FOR INSERT
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- Service role can update/delete eco points (admin corrections)
CREATE POLICY "service_role_manage_eco_points"
  ON eco_points_transactions FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- RLS POLICIES: family_challenges
-- ============================================

-- Users can view challenges for their account
CREATE POLICY "users_view_account_challenges"
  ON family_challenges FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Account owners and admins can manage challenges
CREATE POLICY "admins_manage_challenges"
  ON family_challenges FOR ALL
  USING (
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    ) OR
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() 
      AND member_role IN ('owner', 'admin', 'parent', 'manager', 'teacher')
      AND status = 'active'
    )
  );

-- Service role full access
CREATE POLICY "service_role_manage_challenges"
  ON family_challenges FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- RLS POLICIES: onboarding_sessions
-- ============================================

-- Users can view onboarding sessions they created
CREATE POLICY "users_view_own_onboarding_sessions"
  ON onboarding_sessions FOR SELECT
  USING (created_by_user_id = auth.uid());

-- Users can create onboarding sessions for their accounts
CREATE POLICY "users_create_onboarding_sessions"
  ON onboarding_sessions FOR INSERT
  WITH CHECK (
    created_by_user_id = auth.uid() AND
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() 
      AND member_role IN ('owner', 'admin', 'parent', 'manager', 'teacher')
      AND status = 'active'
    )
  );

-- Users can update their onboarding sessions
CREATE POLICY "users_update_onboarding_sessions"
  ON onboarding_sessions FOR UPDATE
  USING (created_by_user_id = auth.uid());

-- Service role full access (for device registration)
CREATE POLICY "service_role_manage_onboarding"
  ON onboarding_sessions FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function: Get member's current eco points balance
CREATE OR REPLACE FUNCTION get_member_eco_balance(p_member_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  SELECT balance_after INTO v_balance
  FROM eco_points_transactions
  WHERE member_id = p_member_id
  ORDER BY created_at DESC
  LIMIT 1;
  
  RETURN COALESCE(v_balance, 0);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get member's equipped NFTs
CREATE OR REPLACE FUNCTION get_equipped_nfts(p_member_id UUID)
RETURNS TABLE (
  nft_id TEXT,
  nft_type nft_type,
  name TEXT,
  rarity nft_rarity,
  attributes JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    nc.nft_id,
    nc.nft_type,
    nc.name,
    nc.rarity,
    nc.attributes
  FROM nft_collection nc
  WHERE nc.owner_member_id = p_member_id 
  AND nc.is_equipped = true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Check if member can equip NFT (only one per type)
CREATE OR REPLACE FUNCTION can_equip_nft(
  p_member_id UUID,
  p_nft_type nft_type
)
RETURNS BOOLEAN AS $$
DECLARE
  v_equipped_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_equipped_count
  FROM nft_collection
  WHERE owner_member_id = p_member_id
  AND nft_type = p_nft_type
  AND is_equipped = true;
  
  RETURN v_equipped_count = 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get active challenges for account
CREATE OR REPLACE FUNCTION get_active_challenges(p_account_id UUID)
RETURNS TABLE (
  challenge_id UUID,
  challenge_name TEXT,
  challenge_type challenge_type,
  goal_type challenge_goal_type,
  progress JSONB,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    fc.id,
    fc.challenge_name,
    fc.challenge_type,
    fc.goal_type,
    fc.progress,
    fc.start_date,
    fc.end_date
  FROM family_challenges fc
  WHERE fc.account_id = p_account_id
  AND fc.status = 'active'
  AND fc.start_date <= NOW()
  AND fc.end_date > NOW()
  ORDER BY fc.end_date ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- GRANTS
-- ============================================
GRANT SELECT, INSERT, UPDATE ON nft_collection TO authenticated;
GRANT SELECT ON eco_points_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON family_challenges TO authenticated;
GRANT SELECT, INSERT, UPDATE ON onboarding_sessions TO authenticated;

GRANT ALL ON nft_collection TO service_role;
GRANT ALL ON eco_points_transactions TO service_role;
GRANT ALL ON family_challenges TO service_role;
GRANT ALL ON onboarding_sessions TO service_role;

-- ============================================
-- COMMENTS (Documentation)
-- ============================================
COMMENT ON TABLE nft_collection IS 'NFT collection including achievement badges, premium skins, power-ups, and carbon credits';
COMMENT ON TABLE eco_points_transactions IS 'Eco points transaction ledger with immutable balance history';
COMMENT ON TABLE family_challenges IS 'Gamified family challenges with progress tracking and rewards';
COMMENT ON TABLE onboarding_sessions IS 'Device onboarding sessions with QR/PIN authentication';

COMMENT ON TYPE nft_type IS 'NFT category: achievement_badge, premium_skin, power_up, carbon_credit';
COMMENT ON TYPE nft_rarity IS 'NFT rarity level: common, rare, epic, legendary';
COMMENT ON TYPE eco_transaction_type IS 'Eco points transaction type (earned vs spent)';
COMMENT ON TYPE challenge_type IS 'Challenge duration: daily, weekly, monthly, special_event';
COMMENT ON TYPE challenge_goal_type IS 'Challenge goal metric: screen_time_reduction, co2_saved, device_usage, app_blocking';
COMMENT ON TYPE onboarding_method IS 'Device onboarding method: qr_code, pin_code, deep_link, manual';

COMMENT ON FUNCTION get_member_eco_balance IS 'Get member current eco points balance from latest transaction';
COMMENT ON FUNCTION get_equipped_nfts IS 'Get all equipped NFTs for a member';
COMMENT ON FUNCTION can_equip_nft IS 'Check if member can equip NFT (only one per type allowed)';
COMMENT ON FUNCTION get_active_challenges IS 'Get active challenges for account';

-- ============================================
-- END OF MIGRATION
-- ============================================

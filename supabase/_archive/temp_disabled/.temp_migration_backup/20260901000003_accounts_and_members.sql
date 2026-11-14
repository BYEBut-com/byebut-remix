-- ============================================
-- UNIFIED PLATFORM DASHBOARD: Accounts & Members
-- Created: 2026-09-01
-- Purpose: Multi-tenant account system with role-based member management
-- Spec: .kiro/specs/unified-platform-dashboard/design.md §3.1
-- ============================================

-- ============================================
-- TABLE: accounts (Tenant Root)
-- ============================================
CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Account type and identity
  account_type TEXT NOT NULL CHECK (
    account_type IN ('individual', 'family', 'enterprise', 'school', 'government')
  ),
  account_name TEXT NOT NULL,
  account_avatar_url TEXT,
  
  -- Tenant-specific configuration
  tenant_data JSONB DEFAULT '{}'::jsonb,
  -- Example: {"max_devices": 10, "max_users": 5, "features": ["carbon", "nft"]}
  
  -- Widget layout configuration
  widget_layout JSONB DEFAULT '[]'::jsonb,
  -- Example: [{"id": "device-status", "position": [0,0], "size": "medium", "enabled": true}]
  
  -- Subscription & billing
  subscription_tier TEXT DEFAULT 'free' CHECK (
    subscription_tier IN ('free', 'basic', 'premium', 'enterprise')
  ),
  subscription_status TEXT DEFAULT 'active' CHECK (
    subscription_status IN ('active', 'cancelled', 'expired', 'trial')
  ),
  subscription_expires_at TIMESTAMPTZ,
  
  -- Audit fields
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  last_active_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  -- Constraints
  CONSTRAINT unique_account_name_per_owner UNIQUE(owner_id, account_name)
);

-- ============================================
-- INDEXES: accounts
-- ============================================
CREATE INDEX idx_accounts_owner ON accounts(owner_id);
CREATE INDEX idx_accounts_type ON accounts(account_type);
CREATE INDEX idx_accounts_subscription ON accounts(subscription_tier, subscription_status);
CREATE INDEX idx_accounts_last_active ON accounts(last_active_at DESC);

-- ============================================
-- TABLE: account_members (Multi-User Tenants)
-- ============================================
CREATE TABLE account_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Role within the account
  member_role TEXT NOT NULL CHECK (
    member_role IN (
      'owner', 'admin', 'parent', 'child', 
      'employee', 'manager', 'teacher', 'student', 
      'staff', 'public_user'
    )
  ),
  
  -- Member metadata
  display_name TEXT,
  age INTEGER CHECK (age >= 0 AND age <= 150),
  avatar_url TEXT,
  member_metadata JSONB DEFAULT '{}'::jsonb,
  -- Example: {"department": "Engineering", "grade": "5th", "permissions": ["view_reports"]}
  
  -- Status
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'removed')),
  invited_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  joined_at TIMESTAMPTZ,
  last_active_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  -- Constraints
  CONSTRAINT unique_user_per_account UNIQUE(account_id, user_id)
);

-- ============================================
-- INDEXES: account_members
-- ============================================
CREATE INDEX idx_account_members_account ON account_members(account_id);
CREATE INDEX idx_account_members_user ON account_members(user_id);
CREATE INDEX idx_account_members_role ON account_members(account_id, member_role);
CREATE INDEX idx_account_members_status ON account_members(account_id, status);
CREATE INDEX idx_account_members_last_active ON account_members(last_active_at DESC NULLS LAST);

-- ============================================
-- UPDATE: devices_unified (Add account linking)
-- ============================================
ALTER TABLE devices_unified 
  ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS assigned_member_id UUID REFERENCES account_members(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_devices_account ON devices_unified(account_id);
CREATE INDEX IF NOT EXISTS idx_devices_member ON devices_unified(assigned_member_id);

-- ============================================
-- TRIGGER: Auto-update updated_at on accounts
-- ============================================
CREATE TRIGGER update_accounts_updated_at
  BEFORE UPDATE ON accounts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- TRIGGER: Auto-update updated_at on account_members
-- ============================================
CREATE TRIGGER update_account_members_updated_at
  BEFORE UPDATE ON account_members
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- TRIGGER: Auto-activate owner as member
-- ============================================
CREATE OR REPLACE FUNCTION create_owner_member()
RETURNS TRIGGER AS $$
BEGIN
  -- Automatically create account_member for owner with 'owner' role
  INSERT INTO account_members (
    account_id,
    user_id,
    member_role,
    status,
    joined_at
  ) VALUES (
    NEW.id,
    NEW.owner_id,
    'owner',
    'active',
    NOW()
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER accounts_create_owner_member
  AFTER INSERT ON accounts
  FOR EACH ROW
  EXECUTE FUNCTION create_owner_member();

-- ============================================
-- RLS: Enable on accounts and account_members
-- ============================================
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_members ENABLE ROW LEVEL SECURITY;

-- ============================================
-- RLS POLICIES: accounts
-- ============================================

-- Users can view accounts they own or are active members of
CREATE POLICY "users_view_own_accounts"
  ON accounts FOR SELECT
  USING (
    owner_id = auth.uid() OR
    id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Users can create accounts (they become the owner)
CREATE POLICY "users_create_accounts"
  ON accounts FOR INSERT
  WITH CHECK (owner_id = auth.uid());

-- Only account owners can update their accounts
CREATE POLICY "owners_update_accounts"
  ON accounts FOR UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Only account owners can delete their accounts
CREATE POLICY "owners_delete_accounts"
  ON accounts FOR DELETE
  USING (owner_id = auth.uid());

-- Service role bypass for backend operations
CREATE POLICY "service_role_all_accounts"
  ON accounts FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- RLS POLICIES: account_members
-- ============================================

-- Users can view members of accounts they belong to
CREATE POLICY "users_view_account_members"
  ON account_members FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    ) OR
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    )
  );

-- Only account owners and admins can add members
CREATE POLICY "admins_add_members"
  ON account_members FOR INSERT
  WITH CHECK (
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

-- Only account owners and admins can update members
CREATE POLICY "admins_update_members"
  ON account_members FOR UPDATE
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

-- Only account owners and admins can delete members
CREATE POLICY "admins_delete_members"
  ON account_members FOR DELETE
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

-- Service role bypass for backend operations
CREATE POLICY "service_role_all_members"
  ON account_members FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function: Get user's accounts with member info
CREATE OR REPLACE FUNCTION get_user_accounts(p_user_id UUID DEFAULT auth.uid())
RETURNS TABLE (
  account_id UUID,
  account_name TEXT,
  account_type TEXT,
  subscription_tier TEXT,
  member_role TEXT,
  member_status TEXT,
  is_owner BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    a.id,
    a.account_name,
    a.account_type,
    a.subscription_tier,
    am.member_role,
    am.status,
    (a.owner_id = p_user_id) as is_owner
  FROM accounts a
  INNER JOIN account_members am ON a.id = am.account_id
  WHERE am.user_id = p_user_id AND am.status = 'active'
  ORDER BY a.last_active_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Check if user has role in account
CREATE OR REPLACE FUNCTION user_has_role(
  p_account_id UUID,
  p_user_id UUID,
  p_required_roles TEXT[]
)
RETURNS BOOLEAN AS $$
DECLARE
  v_has_role BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM account_members
    WHERE account_id = p_account_id
    AND user_id = p_user_id
    AND member_role = ANY(p_required_roles)
    AND status = 'active'
  ) INTO v_has_role;
  
  RETURN v_has_role;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get account member count
CREATE OR REPLACE FUNCTION get_account_member_count(p_account_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM account_members
  WHERE account_id = p_account_id AND status = 'active';
  
  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- GRANTS
-- ============================================
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON account_members TO authenticated;
GRANT ALL ON accounts TO service_role;
GRANT ALL ON account_members TO service_role;

-- ============================================
-- COMMENTS (Documentation)
-- ============================================
COMMENT ON TABLE accounts IS 'Multi-tenant account root entity supporting individual, family, enterprise, school, and government account types';
COMMENT ON TABLE account_members IS 'Account membership with role-based access control (owner, admin, parent, child, employee, etc.)';

COMMENT ON COLUMN accounts.tenant_data IS 'JSONB config for tenant-specific settings (limits, features, preferences)';
COMMENT ON COLUMN accounts.widget_layout IS 'Default widget layout configuration for account dashboard';
COMMENT ON COLUMN account_members.member_metadata IS 'JSONB for member-specific data (department, grade, custom permissions)';
COMMENT ON COLUMN account_members.status IS 'Member invitation/activation status: pending (invited), active (accepted), suspended, removed';

COMMENT ON FUNCTION get_user_accounts IS 'Returns all accounts a user owns or is an active member of';
COMMENT ON FUNCTION user_has_role IS 'Check if user has specific role(s) in account';
COMMENT ON FUNCTION get_account_member_count IS 'Get count of active members in account';

-- ============================================
-- END OF MIGRATION
-- ============================================

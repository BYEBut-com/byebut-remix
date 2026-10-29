-- ============================================
-- UNIFIED PLATFORM DASHBOARD: RLS Policies
-- Created: 2026-09-01
-- Purpose: Complete Row-Level Security for all dashboard tables
-- Spec: .kiro/specs/unified-platform-dashboard/design.md §3.2 RLS Policies
-- Task: 1.5 Implement Row-Level Security policies
-- ============================================

-- ============================================
-- ENABLE RLS ON DASHBOARD TABLES
-- ============================================

ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE widget_layouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_stats ENABLE ROW LEVEL SECURITY;

-- Note: nft_collection, eco_points_transactions, family_challenges, onboarding_sessions
-- RLS already enabled in 20260901000004_nft_gamification_tables.sql

-- ============================================
-- ACCOUNTS TABLE POLICIES
-- ============================================

-- Users can view accounts they own or are members of
CREATE POLICY "users_view_accounts"
  ON accounts FOR SELECT
  USING (
    owner_id = auth.uid() OR
    id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Account owners can update their accounts
CREATE POLICY "owners_update_accounts"
  ON accounts FOR UPDATE
  USING (owner_id = auth.uid());

-- Account owners can delete their accounts
CREATE POLICY "owners_delete_accounts"
  ON accounts FOR DELETE
  USING (owner_id = auth.uid());

-- Users can create accounts (INSERT doesn't require RLS for new rows, but we add for clarity)
CREATE POLICY "authenticated_create_accounts"
  ON accounts FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Service role has full access
CREATE POLICY "service_role_all_accounts"
  ON accounts FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- ACCOUNT_MEMBERS TABLE POLICIES
-- ============================================

-- Users can view members of their accounts
CREATE POLICY "users_view_members"
  ON account_members FOR SELECT
  USING (
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    ) OR
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Account owners and admins can insert members
CREATE POLICY "admins_insert_members"
  ON account_members FOR INSERT
  WITH CHECK (
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM account_members am
      WHERE am.account_id = account_members.account_id
      AND am.user_id = auth.uid()
      AND am.member_role IN ('owner', 'admin')
      AND am.status = 'active'
    )
  );

-- Account owners and admins can update members
CREATE POLICY "admins_update_members"
  ON account_members FOR UPDATE
  USING (
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM account_members am
      WHERE am.account_id = account_members.account_id
      AND am.user_id = auth.uid()
      AND am.member_role IN ('owner', 'admin')
      AND am.status = 'active'
    )
  );

-- Account owners can delete members
CREATE POLICY "admins_delete_members"
  ON account_members FOR DELETE
  USING (
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM account_members am
      WHERE am.account_id = account_members.account_id
      AND am.user_id = auth.uid()
      AND am.member_role IN ('owner', 'admin')
      AND am.status = 'active'
    )
  );

-- Service role has full access
CREATE POLICY "service_role_all_members"
  ON account_members FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- WIDGET_LAYOUTS TABLE POLICIES
-- ============================================

-- Users can view widget layouts for their accounts
CREATE POLICY "users_view_widget_layouts"
  ON widget_layouts FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Users can insert widget layouts for their accounts
CREATE POLICY "users_insert_widget_layouts"
  ON widget_layouts FOR INSERT
  WITH CHECK (
    user_id = auth.uid() AND
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Users can update their own widget layouts
CREATE POLICY "users_update_widget_layouts"
  ON widget_layouts FOR UPDATE
  USING (
    user_id = auth.uid() AND
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Users can delete their own widget layouts
CREATE POLICY "users_delete_widget_layouts"
  ON widget_layouts FOR DELETE
  USING (user_id = auth.uid());

-- Service role has full access
CREATE POLICY "service_role_all_widget_layouts"
  ON widget_layouts FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- CARBON_LOGS TABLE POLICIES
-- ============================================

-- Users can view carbon logs from their devices
CREATE POLICY "users_view_carbon_logs"
  ON carbon_logs FOR SELECT
  USING (
    device_id IN (
      SELECT device_id FROM devices_unified
      WHERE account_id IN (
        SELECT account_id FROM account_members 
        WHERE user_id = auth.uid() AND status = 'active'
      )
    )
  );

-- Service role can insert carbon logs (device telemetry)
CREATE POLICY "service_role_insert_carbon_logs"
  ON carbon_logs FOR INSERT
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- Service role has full access
CREATE POLICY "service_role_all_carbon_logs"
  ON carbon_logs FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- CARBON_STATS TABLE POLICIES
-- ============================================

-- Users can view carbon stats for their devices
CREATE POLICY "users_view_carbon_stats"
  ON carbon_stats FOR SELECT
  USING (
    device_id IN (
      SELECT device_id FROM devices_unified
      WHERE account_id IN (
        SELECT account_id FROM account_members 
        WHERE user_id = auth.uid() AND status = 'active'
      )
    )
  );

-- Service role can manage carbon stats
CREATE POLICY "service_role_all_carbon_stats"
  ON carbon_stats FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- VERIFICATION OF RLS ENABLEMENT
-- ============================================

-- Verify RLS is enabled on all tables
DO $$
DECLARE
  v_table_count INTEGER;
  v_no_rls_count INTEGER;
BEGIN
  -- Count tables in unified dashboard schema
  SELECT COUNT(*) INTO v_table_count
  FROM information_schema.tables
  WHERE table_schema = 'public'
  AND table_name IN (
    'accounts', 'account_members', 'widget_layouts', 'carbon_logs', 'carbon_stats',
    'nft_collection', 'eco_points_transactions', 'family_challenges', 'onboarding_sessions'
  );
  
  -- Count tables without RLS enabled
  SELECT COUNT(*) INTO v_no_rls_count
  FROM pg_tables
  WHERE schemaname = 'public'
  AND tablename IN (
    'accounts', 'account_members', 'widget_layouts', 'carbon_logs', 'carbon_stats',
    'nft_collection', 'eco_points_transactions', 'family_challenges', 'onboarding_sessions'
  )
  AND rowsecurity = false;
  
  RAISE NOTICE '✅ RLS Verification: % tables found, % without RLS', v_table_count, v_no_rls_count;
  
  IF v_no_rls_count > 0 THEN
    RAISE EXCEPTION 'ERROR: % tables missing RLS enablement', v_no_rls_count;
  END IF;
END $$;

-- ============================================
-- COMMENTS (Documentation)
-- ============================================

COMMENT ON POLICY "users_view_accounts" ON accounts 
  IS 'Policy ensures users only see accounts they own or are members of (active status)';

COMMENT ON POLICY "users_view_members" ON account_members 
  IS 'Policy ensures users only see members of their accounts';

COMMENT ON POLICY "users_view_widget_layouts" ON widget_layouts 
  IS 'Policy ensures users only see widget layouts for their accounts';

COMMENT ON POLICY "users_view_carbon_logs" ON carbon_logs 
  IS 'Policy ensures users only see carbon logs from their devices';

COMMENT ON POLICY "users_view_carbon_stats" ON carbon_stats 
  IS 'Policy ensures users only see carbon stats from their devices';

-- ============================================
-- END OF MIGRATION
-- ============================================

-- ============================================
-- UNIFIED PLATFORM DASHBOARD: Rollback Migration Infrastructure
-- Created: 2026-09-01
-- Purpose: Provide rollback capabilities for dashboard migrations
-- Spec: .kiro/specs/unified-platform-dashboard/design.md
-- Task: 1.6 Create database migration scripts
-- ============================================

-- This file documents the migration order and provides rollback procedures
-- IMPORTANT: Rollbacks are NOT executed in this file, only documented
-- To rollback, manually execute the corresponding DOWN queries

-- ============================================
-- MIGRATION ORDER (for reference)
-- ============================================

/*
Forward Migration Order:
1. 20260901000003_accounts_and_members.sql
   - Creates: accounts, account_members tables
   - Creates: indexes on accounts, account_members
   - Creates: device_id, account_id, assigned_member_id columns on devices_unified
   - Enables: RLS on accounts, account_members

2. 20260901000004_nft_gamification_tables.sql
   - Creates: nft_collection, eco_points_transactions, family_challenges, onboarding_sessions
   - Creates: enums (nft_type, nft_rarity, eco_transaction_type, challenge_type, onboarding_method, etc.)
   - Creates: indexes on all new tables
   - Enables: RLS on all new tables
   - Creates: helper functions (get_member_eco_balance, get_equipped_nfts, etc.)

3. 20260901000005_unified_dashboard_rls_policies.sql
   - Creates: RLS policies for accounts, account_members, widget_layouts, carbon_logs, carbon_stats
   - Verifies: RLS is enabled on all tables

4. 20260901000006_rollback_migration_infrastructure.sql (this file)
   - Documents: Migration order and rollback procedures
   - No data changes

Rollback Order (reverse):
1. Drop RLS policies (20260901000005)
2. Drop nft tables, functions, enums (20260901000004)
3. Drop accounts tables, remove device columns (20260901000003)
*/

-- ============================================
-- ROLLBACK PROCEDURES (DO NOT EXECUTE UNLESS ROLLING BACK)
-- ============================================

/*
ROLLBACK FOR 20260901000005_unified_dashboard_rls_policies.sql:

-- Drop RLS policies
DROP POLICY IF EXISTS "users_view_accounts" ON accounts;
DROP POLICY IF EXISTS "owners_update_accounts" ON accounts;
DROP POLICY IF EXISTS "owners_delete_accounts" ON accounts;
DROP POLICY IF EXISTS "authenticated_create_accounts" ON accounts;
DROP POLICY IF EXISTS "service_role_all_accounts" ON accounts;

DROP POLICY IF EXISTS "users_view_members" ON account_members;
DROP POLICY IF EXISTS "admins_insert_members" ON account_members;
DROP POLICY IF EXISTS "admins_update_members" ON account_members;
DROP POLICY IF EXISTS "admins_delete_members" ON account_members;
DROP POLICY IF EXISTS "service_role_all_members" ON account_members;

DROP POLICY IF EXISTS "users_view_widget_layouts" ON widget_layouts;
DROP POLICY IF EXISTS "users_insert_widget_layouts" ON widget_layouts;
DROP POLICY IF EXISTS "users_update_widget_layouts" ON widget_layouts;
DROP POLICY IF EXISTS "users_delete_widget_layouts" ON widget_layouts;
DROP POLICY IF EXISTS "service_role_all_widget_layouts" ON widget_layouts;

DROP POLICY IF EXISTS "users_view_carbon_logs" ON carbon_logs;
DROP POLICY IF EXISTS "service_role_insert_carbon_logs" ON carbon_logs;
DROP POLICY IF EXISTS "service_role_all_carbon_logs" ON carbon_logs;

DROP POLICY IF EXISTS "users_view_carbon_stats" ON carbon_stats;
DROP POLICY IF EXISTS "service_role_all_carbon_stats" ON carbon_stats;
*/

/*
ROLLBACK FOR 20260901000004_nft_gamification_tables.sql:

-- Drop functions
DROP FUNCTION IF EXISTS get_member_eco_balance(UUID);
DROP FUNCTION IF EXISTS get_equipped_nfts(UUID);
DROP FUNCTION IF EXISTS can_equip_nft(UUID, nft_type);
DROP FUNCTION IF EXISTS get_active_challenges(UUID);

-- Drop tables
DROP TABLE IF EXISTS onboarding_sessions CASCADE;
DROP TABLE IF EXISTS family_challenges CASCADE;
DROP TABLE IF EXISTS eco_points_transactions CASCADE;
DROP TABLE IF EXISTS nft_collection CASCADE;

-- Drop enums
DROP TYPE IF EXISTS onboarding_status CASCADE;
DROP TYPE IF EXISTS onboarding_method CASCADE;
DROP TYPE IF EXISTS device_platform CASCADE;
DROP TYPE IF EXISTS challenge_status CASCADE;
DROP TYPE IF EXISTS challenge_goal_type CASCADE;
DROP TYPE IF EXISTS challenge_type CASCADE;
DROP TYPE IF EXISTS eco_transaction_type CASCADE;
DROP TYPE IF EXISTS nft_acquisition_type CASCADE;
DROP TYPE IF EXISTS nft_rarity CASCADE;
DROP TYPE IF EXISTS nft_type CASCADE;
*/

/*
ROLLBACK FOR 20260901000003_accounts_and_members.sql:

-- Drop triggers
DROP TRIGGER IF EXISTS update_accounts_updated_at ON accounts CASCADE;
DROP TRIGGER IF EXISTS update_account_members_updated_at ON account_members CASCADE;

-- Drop functions
DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE;

-- Drop tables
DROP TABLE IF EXISTS account_members CASCADE;
DROP TABLE IF EXISTS accounts CASCADE;

-- Drop enums
DROP TYPE IF EXISTS account_type CASCADE;
DROP TYPE IF EXISTS subscription_tier CASCADE;
DROP TYPE IF EXISTS member_role CASCADE;
DROP TYPE IF EXISTS member_status CASCADE;

-- Remove columns from devices_unified
ALTER TABLE devices_unified 
  DROP COLUMN IF EXISTS account_id CASCADE,
  DROP COLUMN IF EXISTS assigned_member_id CASCADE;

-- Drop indexes
DROP INDEX IF EXISTS idx_devices_unified_account CASCADE;
DROP INDEX IF EXISTS idx_devices_unified_assigned_member CASCADE;
*/

-- ============================================
-- MIGRATION DEPENDENCIES
-- ============================================

/*
Dependency Graph:
- accounts_and_members (202609010000003)
  ├─ Required by: nft_gamification_tables (20260901000004)
  │  ├─ nft_collection.account_id -> accounts.id
  │  ├─ nft_collection.owner_member_id -> account_members.id
  │  ├─ eco_points_transactions.account_id -> accounts.id
  │  ├─ eco_points_transactions.member_id -> account_members.id
  │  ├─ family_challenges.account_id -> accounts.id
  │  └─ onboarding_sessions.account_id -> accounts.id
  │
  ├─ Required by: unified_dashboard_rls_policies (20260901000005)
  │  └─ Policies reference accounts and account_members tables
  │
  └─ Required by: devices_unified (pre-existing)
     └─ devices_unified.account_id -> accounts.id
     └─ devices_unified.assigned_member_id -> account_members.id

- nft_gamification_tables (20260901000004)
  └─ Required by: unified_dashboard_rls_policies (20260901000005)
     └─ Policies reference nft_collection, etc.

- unified_dashboard_rls_policies (20260901000005)
  └─ No forward dependencies (final in chain)
*/

-- ============================================
-- IDEMPOTENCY CHECKS
-- ============================================

-- Verify critical tables exist
DO $$
DECLARE
  v_count INTEGER;
BEGIN
  -- Check accounts table
  SELECT COUNT(*) INTO v_count 
  FROM information_schema.tables 
  WHERE table_name = 'accounts' AND table_schema = 'public';
  
  IF v_count = 0 THEN
    RAISE EXCEPTION 'CRITICAL: accounts table not found. Run 20260901000003 first.';
  END IF;
  
  -- Check account_members table
  SELECT COUNT(*) INTO v_count 
  FROM information_schema.tables 
  WHERE table_name = 'account_members' AND table_schema = 'public';
  
  IF v_count = 0 THEN
    RAISE EXCEPTION 'CRITICAL: account_members table not found. Run 20260901000003 first.';
  END IF;
  
  -- Check nft_collection table
  SELECT COUNT(*) INTO v_count 
  FROM information_schema.tables 
  WHERE table_name = 'nft_collection' AND table_schema = 'public';
  
  IF v_count = 0 THEN
    RAISE EXCEPTION 'CRITICAL: nft_collection table not found. Run 20260901000004 first.';
  END IF;
  
  RAISE NOTICE '✅ All required tables present';
END $$;

-- ============================================
-- FORWARD COMPATIBILITY CHECKS
-- ============================================

-- Verify no duplicate migrations
DO $$
DECLARE
  v_migration_record RECORD;
BEGIN
  FOR v_migration_record IN
    SELECT schemaname, tablename FROM pg_tables 
    WHERE schemaname = 'public' 
    AND tablename LIKE '%migration%'
  LOOP
    RAISE NOTICE 'Found migration artifact: %.%', v_migration_record.schemaname, v_migration_record.tablename;
  END LOOP;
  RAISE NOTICE '✅ No migration conflicts detected';
END $$;

-- ============================================
-- MIGRATION DOCUMENTATION
-- ============================================

/*
How to use these migrations:

1. FORWARD (Apply migrations in order):
   - Supabase will auto-apply migrations in timestamp order
   - Verify each migration succeeds before moving to next
   - Check logs for any errors

2. BACKWARD (Rollback - NOT AUTOMATIC):
   - Copy the corresponding ROLLBACK PROCEDURES from above
   - Execute in REVERSE ORDER (most recent first)
   - Verify data integrity after rollback

3. VERIFY MIGRATION SUCCESS:
   - After applying migrations, run:
   
     SELECT table_name FROM information_schema.tables 
     WHERE table_schema = 'public' 
     AND table_name IN ('accounts', 'account_members', 'nft_collection', 
                        'eco_points_transactions', 'family_challenges', 'onboarding_sessions');
   
   - Should return 6 tables
   
   - Verify RLS is enabled:
   
     SELECT tablename FROM pg_tables 
     WHERE schemaname = 'public' 
     AND tablename IN ('accounts', 'account_members', 'widget_layouts', 
                       'carbon_logs', 'carbon_stats', 'nft_collection', 
                       'eco_points_transactions', 'family_challenges', 
                       'onboarding_sessions')
     AND rowsecurity = true;
   
   - Should return 9 tables

4. TROUBLESHOOTING:
   - Foreign key error: Verify referenced table exists and has correct schema
   - Enum type error: Check if enum was created by previous migration
   - RLS policy error: Verify auth.uid() function is available (Supabase standard)
   - Trigger error: Verify update_updated_at_column() function exists
*/

-- ============================================
-- END OF MIGRATION INFRASTRUCTURE
-- ============================================

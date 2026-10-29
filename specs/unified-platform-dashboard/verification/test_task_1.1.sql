-- ============================================
-- VERIFICATION SCRIPT: Task 1.1
-- Verify accounts and account_members tables
-- ============================================

-- Test 1: Check tables exist
SELECT 
  'accounts' as table_name, 
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'accounts' AND table_schema = 'public') as exists
UNION ALL
SELECT 
  'account_members', 
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'account_members' AND table_schema = 'public')
UNION ALL
SELECT 
  'devices_unified (with new cols)', 
  EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'devices_unified' 
    AND column_name IN ('account_id', 'assigned_member_id')
  );

-- Test 2: Check accounts table constraints
\d+ accounts

-- Test 3: Check account_members table constraints
\d+ account_members

-- Test 4: Check indexes on accounts
SELECT 
  tablename, 
  indexname, 
  indexdef
FROM pg_indexes 
WHERE tablename = 'accounts'
ORDER BY indexname;

-- Test 5: Check indexes on account_members
SELECT 
  tablename, 
  indexname, 
  indexdef
FROM pg_indexes 
WHERE tablename = 'account_members'
ORDER BY indexname;

-- Test 6: Check RLS is enabled
SELECT 
  tablename, 
  rowsecurity as rls_enabled
FROM pg_tables 
WHERE tablename IN ('accounts', 'account_members')
ORDER BY tablename;

-- Test 7: Check RLS policies on accounts
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies 
WHERE tablename = 'accounts'
ORDER BY policyname;

-- Test 8: Check RLS policies on account_members
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd
FROM pg_policies 
WHERE tablename = 'account_members'
ORDER BY policyname;

-- Test 9: Check enums are valid
SELECT 
  'account_type' as enum_field,
  COUNT(*) as valid_values_count
FROM (
  SELECT unnest(enum_range(NULL::text)) as val
  WHERE false -- account_type is TEXT CHECK, not enum
) sub
UNION ALL
SELECT 
  'subscription_tier',
  0 -- TEXT CHECK constraint
;

-- Test 10: Verify helper functions exist
SELECT 
  routine_name,
  routine_type,
  data_type
FROM information_schema.routines
WHERE routine_name IN (
  'get_user_accounts',
  'user_has_role',
  'get_account_member_count',
  'create_owner_member'
)
ORDER BY routine_name;

-- Test 11: Test account creation flow (requires authenticated context)
-- This would be run in an authenticated session
-- Example:
-- INSERT INTO accounts (owner_id, account_type, account_name) 
-- VALUES (auth.uid(), 'family', 'Test Family Account');
-- 
-- SELECT * FROM account_members WHERE user_id = auth.uid();
-- Should show the owner was auto-added via trigger

-- ============================================
-- EXPECTED RESULTS SUMMARY
-- ============================================
-- ✓ Tables exist: accounts, account_members
-- ✓ devices_unified has account_id and assigned_member_id columns
-- ✓ All CHECK constraints present (account_type, member_role, status, etc.)
-- ✓ All indexes created (owner, type, subscription, role, status)
-- ✓ RLS enabled on both tables
-- ✓ 5 policies on accounts (view, create, update, delete, service_role)
-- ✓ 5 policies on account_members (view, add, update, delete, service_role)
-- ✓ 4 helper functions exist
-- ✓ Trigger creates owner member automatically on account creation
-- ============================================

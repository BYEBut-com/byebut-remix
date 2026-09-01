-- ============================================
-- VERIFICATION SCRIPT FOR TASK 1.1
-- Create core accounts and members tables
-- ============================================

-- Verify accounts table exists
SELECT 
  table_name,
  table_schema
FROM information_schema.tables
WHERE table_name = 'accounts' 
  AND table_schema = 'public';

-- Expected: 1 row with table_name = 'accounts', table_schema = 'public'

-- Verify account_members table exists
SELECT 
  table_name,
  table_schema
FROM information_schema.tables
WHERE table_name = 'account_members' 
  AND table_schema = 'public';

-- Expected: 1 row with table_name = 'account_members', table_schema = 'public'

-- Check accounts table structure
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'accounts'
ORDER BY ordinal_position;

-- Expected columns:
-- id (uuid, NOT NULL, gen_random_uuid())
-- owner_id (uuid, NOT NULL)
-- account_type (text, NOT NULL, CHECK constraint)
-- account_name (text, NOT NULL)
-- account_avatar_url (text, YES)
-- tenant_data (jsonb, YES, '{}'::jsonb)
-- widget_layout (jsonb, YES, '[]'::jsonb)
-- subscription_tier (text, YES, 'free')
-- subscription_status (text, YES, 'active')
-- subscription_expires_at (timestamp with time zone, YES)
-- created_at (timestamp with time zone, NOT NULL, NOW())
-- updated_at (timestamp with time zone, NOT NULL, NOW())
-- last_active_at (timestamp with time zone, NOT NULL, NOW())

-- Check account_members table structure
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'account_members'
ORDER BY ordinal_position;

-- Expected columns:
-- id (uuid, NOT NULL, gen_random_uuid())
-- account_id (uuid, NOT NULL)
-- user_id (uuid, NOT NULL)
-- member_role (text, NOT NULL, CHECK constraint)
-- display_name (text, YES)
-- age (integer, YES)
-- avatar_url (text, YES)
-- member_metadata (jsonb, YES, '{}'::jsonb)
-- status (text, NOT NULL, 'pending')
-- invited_at (timestamp with time zone, NOT NULL, NOW())
-- joined_at (timestamp with time zone, YES)
-- last_active_at (timestamp with time zone, YES)
-- created_at (timestamp with time zone, NOT NULL, NOW())
-- updated_at (timestamp with time zone, NOT NULL, NOW())

-- Check indexes on accounts table
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'accounts'
  AND schemaname = 'public'
ORDER BY indexname;

-- Expected indexes:
-- idx_accounts_owner
-- idx_accounts_type
-- idx_accounts_subscription
-- idx_accounts_last_active

-- Check indexes on account_members table
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'account_members'
  AND schemaname = 'public'
ORDER BY indexname;

-- Expected indexes:
-- idx_account_members_account
-- idx_account_members_user
-- idx_account_members_role
-- idx_account_members_status
-- idx_account_members_last_active

-- Check RLS is enabled on both tables
SELECT 
  tablename,
  rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND (tablename = 'accounts' OR tablename = 'account_members')
ORDER BY tablename;

-- Expected:
-- accounts | true
-- account_members | true

-- Check RLS policies on accounts table
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  qual,
  with_check
FROM pg_policies
WHERE tablename = 'accounts'
  AND schemaname = 'public'
ORDER BY policyname;

-- Expected policies:
-- users_view_own_accounts (SELECT)
-- users_create_accounts (INSERT)
-- owners_update_accounts (UPDATE)
-- owners_delete_accounts (DELETE)
-- service_role_all_accounts (ALL)

-- Check RLS policies on account_members table
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  qual,
  with_check
FROM pg_policies
WHERE tablename = 'account_members'
  AND schemaname = 'public'
ORDER BY policyname;

-- Expected policies:
-- users_view_account_members (SELECT)
-- admins_add_members (INSERT)
-- admins_update_members (UPDATE)
-- admins_delete_members (DELETE)
-- service_role_all_members (ALL)

-- Check triggers on accounts table
SELECT 
  trigger_name,
  action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND event_object_table = 'accounts'
ORDER BY trigger_name;

-- Expected triggers:
-- update_accounts_updated_at
-- accounts_create_owner_member

-- Check triggers on account_members table
SELECT 
  trigger_name,
  action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND event_object_table = 'account_members'
ORDER BY trigger_name;

-- Expected triggers:
-- update_account_members_updated_at

-- Check foreign key constraints
SELECT 
  constraint_name,
  table_name,
  column_name,
  foreign_table_name,
  foreign_column_name
FROM information_schema.key_column_usage
WHERE table_name IN ('accounts', 'account_members')
  AND constraint_type = 'FOREIGN KEY'
ORDER BY constraint_name;

-- Expected FKs:
-- accounts.owner_id -> auth.users.id
-- account_members.account_id -> accounts.id
-- account_members.user_id -> auth.users.id

-- Test RLS isolation: Create test accounts
-- (only if you want to test RLS functionality)
-- Run after setting a test user via auth.uid() mock or similar

-- Check if devices_unified has new columns
SELECT 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_name = 'devices_unified'
  AND column_name IN ('account_id', 'assigned_member_id')
ORDER BY ordinal_position;

-- Expected columns:
-- account_id (uuid, YES)
-- assigned_member_id (uuid, YES)

-- ============================================
-- END OF VERIFICATION
-- ============================================

# Task 1.1 Verification Guide

## Migration Created

**File:** `supabase/migrations/20260901000003_accounts_and_members.sql`

## What This Migration Does

1. **Creates `accounts` table:**
   - Tenant root entity with `account_type` enum (individual, family, enterprise, school, government)
   - Subscription management fields (`subscription_tier`, `subscription_status`)
   - Widget layout configuration (JSONB)
   - Tenant-specific data (JSONB)
   - Audit fields (created_at, updated_at, last_active_at)

2. **Creates `account_members` table:**
   - Multi-user membership with role-based access
   - `member_role` enum (owner, admin, parent, child, employee, manager, teacher, student, staff, public_user)
   - Member status tracking (pending, active, suspended, removed)
   - Member metadata (JSONB for extensibility)
   - Invitation and activity tracking

3. **Updates `devices_unified` table:**
   - Adds `account_id` column (links device to account)
   - Adds `assigned_member_id` column (links device to member)
   - Creates indexes for new columns

4. **Implements Row-Level Security (RLS):**
   - Account isolation policies (users only see accounts they own or are members of)
   - Role-based member management (admins/owners can manage members)
   - Service role bypass for backend operations

5. **Creates helper functions:**
   - `get_user_accounts()` - Get user's accounts with member info
   - `user_has_role()` - Check if user has specific role in account
   - `get_account_member_count()` - Count active members
   - `create_owner_member()` - Trigger to auto-add owner as member

6. **Creates triggers:**
   - Auto-update `updated_at` on changes
   - Auto-create owner member when account is created

## How to Execute the Migration

### Option 1: Using Supabase CLI (Local Development)

```bash
# Start local Supabase (if not running)
supabase start

# Run the migration
supabase db reset

# Or apply just this migration
supabase migration up
```

### Option 2: Using Supabase Dashboard (Production)

1. Open Supabase Dashboard → SQL Editor
2. Copy the contents of `supabase/migrations/20260901000003_accounts_and_members.sql`
3. Paste into SQL Editor
4. Click "Run"
5. Verify no errors in output

### Option 3: Using psql CLI

```bash
# Get database URL from .env or Supabase dashboard
psql "$DATABASE_URL" -f supabase/migrations/20260901000003_accounts_and_members.sql
```

## Verification Steps

### Step 1: Check Tables Exist

Run in SQL Editor:

```sql
\dt accounts
\dt account_members
```

**Expected:** Both tables should exist with proper structure.

### Step 2: Check Constraints

```sql
\d+ accounts
```

**Expected output should show:**

- CHECK constraints on `account_type`, `subscription_tier`, `subscription_status`
- UNIQUE constraint on `(owner_id, account_name)`
- Foreign key to `auth.users(id)`

```sql
\d+ account_members
```

**Expected output should show:**

- CHECK constraints on `member_role`, `status`, `age`
- UNIQUE constraint on `(account_id, user_id)`
- Foreign keys to `accounts(id)` and `auth.users(id)`

### Step 3: Verify Indexes

```sql
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename IN ('accounts', 'account_members')
ORDER BY tablename, indexname;
```

**Expected indexes:**

**accounts:**

- `idx_accounts_owner` ON owner_id
- `idx_accounts_type` ON account_type
- `idx_accounts_subscription` ON (subscription_tier, subscription_status)
- `idx_accounts_last_active` ON last_active_at DESC

**account_members:**

- `idx_account_members_account` ON account_id
- `idx_account_members_user` ON user_id
- `idx_account_members_role` ON (account_id, member_role)
- `idx_account_members_status` ON (account_id, status)
- `idx_account_members_last_active` ON last_active_at DESC

### Step 4: Verify RLS Policies

```sql
SELECT tablename, policyname, cmd
FROM pg_policies
WHERE tablename IN ('accounts', 'account_members')
ORDER BY tablename, policyname;
```

**Expected policies:**

**accounts (5 policies):**

1. `users_view_own_accounts` - SELECT
2. `users_create_accounts` - INSERT
3. `owners_update_accounts` - UPDATE
4. `owners_delete_accounts` - DELETE
5. `service_role_all_accounts` - ALL

**account_members (5 policies):**

1. `users_view_account_members` - SELECT
2. `admins_add_members` - INSERT
3. `admins_update_members` - UPDATE
4. `admins_delete_members` - DELETE
5. `service_role_all_members` - ALL

### Step 5: Verify Helper Functions

```sql
SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_name IN (
  'get_user_accounts',
  'user_has_role',
  'get_account_member_count',
  'create_owner_member'
)
ORDER BY routine_name;
```

**Expected:** All 4 functions should exist as `FUNCTION` type.

### Step 6: Verify Triggers

```sql
SELECT trigger_name, event_object_table, action_timing, event_manipulation
FROM information_schema.triggers
WHERE event_object_table IN ('accounts', 'account_members')
ORDER BY event_object_table, trigger_name;
```

**Expected triggers:**

- `update_accounts_updated_at` on accounts (BEFORE UPDATE)
- `accounts_create_owner_member` on accounts (AFTER INSERT)
- `update_account_members_updated_at` on account_members (BEFORE UPDATE)

### Step 7: Test Account Creation (Requires Auth Session)

This test requires an authenticated Supabase session. Use the Supabase Dashboard SQL Editor or a backend endpoint with service role:

```sql
-- Insert test account
INSERT INTO accounts (owner_id, account_type, account_name)
VALUES (
  (SELECT id FROM auth.users LIMIT 1), -- Replace with real user ID
  'family',
  'Test Family Account'
) RETURNING *;

-- Verify owner was auto-added as member
SELECT
  am.id,
  am.member_role,
  am.status,
  am.joined_at,
  a.account_name
FROM account_members am
JOIN accounts a ON am.account_id = a.id
WHERE a.account_name = 'Test Family Account';
```

**Expected:**

- Account created successfully
- Owner automatically added to `account_members` with `member_role = 'owner'` and `status = 'active'`

### Step 8: Test RLS Isolation (Requires Two Auth Sessions)

**This test requires two different authenticated users:**

```sql
-- As User A: Create account
INSERT INTO accounts (owner_id, account_type, account_name)
VALUES (auth.uid(), 'individual', 'User A Account');

-- As User B: Try to view User A's account
SELECT * FROM accounts WHERE account_name = 'User A Account';
```

**Expected:** User B should NOT see User A's account (empty result).

## Automated Verification Script

Run the automated verification script:

```bash
# Using psql
psql "$DATABASE_URL" -f .kiro/specs/unified-platform-dashboard/verification/test_task_1.1.sql

# Or copy/paste into Supabase SQL Editor
```

## Success Criteria

✅ **All checks pass when:**

1. `accounts` table exists with all columns and constraints
2. `account_members` table exists with all columns and constraints
3. `devices_unified` has `account_id` and `assigned_member_id` columns
4. All 8+ indexes created on both tables
5. RLS enabled on both tables
6. 10 RLS policies created (5 per table)
7. 4 helper functions exist and are callable
8. 3 triggers exist and fire correctly
9. Creating an account automatically creates owner member
10. RLS prevents cross-tenant data access

## Rollback (If Needed)

If you need to rollback this migration:

```sql
-- Drop tables (cascade will remove related objects)
DROP TABLE IF EXISTS account_members CASCADE;
DROP TABLE IF EXISTS accounts CASCADE;

-- Remove columns from devices_unified
ALTER TABLE devices_unified
  DROP COLUMN IF EXISTS account_id,
  DROP COLUMN IF EXISTS assigned_member_id;

-- Drop helper functions
DROP FUNCTION IF EXISTS get_user_accounts(UUID);
DROP FUNCTION IF EXISTS user_has_role(UUID, UUID, TEXT[]);
DROP FUNCTION IF EXISTS get_account_member_count(UUID);
DROP FUNCTION IF EXISTS create_owner_member();
```

## Next Steps

After verifying this migration:

1. Proceed to Task 1.2: Create widget and carbon tracking tables
2. Test account creation via API endpoints (Phase 2)
3. Implement frontend account management UI (Phase 2)

## Notes

- This migration is **idempotent** - it uses `IF NOT EXISTS` where possible
- The migration includes comprehensive comments for documentation
- RLS policies enforce strict tenant isolation (Requirement 2.1-2.9)
- The trigger pattern auto-creates owner members (Requirement 1.3)
- All tables have proper cascade delete for data integrity

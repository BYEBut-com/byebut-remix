-- Verification script for Task 3: external_reference column on subscriptions table
-- This script verifies the migration was applied successfully
-- Run with: psql -f scripts/verify-task3-migration.sql

-- Check 1: Verify column exists
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns 
WHERE table_name='subscriptions' 
  AND column_name='external_reference';

-- Expected output:
-- column_name        | data_type | is_nullable | column_default
-- -------------------+-----------+-------------+---------------
-- external_reference | text      | YES         | NULL

-- Check 2: Verify UNIQUE constraint exists
SELECT
  conname AS constraint_name,
  contype AS constraint_type,
  pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'subscriptions'::regclass
  AND conname LIKE '%external_reference%';

-- Expected output should include a UNIQUE constraint

-- Check 3: Verify index exists
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'subscriptions'
  AND indexname LIKE '%external_reference%';

-- Expected output should show idx_subscriptions_external_reference with partial index

-- Check 4: Test idempotency - try inserting duplicate external_reference
-- This should fail with unique constraint violation
-- (Commented out to avoid actual data modification in verification)
-- INSERT INTO subscriptions (user_id, plan_tier, status, external_reference) 
-- VALUES ('00000000-0000-0000-0000-000000000001', 'free', 'active', 'TEST_REF_001');
-- INSERT INTO subscriptions (user_id, plan_tier, status, external_reference) 
-- VALUES ('00000000-0000-0000-0000-000000000002', 'free', 'active', 'TEST_REF_001');
-- Expected: Second insert should fail with "duplicate key value violates unique constraint"

-- Check 5: Verify comment exists
SELECT 
  col_description('subscriptions'::regclass, ordinal_position) AS column_comment
FROM information_schema.columns 
WHERE table_name = 'subscriptions' 
  AND column_name = 'external_reference';

-- Expected output should contain text about "Mercado Pago" and "idempotency"

\echo ''
\echo '✅ Verification complete. If all queries returned expected results, Task 3 is successful.'

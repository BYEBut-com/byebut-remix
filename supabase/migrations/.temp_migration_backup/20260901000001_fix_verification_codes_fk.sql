-- =====================================================
-- MIGRATION: Fix verification_codes Foreign Key
-- Fix reference to deprecated devices table
-- =====================================================
--
-- Date: 2026-09-01
-- Author: ByeBut Security Team
-- Severity: P1 - HIGH (Fixes broken FK after devices_unified migration)
--
-- Description:
-- The verification_codes table was created on 2026-08-04 with a foreign key
-- to devices(id). Since then, devices_unified became the canonical table
-- (2026-08-27) and devices is now a view. This migration fixes the FK
-- reference to point to devices_unified instead.
--
-- Related:
-- - Requirements 1.2, 1.6 (GDPR Art. 8 Parental Verification)
-- - Task 1.3: Create verification_codes table migration
--
-- =====================================================

BEGIN;

-- First, verify that verification_codes table exists
-- If it doesn't exist, this migration was already applied or the table was dropped
-- In that case, we skip and return success
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'verification_codes'
    ) THEN
        RAISE NOTICE '[Info] ℹ️  Table verification_codes does not exist. Skipping migration.';
        RETURN;
    END IF;
END $$;

-- Drop the old foreign key constraint referencing deprecated devices table
-- Use IF EXISTS to handle case where constraint may have already been fixed or dropped
ALTER TABLE verification_codes
DROP CONSTRAINT IF EXISTS verification_codes_device_id_fkey;

-- Add new foreign key constraint referencing devices_unified
-- Only add if it doesn't already exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'verification_codes_device_id_fkey'
        AND table_name = 'verification_codes'
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE verification_codes
        ADD CONSTRAINT verification_codes_device_id_fkey
            FOREIGN KEY (device_id)
            REFERENCES devices_unified(id)
            ON DELETE CASCADE;
        
        RAISE NOTICE '[Success] ✅ Foreign key constraint verification_codes_device_id_fkey created';
    ELSE
        RAISE NOTICE '[Info] ℹ️  Foreign key constraint verification_codes_device_id_fkey already exists';
    END IF;
END $$;

-- Update comment to reflect the fix
COMMENT ON TABLE verification_codes IS 'Verification codes for parental consent (GDPR Art. 8) and account recovery. FK fixed to reference devices_unified (2026-09-01)';

-- Verify the constraint was created successfully
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'verification_codes_device_id_fkey'
        AND table_name = 'verification_codes'
        AND table_schema = 'public'
    ) THEN
        RAISE NOTICE '[Success] ✅ Foreign key constraint verification_codes_device_id_fkey verified';
    ELSE
        RAISE WARNING '[Warning] ⚠️  Foreign key constraint verification_codes_device_id_fkey not found after migration';
    END IF;
END $$;

COMMIT;

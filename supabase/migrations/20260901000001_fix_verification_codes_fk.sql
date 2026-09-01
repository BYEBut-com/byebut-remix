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

-- Drop the old foreign key constraint referencing deprecated devices table
ALTER TABLE verification_codes
DROP CONSTRAINT IF EXISTS verification_codes_device_id_fkey;

-- Add new foreign key constraint referencing devices_unified
ALTER TABLE verification_codes
ADD CONSTRAINT verification_codes_device_id_fkey
    FOREIGN KEY (device_id)
    REFERENCES devices_unified(id)
    ON DELETE CASCADE;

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
    ) THEN
        RAISE NOTICE '[Success] ✅ Foreign key constraint verification_codes_device_id_fkey created successfully';
    ELSE
        RAISE EXCEPTION '[Error] ❌ Failed to create foreign key constraint';
    END IF;
END $$;

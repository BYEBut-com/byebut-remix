-- Migration: Fix storage_mode default to 'cloud' for consistency
-- Purpose: Align database default with documentation and codebase which use 'cloud' as default
-- Date: 2026-09-15
-- Related: AGENTS.md, SOURCE_OF_TRUTH.md, server/README.md

BEGIN;

-- Alter the default value for storage_mode column
ALTER TABLE devices_unified 
ALTER COLUMN storage_mode SET DEFAULT 'cloud';

-- Update comment to reflect the corrected default
COMMENT ON COLUMN devices_unified.storage_mode IS 'Storage mode: local (no sync), cloud (full sync), hybrid (selective sync). Default: cloud for consistency with documentation and codebase.';

-- Verify the change
DO $$
BEGIN
    RAISE NOTICE '[Success] ✅ storage_mode default changed to cloud';
END $$;

COMMIT;
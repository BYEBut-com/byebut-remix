-- ============================================================================
-- BACKFILL SCRIPT: Populate tenant_id for existing biological records
-- ============================================================================
-- This script safely backfills tenant_id (=user_id for single-tenant legacy data)
-- For use AFTER deploying Phase 8 (multi-tenant organizations)
-- 
-- SAFETY:
-- - Idempotent: can run multiple times without duplication
-- - Incremental: processes 1000 records at a time
-- - Verifies table/column existence before proceeding
-- - Logs progress to console
-- ============================================================================

-- Check if biological_metrics table exists and has tenant_id column
DO $$
DECLARE
  v_table_exists boolean;
  v_column_exists boolean;
  v_total_rows integer := 0;
  v_backfilled_rows integer := 0;
  v_batch_size integer := 1000;
  v_offset integer := 0;
BEGIN
  -- Verify biological_metrics table
  SELECT EXISTS(
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'biological_metrics'
  ) INTO v_table_exists;

  IF NOT v_table_exists THEN
    RAISE NOTICE '[BACKFILL] biological_metrics table not found. Skipping.';
    RETURN;
  END IF;

  -- Verify tenant_id column exists
  SELECT EXISTS(
    SELECT FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'biological_metrics' 
    AND column_name = 'tenant_id'
  ) INTO v_column_exists;

  IF NOT v_column_exists THEN
    RAISE NOTICE '[BACKFILL] tenant_id column not found on biological_metrics. Skipping.';
    RETURN;
  END IF;

  -- Count total rows with NULL tenant_id
  SELECT COUNT(*)
  INTO v_total_rows
  FROM biological_metrics
  WHERE tenant_id IS NULL;

  RAISE NOTICE '[BACKFILL] Starting backfill: % rows with NULL tenant_id', v_total_rows;

  -- Backfill in batches of 1000
  WHILE v_offset < v_total_rows LOOP
    UPDATE biological_metrics
    SET tenant_id = user_id
    WHERE id IN (
      SELECT id FROM biological_metrics
      WHERE tenant_id IS NULL
      ORDER BY created_at ASC
      LIMIT v_batch_size
      OFFSET v_offset
    );

    v_backfilled_rows := v_backfilled_rows + FOUND::int;
    v_offset := v_offset + v_batch_size;

    RAISE NOTICE '[BACKFILL] Progress: % of % rows backfilled', 
      LEAST(v_offset, v_total_rows), v_total_rows;

    -- Small delay to avoid overwhelming the database
    PERFORM pg_sleep(0.1);
  END LOOP;

  RAISE NOTICE '[BACKFILL] Complete: % rows backfilled successfully', v_backfilled_rows;
END $$;

-- ============================================================================
-- Backfill biological_alerts (same pattern)
-- ============================================================================
DO $$
DECLARE
  v_table_exists boolean;
  v_column_exists boolean;
  v_total_rows integer := 0;
  v_backfilled_rows integer := 0;
  v_batch_size integer := 1000;
  v_offset integer := 0;
BEGIN
  SELECT EXISTS(
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'biological_alerts'
  ) INTO v_table_exists;

  IF NOT v_table_exists THEN
    RAISE NOTICE '[BACKFILL] biological_alerts table not found. Skipping.';
    RETURN;
  END IF;

  SELECT EXISTS(
    SELECT FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'biological_alerts' 
    AND column_name = 'tenant_id'
  ) INTO v_column_exists;

  IF NOT v_column_exists THEN
    RAISE NOTICE '[BACKFILL] tenant_id column not found on biological_alerts. Skipping.';
    RETURN;
  END IF;

  SELECT COUNT(*)
  INTO v_total_rows
  FROM biological_alerts
  WHERE tenant_id IS NULL;

  RAISE NOTICE '[BACKFILL] Starting backfill: % rows with NULL tenant_id in biological_alerts', v_total_rows;

  WHILE v_offset < v_total_rows LOOP
    UPDATE biological_alerts
    SET tenant_id = user_id
    WHERE id IN (
      SELECT id FROM biological_alerts
      WHERE tenant_id IS NULL
      ORDER BY created_at ASC
      LIMIT v_batch_size
      OFFSET v_offset
    );

    v_backfilled_rows := v_backfilled_rows + FOUND::int;
    v_offset := v_offset + v_batch_size;

    RAISE NOTICE '[BACKFILL] Progress: % of % rows backfilled in biological_alerts', 
      LEAST(v_offset, v_total_rows), v_total_rows;

    PERFORM pg_sleep(0.1);
  END LOOP;

  RAISE NOTICE '[BACKFILL] Complete: % rows backfilled in biological_alerts', v_backfilled_rows;
END $$;

-- ============================================================================
-- Backfill biological_audit_log (same pattern)
-- ============================================================================
DO $$
DECLARE
  v_table_exists boolean;
  v_column_exists boolean;
  v_total_rows integer := 0;
  v_backfilled_rows integer := 0;
  v_batch_size integer := 1000;
  v_offset integer := 0;
BEGIN
  SELECT EXISTS(
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'biological_audit_log'
  ) INTO v_table_exists;

  IF NOT v_table_exists THEN
    RAISE NOTICE '[BACKFILL] biological_audit_log table not found. Skipping.';
    RETURN;
  END IF;

  SELECT EXISTS(
    SELECT FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'biological_audit_log' 
    AND column_name = 'tenant_id'
  ) INTO v_column_exists;

  IF NOT v_column_exists THEN
    RAISE NOTICE '[BACKFILL] tenant_id column not found on biological_audit_log. Skipping.';
    RETURN;
  END IF;

  SELECT COUNT(*)
  INTO v_total_rows
  FROM biological_audit_log
  WHERE tenant_id IS NULL;

  RAISE NOTICE '[BACKFILL] Starting backfill: % rows with NULL tenant_id in biological_audit_log', v_total_rows;

  WHILE v_offset < v_total_rows LOOP
    UPDATE biological_audit_log
    SET tenant_id = user_id
    WHERE id IN (
      SELECT id FROM biological_audit_log
      WHERE tenant_id IS NULL
      ORDER BY created_at ASC
      LIMIT v_batch_size
      OFFSET v_offset
    );

    v_backfilled_rows := v_backfilled_rows + FOUND::int;
    v_offset := v_offset + v_batch_size;

    RAISE NOTICE '[BACKFILL] Progress: % of % rows backfilled in biological_audit_log', 
      LEAST(v_offset, v_total_rows), v_total_rows;

    PERFORM pg_sleep(0.1);
  END LOOP;

  RAISE NOTICE '[BACKFILL] Complete: % rows backfilled in biological_audit_log', v_backfilled_rows;
END $$;

-- ============================================================================
-- SUMMARY
-- ============================================================================
-- After running this script, all legacy records should have tenant_id = user_id
-- This allows them to be visible in single-tenant context (ENABLE_MULTI_TENANT=false)
-- 
-- ROLLBACK (if needed):
-- UPDATE biological_metrics SET tenant_id = NULL WHERE tenant_id = user_id;
-- UPDATE biological_alerts SET tenant_id = NULL WHERE tenant_id = user_id;
-- UPDATE biological_audit_log SET tenant_id = NULL WHERE tenant_id = user_id;
-- ============================================================================

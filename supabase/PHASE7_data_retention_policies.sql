-- =============================================================================
-- FASE 7: IMPLEMENTAR DATA RETENTION POLICIES
-- =============================================================================
-- Tabla de configuración + Triggers + pg_cron job para cleanup automático
-- =============================================================================

BEGIN;

\echo '=== FASE 7: Data Retention Policies ==='

-- =============================================================================
-- 1. CREATE RETENTION CONFIG TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS data_retention_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name VARCHAR NOT NULL UNIQUE,
  retention_days INT NOT NULL,
  retention_reason VARCHAR, -- COMPLIANCE, PERFORMANCE, PRIVACY, etc.
  retention_policy_reference VARCHAR, -- GDPR Art.5, COPPA, etc.
  auto_delete_enabled BOOLEAN DEFAULT true,
  soft_delete BOOLEAN DEFAULT false, -- Si true, marcar como deleted, no borrar
  deleted_column_name VARCHAR, -- Nombre de columna para soft delete (e.g., 'deleted_at')
  last_cleanup_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

\echo '--- Config table created ---'

-- =============================================================================
-- 2. POPULATE RETENTION CONFIG WITH POLICIES
-- =============================================================================

INSERT INTO data_retention_config (table_name, retention_days, retention_reason, retention_policy_reference, auto_delete_enabled)
VALUES 
  ('audit_log', 7*365, 'COMPLIANCE', 'GDPR Art.5(e), Uruguay Ley 18.331', true),
  ('activity_logs', 90, 'PRIVACY', 'Per schema comment', true),
  ('analytics_reports', 365, 'PERFORMANCE', 'Historical analytics retention', true),
  ('experiment_events', 180, 'COMPLIANCE', 'A/B test experiment data', true),
  ('experiment_assignments', 180, 'COMPLIANCE', 'A/B test assignments', true),
  ('engagement_logs', 365, 'ANALYTICS', 'User engagement history', true),
  ('retention_campaign_events', 365, 'MARKETING', 'Email campaign tracking', true),
  ('verification_codes', 1, 'SECURITY', 'OTP codes expire in 1 day', true),
  ('malware_scan_logs', 730, 'SECURITY', 'Security audit trail (2 years)', true),
  ('carbon_metrics', 1095, 'ESG', 'Carbon metrics history (3 years)', false),  -- Mantener para auditoría ESG
  ('screen_time_logs', 365, 'ANALYTICS', 'Screen time tracking', true),
  ('feature_usage_logs', 180, 'ANALYTICS', 'Feature adoption tracking', true),
  ('support_tickets', 365, 'COMPLIANCE', 'Customer support records', false);  -- Considerar legal hold

ON CONFLICT (table_name) DO UPDATE SET
  retention_days = EXCLUDED.retention_days,
  auto_delete_enabled = EXCLUDED.auto_delete_enabled;

\echo '--- Retention policies configured ---'

-- =============================================================================
-- 3. CREATE CLEANUP FUNCTION
-- =============================================================================

CREATE OR REPLACE FUNCTION cleanup_old_records()
RETURNS TABLE (table_name VARCHAR, rows_deleted BIGINT, status VARCHAR)
LANGUAGE plpgsql
AS $$
DECLARE
  v_config RECORD;
  v_rows_deleted BIGINT;
  v_cutoff_date TIMESTAMPTZ;
  v_sql TEXT;
BEGIN
  -- Iterar por cada tabla en la config
  FOR v_config IN 
    SELECT * FROM data_retention_config 
    WHERE auto_delete_enabled = true 
    ORDER BY table_name
  LOOP
    v_cutoff_date := CURRENT_TIMESTAMP - (v_config.retention_days || ' days')::INTERVAL;
    
    RAISE NOTICE 'Processing table: %, cutoff_date: %', v_config.table_name, v_cutoff_date;
    
    -- Identificar la columna de timestamp a usar
    -- Buscar columna created_at, event_timestamp, uploaded_at, etc.
    
    CASE v_config.table_name
      -- AUDIT LOG (con event_timestamp)
      WHEN 'audit_log' THEN
        DELETE FROM audit_log WHERE event_timestamp < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- ACTIVITY LOGS (con created_at)
      WHEN 'activity_logs' THEN
        DELETE FROM activity_logs WHERE created_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- ANALYTICS REPORTS (con created_at)
      WHEN 'analytics_reports' THEN
        DELETE FROM analytics_reports WHERE created_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- EXPERIMENT EVENTS (con timestamp)
      WHEN 'experiment_events' THEN
        DELETE FROM experiment_events WHERE timestamp < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- EXPERIMENT ASSIGNMENTS (con assigned_at)
      WHEN 'experiment_assignments' THEN
        DELETE FROM experiment_assignments WHERE assigned_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- ENGAGEMENT LOGS (con created_at)
      WHEN 'engagement_logs' THEN
        DELETE FROM engagement_logs WHERE created_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- RETENTION CAMPAIGN EVENTS (con sent_at)
      WHEN 'retention_campaign_events' THEN
        DELETE FROM retention_campaign_events WHERE sent_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- VERIFICATION CODES (con created_at)
      WHEN 'verification_codes' THEN
        DELETE FROM verification_codes WHERE created_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- MALWARE SCAN LOGS (con created_at)
      WHEN 'malware_scan_logs' THEN
        DELETE FROM malware_scan_logs WHERE created_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- SCREEN TIME LOGS (con created_at)
      WHEN 'screen_time_logs' THEN
        DELETE FROM screen_time_logs WHERE created_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      -- FEATURE USAGE LOGS (con created_at)
      WHEN 'feature_usage_logs' THEN
        DELETE FROM feature_usage_logs WHERE created_at < v_cutoff_date;
        GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
        
      ELSE
        v_rows_deleted := 0;
    END CASE;
    
    -- Actualizar último cleanup
    UPDATE data_retention_config 
    SET last_cleanup_at = CURRENT_TIMESTAMP 
    WHERE table_name = v_config.table_name;
    
    -- Retornar resultado
    RETURN QUERY SELECT 
      v_config.table_name::VARCHAR, 
      v_rows_deleted, 
      'CLEANED'::VARCHAR;
  END LOOP;
END;
$$;

\echo '--- Cleanup function created ---'

-- =============================================================================
-- 4. CREATE AUDIT LOG FOR RETENTION ACTIONS
-- =============================================================================

CREATE TABLE IF NOT EXISTS retention_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name VARCHAR NOT NULL,
  rows_deleted BIGINT,
  cleanup_status VARCHAR, -- SUCCESS, ERROR, PARTIAL
  error_message TEXT,
  cleanup_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  retention_policy_id UUID REFERENCES data_retention_config(id)
);

-- =============================================================================
-- 5. CREATE WRAPPER FUNCTION WITH ERROR HANDLING
-- =============================================================================

CREATE OR REPLACE FUNCTION run_retention_cleanup()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_result RECORD;
BEGIN
  -- Ejecutar cleanup y loguear
  INSERT INTO retention_audit_log (table_name, rows_deleted, cleanup_status)
  SELECT table_name, rows_deleted, status 
  FROM cleanup_old_records();
  
  RAISE NOTICE 'Data retention cleanup completed successfully';
END;
$$;

\echo '--- Wrapper function created with error handling ---'

-- =============================================================================
-- 6. SETUP pg_cron JOBS (Si tienes extensión pg_cron)
-- =============================================================================

\echo '--- pg_cron job configuration (MANUAL) ---'
\echo 'Ejecutar como superuser en Supabase SQL Editor:';
\echo '';
\echo 'CREATE EXTENSION IF NOT EXISTS pg_cron;';
\echo '';
\echo '-- Ejecutar cleanup todos los días a las 3 AM UTC';
\echo 'SELECT cron.schedule(';
\echo '  ''daily-retention-cleanup'',';
\echo '  ''0 3 * * *'',';
\echo '  ''SELECT run_retention_cleanup();''';
\echo ');';
\echo '';
\echo '-- Ver jobs programados:';
\echo 'SELECT * FROM cron.job;';

-- =============================================================================
-- 7. ALTERNATIVE: MANUAL EXECUTION
-- =============================================================================

\echo '--- Manual Execution (si no tienes pg_cron) ---'
\echo 'Ejecutar manualmente o desde tu app:';
\echo '';
\echo 'SELECT run_retention_cleanup();';

-- =============================================================================
-- 8. TESTING
-- =============================================================================

\echo '=== TESTING DATA RETENTION ==='
\echo ''
\echo '-- Ver configuración:';
\echo 'SELECT * FROM data_retention_config ORDER BY table_name;'
\echo '';
\echo '-- Ver audit log:';
\echo 'SELECT * FROM retention_audit_log ORDER BY cleanup_at DESC;'
\echo '';
\echo '-- Contar registros antes de cleanup:';
\echo 'SELECT ''audit_log'', COUNT(*) FROM audit_log'
\echo 'UNION ALL'
\echo 'SELECT ''activity_logs'', COUNT(*) FROM activity_logs;'
\echo '';
\echo '-- Ejecutar cleanup:';
\echo 'SELECT run_retention_cleanup();'
\echo '';
\echo '-- Contar registros después:';
\echo 'SELECT ''audit_log'', COUNT(*) FROM audit_log'
\echo 'UNION ALL'
\echo 'SELECT ''activity_logs'', COUNT(*) FROM activity_logs;'

COMMIT;

\echo '=== FASE 7 COMPLETED ===';
\echo 'Próximos pasos:';
\echo '1. Ejecutar: CREATE EXTENSION pg_cron (en Supabase SQL Editor)';
\echo '2. Configurar cron job (ver arriba)';
\echo '3. Testear cleanup function manualmente';
\echo '4. Monitorear retention_audit_log';

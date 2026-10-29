-- =============================================================================
-- FASE 4: STANDARDIZAR TODOS LOS TIMESTAMPS A TIMESTAMPTZ
-- =============================================================================
-- Convertir todas las columnas de 'timestamp' (naive) a 'timestamptz' (con TZ)
-- Esto previene bugs de timezone en producción multi-región
-- =============================================================================

BEGIN;

\echo '=== Detecting timestamp columns that need conversion ==='
\echo 'Type without TZ (NEEDS CONVERSION):'

SELECT t.tablename, a.attname, a.atttypid::regtype
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_attribute a ON a.attrelid = c.oid
WHERE t.schemaname = 'public'
  AND a.atttypid::regtype::text = 'timestamp without time zone'
ORDER BY t.tablename, a.attname;

-- =============================================================================
-- CARBON_METRICS - Convert all timestamp columns
-- =============================================================================
\echo '=== Converting carbon_metrics timestamps ==='

ALTER TABLE carbon_metrics 
ALTER COLUMN timestamp TYPE timestamptz USING timestamp AT TIME ZONE 'UTC';

ALTER TABLE carbon_metrics 
ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_metrics 
ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

-- =============================================================================
-- CARBON_CREDITS - Convert all timestamp columns
-- =============================================================================
\echo '=== Converting carbon_credits timestamps ==='

ALTER TABLE carbon_credits 
ALTER COLUMN issued_at TYPE timestamptz USING issued_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_credits 
ALTER COLUMN expires_at TYPE timestamptz USING expires_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_credits 
ALTER COLUMN used_at TYPE timestamptz USING used_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_credits 
ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_credits 
ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

-- =============================================================================
-- ESG_SCORES - Convert timestamp columns
-- =============================================================================
\echo '=== Converting esg_scores timestamps ==='

ALTER TABLE esg_scores 
ALTER COLUMN calculated_at TYPE timestamptz USING calculated_at AT TIME ZONE 'UTC';

ALTER TABLE esg_scores 
ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE esg_scores 
ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

-- =============================================================================
-- CARBON_AGGREGATED_METRICS - Convert all timestamp columns
-- =============================================================================
\echo '=== Converting carbon_aggregated_metrics timestamps ==='

ALTER TABLE carbon_aggregated_metrics 
ALTER COLUMN period_start TYPE timestamptz USING period_start AT TIME ZONE 'UTC';

ALTER TABLE carbon_aggregated_metrics 
ALTER COLUMN period_end TYPE timestamptz USING period_end AT TIME ZONE 'UTC';

ALTER TABLE carbon_aggregated_metrics 
ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_aggregated_metrics 
ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

-- =============================================================================
-- CARBON_CERTIFICATIONS - Convert all timestamp columns
-- =============================================================================
\echo '=== Converting carbon_certifications timestamps ==='

ALTER TABLE carbon_certifications 
ALTER COLUMN issued_at TYPE timestamptz USING issued_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_certifications 
ALTER COLUMN valid_from TYPE timestamptz USING valid_from AT TIME ZONE 'UTC';

ALTER TABLE carbon_certifications 
ALTER COLUMN valid_until TYPE timestamptz USING valid_until AT TIME ZONE 'UTC';

ALTER TABLE carbon_certifications 
ALTER COLUMN revoked_at TYPE timestamptz USING revoked_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_certifications 
ALTER COLUMN verified_at TYPE timestamptz USING verified_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_certifications 
ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_certifications 
ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

-- =============================================================================
-- CARBON_CREDIT_TRANSACTIONS - Convert timestamp columns
-- =============================================================================
\echo '=== Converting carbon_credit_transactions timestamps ==='

ALTER TABLE carbon_credit_transactions 
ALTER COLUMN initiated_at TYPE timestamptz USING initiated_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_credit_transactions 
ALTER COLUMN completed_at TYPE timestamptz USING completed_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_credit_transactions 
ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_credit_transactions 
ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

-- =============================================================================
-- ML_MODEL_HISTORY - Convert timestamp columns
-- =============================================================================
\echo '=== Converting ml_model_history timestamps ==='

ALTER TABLE ml_model_history 
ALTER COLUMN trained_at TYPE timestamptz USING trained_at AT TIME ZONE 'UTC';

ALTER TABLE ml_model_history 
ALTER COLUMN deployed_at TYPE timestamptz USING deployed_at AT TIME ZONE 'UTC';

-- =============================================================================
-- DPA_PROVIDERS - Convert timestamp columns
-- =============================================================================
\echo '=== Converting dpa_providers timestamps ==='

ALTER TABLE dpa_providers 
ALTER COLUMN dpa_signed_at TYPE timestamptz USING dpa_signed_at AT TIME ZONE 'UTC';

ALTER TABLE dpa_providers 
ALTER COLUMN dpa_expires_at TYPE timestamptz USING dpa_expires_at AT TIME ZONE 'UTC';

ALTER TABLE dpa_providers 
ALTER COLUMN last_reviewed_at TYPE timestamptz USING last_reviewed_at AT TIME ZONE 'UTC';

ALTER TABLE dpa_providers 
ALTER COLUMN next_review_date TYPE timestamptz USING next_review_date AT TIME ZONE 'UTC';

ALTER TABLE dpa_providers 
ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

ALTER TABLE dpa_providers 
ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

-- =============================================================================
-- MALWARE_SCAN_LOGS - Convert timestamp columns
-- =============================================================================
\echo '=== Converting malware_scan_logs timestamps ==='

ALTER TABLE malware_scan_logs 
ALTER COLUMN uploaded_at TYPE timestamptz USING uploaded_at AT TIME ZONE 'UTC';

ALTER TABLE malware_scan_logs 
ALTER COLUMN reviewed_at TYPE timestamptz USING reviewed_at AT TIME ZONE 'UTC';

ALTER TABLE malware_scan_logs 
ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

-- =============================================================================
-- DB_REPLICATION_STATUS - Convert timestamp columns
-- =============================================================================
\echo '=== Converting db_replication_status timestamps ==='

ALTER TABLE db_replication_status 
ALTER COLUMN last_check TYPE timestamptz USING last_check AT TIME ZONE 'UTC';

-- =============================================================================
-- VERIFICATION
-- =============================================================================

\echo '=== Verification: Checking for remaining TZ-naive timestamps ==='

SELECT t.tablename, a.attname, a.atttypid::regtype
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_attribute a ON a.attrelid = c.oid
WHERE t.schemaname = 'public'
  AND a.atttypid::regtype::text = 'timestamp without time zone'
ORDER BY t.tablename, a.attname;

\echo 'If no rows above: ✓ All timestamps are now TZ-aware!';

COMMIT;

\echo '=== FASE 4 COMPLETED ===';

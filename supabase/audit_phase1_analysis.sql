-- =============================================================================
-- FASE 1: ANÁLISIS Y DOCUMENTACIÓN DEL SCHEMA
-- Audit completo: redundancias, FKs faltantes, índices críticos
-- =============================================================================

-- ============================================================================
-- 1. DETECTAR TABLAS REDUNDANTES / DUPLICADAS
-- ============================================================================
\echo '=== TABLA 1.1: Tablas potencialmente redundantes ==='

WITH table_info AS (
  SELECT 
    t.tablename,
    COUNT(*) as column_count,
    STRING_AGG(a.attname, ', ' ORDER BY a.attnum) as columns
  FROM pg_tables t
  JOIN pg_class c ON c.relname = t.tablename
  JOIN pg_attribute a ON a.attrelid = c.oid
  WHERE t.schemaname = 'public'
  GROUP BY t.tablename
)
SELECT 
  tablename,
  column_count,
  CASE 
    WHEN tablename LIKE '%backup%' THEN '⚠️ BACKUP/ARCHIVE'
    WHEN tablename LIKE '%old%' THEN '⚠️ OLD/LEGACY'
    WHEN tablename LIKE '%temp%' THEN '⚠️ TEMP'
    ELSE '✓ Active'
  END as status
FROM table_info
WHERE tablename IN ('users', 'users_backup', 'profiles')
ORDER BY tablename;

-- ============================================================================
-- 2. FOREIGN KEYS FALTANTES - Detectar referencias sin constraints
-- ============================================================================
\echo '=== TABLA 2.1: Columnas que parecen FKs pero no tienen constraints ==='

WITH suspicious_fks AS (
  SELECT 
    t.tablename,
    a.attname,
    CASE 
      WHEN a.attname LIKE '%_id' THEN 'Likely FK (ends with _id)'
      WHEN a.attname LIKE 'id' THEN 'Primary Key'
      ELSE 'Unknown'
    END as pattern,
    a.atttypid::regtype as data_type
  FROM pg_tables t
  JOIN pg_class c ON c.relname = t.tablename
  JOIN pg_attribute a ON a.attrelid = c.oid
  WHERE t.schemaname = 'public'
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND (a.attname LIKE '%_id' OR (a.attname = 'id' AND t.tablename IN ('users', 'users_backup', 'profiles')))
)
SELECT 
  suspicious_fks.*,
  COUNT(constraint_column_usage.table_name) as fk_constraints
FROM suspicious_fks
LEFT JOIN information_schema.constraint_column_usage 
  ON suspicious_fks.tablename = constraint_column_usage.table_name
  AND suspicious_fks.attname = constraint_column_usage.column_name
GROUP BY suspicious_fks.tablename, suspicious_fks.attname, suspicious_fks.pattern, suspicious_fks.data_type
HAVING COUNT(constraint_column_usage.table_name) = 0
ORDER BY suspicious_fks.tablename, suspicious_fks.attname
LIMIT 50;

-- ============================================================================
-- 3. ÍNDICES FALTANTES EN COLUMNAS FRECUENTES
-- ============================================================================
\echo '=== TABLA 3.1: Columnas usuario/org/device sin índices (críticas) ==='

WITH all_columns AS (
  SELECT 
    t.tablename,
    a.attname,
    a.atttypid::regtype as data_type
  FROM pg_tables t
  JOIN pg_class c ON c.relname = t.tablename
  JOIN pg_attribute a ON a.attrelid = c.oid
  WHERE t.schemaname = 'public'
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND a.attname IN ('user_id', 'device_id', 'organization_id', 'owner_id', 'org_id', 'parent_id')
),
indexed_columns AS (
  SELECT 
    t.tablename,
    a.attname
  FROM pg_tables t
  JOIN pg_class c ON c.relname = t.tablename
  JOIN pg_index i ON i.indrelid = c.oid
  JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ANY(i.indkey)
  WHERE t.schemaname = 'public'
)
SELECT 
  ac.tablename,
  ac.attname,
  ac.data_type,
  CASE WHEN ic.attname IS NOT NULL THEN '✓ Indexed' ELSE '❌ NO INDEX' END as status
FROM all_columns ac
LEFT JOIN indexed_columns ic ON ac.tablename = ic.tablename AND ac.attname = ic.attname
ORDER BY status DESC, ac.tablename, ac.attname;

-- ============================================================================
-- 4. TIMESTAMP INCONSISTENCIES
-- ============================================================================
\echo '=== TABLA 4.1: Inconsistencias en tipos timestamp ==='

SELECT 
  t.tablename,
  a.attname,
  a.atttypid::regtype as data_type,
  CASE 
    WHEN a.atttypid::regtype::text = 'timestamp with time zone' THEN '✓ TZ-Aware (GOOD)'
    WHEN a.atttypid::regtype::text = 'timestamp without time zone' THEN '⚠️ TZ-Naive (FIX)'
    ELSE '?' 
  END as status
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_attribute a ON a.attrelid = c.oid
WHERE t.schemaname = 'public'
  AND a.attnum > 0
  AND NOT a.attisdropped
  AND a.atttypid::regtype::text LIKE 'timestamp%'
ORDER BY status, t.tablename, a.attname;

-- ============================================================================
-- 5. RLS POLICY AUDIT - Detectar policies con app.user_id
-- ============================================================================
\echo '=== TABLA 5.1: RLS Policies usando app.user_id (RIESGO) ==='

SELECT 
  schemaname,
  tablename,
  policyname,
  qual as using_clause,
  with_check as with_check_clause,
  CASE 
    WHEN qual LIKE '%app.user_id%' OR with_check LIKE '%app.user_id%' 
      THEN '⚠️ RISKY: app.user_id'
    ELSE '✓ Safe'
  END as security_status
FROM pg_policies
WHERE schemaname = 'public'
  AND (qual LIKE '%app.user_id%' OR with_check LIKE '%app.user_id%')
ORDER BY tablename, policyname;

-- ============================================================================
-- 6. SENSITIVE DATA IN JSONB - Identificar columnas JSONB potencialmente sensibles
-- ============================================================================
\echo '=== TABLA 6.1: Columnas JSONB que podrían contener datos sensibles ==='

SELECT 
  t.tablename,
  a.attname,
  a.atttypid::regtype as data_type,
  CASE 
    WHEN a.attname LIKE '%metadata%' OR a.attname LIKE '%config%' OR a.attname LIKE '%data%' 
      THEN '⚠️ Potentially Sensitive'
    ELSE '?'
  END as risk_level
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_attribute a ON a.attrelid = c.oid
WHERE t.schemaname = 'public'
  AND a.attnum > 0
  AND NOT a.attisdropped
  AND a.atttypid::regtype::text = 'jsonb'
ORDER BY t.tablename, a.attname;

-- ============================================================================
-- 7. DATA RETENTION POLICIES - Tablas que necesitan limpieza automática
-- ============================================================================
\echo '=== TABLA 7.1: Tablas candidatas para data retention policies ==='

SELECT 
  t.tablename,
  CASE 
    WHEN t.tablename IN ('audit_log', 'activity_logs', 'analytics_reports', 
                        'experiment_events', 'engagement_logs', 'retention_campaign_events',
                        'verification_codes', 'malware_scan_logs') THEN '✓ Cleanup Needed'
    ELSE '?'
  END as retention_status,
  CASE 
    WHEN t.tablename = 'audit_log' THEN '7 years (compliance)'
    WHEN t.tablename = 'activity_logs' THEN '90 days (per schema)'
    WHEN t.tablename LIKE '%logs%' THEN '~90 days (estimated)'
    ELSE 'NOT DEFINED'
  END as suggested_retention
FROM pg_tables t
WHERE t.schemaname = 'public'
  AND (t.tablename LIKE '%log%' OR t.tablename LIKE '%event%' OR t.tablename LIKE '%_history')
ORDER BY t.tablename;

-- ============================================================================
-- 8. TABLE SIZE & ROW COUNT - Identificar tablas grandes para optimizar
-- ============================================================================
\echo '=== TABLA 8.1: Tamaño de tablas (útil para migración de users_backup) ==='

SELECT 
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as total_size,
  pg_size_pretty(pg_relation_size(schemaname||'.'||tablename)) as table_size,
  (SELECT count(*) FROM information_schema.tables 
   WHERE table_schema = schemaname AND table_name = tablename) as exists
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('users', 'users_backup', 'profiles', 'devices', 'organizations')
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- ============================================================================
-- RESUMEN FINAL
-- ============================================================================
\echo '=== RESUMEN EJECUTIVO ==='
\echo 'Próximas acciones recomendadas:'
\echo '1. Revisar Tabla 2.1: Foreign Keys faltantes'
\echo '2. Revisar Tabla 3.1: Crear índices críticos'
\echo '3. Revisar Tabla 4.1: Convertir timestamps a timestamptz'
\echo '4. Revisar Tabla 5.1: Auditar RLS con app.user_id'
\echo '5. Revisar Tabla 7.1: Configurar data retention'

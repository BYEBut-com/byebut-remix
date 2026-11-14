-- =============================================================================
-- MIGRACIÓN: Eliminar índices duplicados en audit_log
-- Fecha: 2026-08-19
-- Motivo: Database Linter detectó índices idénticos que consumen espacio innecesario
-- =============================================================================

-- =============================================================================
-- 1. Eliminar índices duplicados en audit_log
-- =============================================================================

-- Eliminar idx_audit_log_timestamp (duplicado de idx_audit_log_event_timestamp_desc)
DROP INDEX IF EXISTS idx_audit_log_timestamp;

-- Eliminar idx_audit_log_user (duplicado de idx_audit_log_user_id)  
DROP INDEX IF EXISTS idx_audit_log_user;

-- =============================================================================
-- 2. Verificación
-- =============================================================================

DO $$
BEGIN
  RAISE NOTICE 'Índices duplicados eliminados exitosamente';
  RAISE NOTICE 'Eliminados: idx_audit_log_timestamp, idx_audit_log_user';
  RAISE NOTICE 'Conservados: idx_audit_log_event_timestamp_desc, idx_audit_log_user_id';
END $$;

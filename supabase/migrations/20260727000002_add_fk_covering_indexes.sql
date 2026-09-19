-- ============================================================================
-- MIGRACIÓN: Índices de cobertura para claves foráneas
-- Fecha: 2026-07-27
-- Propósito:
--   Agregar índices de cobertura para claves foráneas que no los tienen
--   Esto mejora el rendimiento de JOINs y consultas relacionadas
-- ============================================================================

-- ============================================================================
-- Índice para audit_log.device_id (FK)
-- ============================================================================
-- Este índice mejora las consultas que filtran por device_id en audit_log
CREATE INDEX IF NOT EXISTS idx_audit_log_device_id 
ON public.audit_log(device_id);

-- ============================================================================
-- Índice para curfew_configs.device_id (FK)
-- ============================================================================
-- Este índice mejora las consultas que filtran por device_id en curfew_configs
-- CREATE INDEX IF NOT EXISTS idx_curfew_configs_device_id 
-- ON public.curfew_configs(device_id);

-- ============================================================================
-- Verificación
-- ============================================================================
DO $$
BEGIN
    RAISE NOTICE 'Migración completada: Índices de cobertura para FKs agregados';
END $$;

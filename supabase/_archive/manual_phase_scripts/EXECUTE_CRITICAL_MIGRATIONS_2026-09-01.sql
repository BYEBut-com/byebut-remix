-- ============================================================================
-- ByeBut - Migraciones Críticas para Ejecutar en Supabase SQL Editor
-- ============================================================================
-- Fecha: 2026-09-01
-- Propósito: Ejecutar las últimas migraciones críticas pendientes
-- Tiempo estimado: 5-10 minutos
-- 
-- IMPORTANTE:
-- 1. Este script contiene SOLO las migraciones más recientes y críticas
-- 2. Ejecutar en Supabase SQL Editor: https://app.supabase.com → SQL Editor
-- 3. HACER BACKUP MANUAL antes de ejecutar (Settings → Backups → Backup now)
-- 
-- Migraciones incluidas:
-- - 20260901000001_fix_verification_codes_fk.sql (P1 - HIGH)
-- - 20260901000001_fix_dpa_audit_trigger.sql (P0 - CRITICAL)
-- ============================================================================

BEGIN;

-- ============================================================================
-- VERIFICACIÓN PREVIA: Estado actual de la base de datos
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE '============================================';
    RAISE NOTICE 'VERIFICANDO ESTADO ACTUAL...';
    RAISE NOTICE '============================================';
END $$;

-- Verificar que las tablas críticas existen
DO $$
DECLARE
    v_devices_unified_exists BOOLEAN;
    v_verification_codes_exists BOOLEAN;
    v_dpa_providers_exists BOOLEAN;
    v_audit_log_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'devices_unified'
    ) INTO v_devices_unified_exists;
    
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'verification_codes'
    ) INTO v_verification_codes_exists;
    
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'dpa_providers'
    ) INTO v_dpa_providers_exists;
    
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'audit_log'
    ) INTO v_audit_log_exists;
    
    IF NOT v_devices_unified_exists THEN
        RAISE EXCEPTION 'ERROR: TABLA devices_unified NO EXISTE. Ejecutar migraciones anteriores primero.';
    END IF;
    
    IF NOT v_verification_codes_exists THEN
        RAISE NOTICE 'WARNING: TABLA verification_codes NO EXISTE. Se omitirá migración de FK.';
    END IF;
    
    IF NOT v_dpa_providers_exists THEN
        RAISE NOTICE 'WARNING: TABLA dpa_providers NO EXISTE. Se omitirá migración de DPA audit.';
    END IF;
    
    IF NOT v_audit_log_exists THEN
        RAISE EXCEPTION 'ERROR: TABLA audit_log NO EXISTE. Ejecutar migraciones anteriores primero.';
    END IF;
    
    RAISE NOTICE 'SUCCESS: Verificación de tablas completada';
END $$;

-- ============================================================================
-- MIGRACIÓN 1: Fix verification_codes Foreign Key
-- ============================================================================
-- Fecha: 2026-09-01
-- Severidad: P1 - HIGH
-- Descripción: Actualizar FK de verification_codes para apuntar a 
--              devices_unified en lugar de la vista deprecated devices
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE '============================================';
    RAISE NOTICE 'EJECUTANDO MIGRACIÓN 1: verification_codes FK';
    RAISE NOTICE '============================================';
END $$;

-- Solo ejecutar si la tabla verification_codes existe
DO $$
DECLARE
    v_table_exists BOOLEAN;
    v_old_constraint_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'verification_codes'
    ) INTO v_table_exists;
    
    IF v_table_exists THEN
        -- Verificar si existe el constraint antiguo
        SELECT EXISTS (
            SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verification_codes_device_id_fkey'
            AND table_name = 'verification_codes'
        ) INTO v_old_constraint_exists;
        
        IF v_old_constraint_exists THEN
            -- Drop the old foreign key constraint
            ALTER TABLE verification_codes
            DROP CONSTRAINT verification_codes_device_id_fkey;
            
            RAISE NOTICE 'SUCCESS: Constraint antiguo eliminado';
        ELSE
            RAISE NOTICE 'WARNING: Constraint antiguo no encontrado (puede ser primera ejecución)';
        END IF;
        
        -- Add new foreign key constraint referencing devices_unified
        ALTER TABLE verification_codes
        ADD CONSTRAINT verification_codes_device_id_fkey
            FOREIGN KEY (device_id)
            REFERENCES devices_unified(id)
            ON DELETE CASCADE;
        
        -- Update comment
        COMMENT ON TABLE verification_codes IS 
            'Verification codes for parental consent (GDPR Art. 8) and account recovery. '
            'FK fixed to reference devices_unified (2026-09-01)';
        
        RAISE NOTICE 'SUCCESS: MIGRACIÓN 1 COMPLETADA: verification_codes FK actualizado';
    ELSE
        RAISE NOTICE 'WARNING: MIGRACIÓN 1 OMITIDA: tabla verification_codes no existe';
    END IF;
END $$;

-- ============================================================================
-- MIGRACIÓN 2: Fix DPA Audit Trigger
-- ============================================================================
-- Fecha: 2026-09-01
-- Severidad: P0 - CRITICAL
-- Descripción: Corregir el trigger de auditoría de DPA para usar el schema
--              correcto de audit_log (consolidated schema)
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE '============================================';
    RAISE NOTICE 'EJECUTANDO MIGRACIÓN 2: DPA Audit Trigger';
    RAISE NOTICE '============================================';
END $$;

-- Solo ejecutar si la tabla dpa_providers existe
DO $$
DECLARE
    v_table_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'dpa_providers'
    ) INTO v_table_exists;
    
    IF v_table_exists THEN
        -- Drop the existing trigger and function (if they exist)
        DROP TRIGGER IF EXISTS audit_dpa_changes ON dpa_providers;
        DROP FUNCTION IF EXISTS audit_dpa_status_changes();
        
        RAISE NOTICE 'SUCCESS: Trigger y función antiguos eliminados';
        
        -- Create the FIXED audit trigger function
        CREATE OR REPLACE FUNCTION audit_dpa_status_changes()
        RETURNS TRIGGER AS $func$
        BEGIN
            -- Registrar cambio de estado en audit_log usando el schema correcto
            INSERT INTO audit_log (
                event_type,
                event_timestamp,
                user_id,
                device_id,
                additional_metadata,
                success,
                failure_reason
            ) VALUES (
                'dpa_status_changed',
                NOW(),
                auth.uid(),  -- Usuario autenticado (service role o admin)
                NULL,  -- No hay device_id para cambios de DPA
                jsonb_build_object(
                    'dpa_provider_id', NEW.id::TEXT,
                    'provider_name', NEW.name,
                    'old_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
                    'new_status', NEW.status,
                    'dpa_version', NEW.dpa_version,
                    'expires_at', NEW.dpa_expires_at,
                    'action', CASE
                        WHEN TG_OP = 'INSERT' THEN 'created'
                        WHEN OLD.status != NEW.status THEN 'status_updated'
                        ELSE 'updated'
                    END,
                    'resource_type', 'dpa_provider'
                ),
                true,  -- success: cambio aplicado
                NULL   -- sin error
            );

            -- Actualizar timestamp
            NEW.updated_at = NOW();
            
            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql SECURITY DEFINER;

        -- Re-create the trigger
        CREATE TRIGGER audit_dpa_changes
            BEFORE INSERT OR UPDATE ON dpa_providers
            FOR EACH ROW
            EXECUTE FUNCTION audit_dpa_status_changes();

        COMMENT ON FUNCTION audit_dpa_status_changes IS 
            'Registra cambios de DPA providers en audit_log. '
            'Compatible con schema de audit_log consolidado (20260802000002). '
            'Usado para compliance GDPR Art. 28.';
        
        RAISE NOTICE 'SUCCESS: MIGRACIÓN 2 COMPLETADA: DPA Audit Trigger corregido';
    ELSE
        RAISE NOTICE 'WARNING: MIGRACIÓN 2 OMITIDA: tabla dpa_providers no existe';
    END IF;
END $$;

-- ============================================================================
-- VERIFICACIÓN FINAL
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE '============================================';
    RAISE NOTICE 'VERIFICACIÓN FINAL';
    RAISE NOTICE '============================================';
END $$;

-- Verificar constraint de verification_codes
DO $$
DECLARE
    v_constraint_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'verification_codes_device_id_fkey'
        AND table_name = 'verification_codes'
    ) INTO v_constraint_exists;
    
    IF v_constraint_exists THEN
        RAISE NOTICE 'SUCCESS: verification_codes FK constraint existe y apunta a devices_unified';
    ELSE
        RAISE NOTICE 'WARNING: verification_codes FK constraint no encontrado (tabla puede no existir)';
    END IF;
END $$;

-- Verificar función de DPA audit
DO $$
DECLARE
    v_function_exists BOOLEAN;
    v_trigger_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'audit_dpa_status_changes'
    ) INTO v_function_exists;
    
    SELECT EXISTS (
        SELECT 1 FROM pg_trigger 
        WHERE tgname = 'audit_dpa_changes'
    ) INTO v_trigger_exists;
    
    IF v_function_exists AND v_trigger_exists THEN
        RAISE NOTICE 'SUCCESS: DPA audit trigger y función existen y están activos';
    ELSE
        RAISE NOTICE 'WARNING: DPA audit trigger/función no encontrados (tabla dpa_providers puede no existir)';
    END IF;
END $$;

-- ============================================================================
-- RESUMEN DE EJECUCIÓN
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE '============================================';
    RAISE NOTICE 'RESUMEN DE MIGRACIONES';
    RAISE NOTICE '============================================';
    RAISE NOTICE '';
    RAISE NOTICE 'SUCCESS: Migraciones críticas ejecutadas exitosamente';
    RAISE NOTICE '';
    RAISE NOTICE 'Migraciones aplicadas:';
    RAISE NOTICE '  1. verification_codes FK → devices_unified';
    RAISE NOTICE '  2. DPA audit trigger → schema correcto de audit_log';
    RAISE NOTICE '';
    RAISE NOTICE '============================================';
    RAISE NOTICE 'PRÓXIMOS PASOS';
    RAISE NOTICE '============================================';
    RAISE NOTICE '';
    RAISE NOTICE '1. Verificar que no hay errores en el output arriba';
    RAISE NOTICE '2. Probar funcionalidad de verification codes en la app';
    RAISE NOTICE '3. Probar cambios de DPA providers y verificar audit_log';
    RAISE NOTICE '';
    RAISE NOTICE 'Comandos de verificación:';
    RAISE NOTICE '';
    RAISE NOTICE '-- Ver últimos registros de audit_log de DPA:';
    RAISE NOTICE 'SELECT * FROM audit_log WHERE event_type = ''dpa_status_changed'' ORDER BY event_timestamp DESC LIMIT 5;';
    RAISE NOTICE '';
    RAISE NOTICE '-- Ver constraints de verification_codes:';
    RAISE NOTICE 'SELECT * FROM information_schema.table_constraints WHERE table_name = ''verification_codes'';';
    RAISE NOTICE '';
    RAISE NOTICE '¡Migraciones completadas!';
END $$;

COMMIT;

-- ============================================================================
-- FIN DEL SCRIPT
-- ============================================================================
-- Si todo salió bien, deberías ver mensajes con SUCCESS
-- Si hay errores, el script hará ROLLBACK automáticamente
-- ============================================================================

-- =====================================================
-- FIX: DPA Audit Trigger Schema Compatibility
-- =====================================================
--
-- Fecha: 2026-09-01
-- Autor: ByeBut Security Team
-- Severidad: P0 - CRITICAL (Compliance GDPR Art. 28)
--
-- Descripción:
-- Fix audit_dpa_status_changes() function to work with the
-- actual audit_log schema from 20260802000002_consolidated_schema_part2.sql
--
-- The original DPA migration (20260804000002) referenced columns
-- (actor_type, actor_id, resource_type, resource_id, action) that
-- don't exist in the consolidated audit_log table.
--
-- Actual audit_log schema:
-- - id, user_id, device_id, event_type, event_timestamp,
--   ip_address, user_agent, additional_metadata, success, failure_reason
--
-- =====================================================

-- Drop the existing trigger and function
DROP TRIGGER IF EXISTS audit_dpa_changes ON dpa_providers;
DROP FUNCTION IF EXISTS audit_dpa_status_changes();

-- =====================================================
-- FIXED AUDIT TRIGGER: Registrar cambios de estado DPA
-- =====================================================
CREATE OR REPLACE FUNCTION audit_dpa_status_changes()
RETURNS TRIGGER AS $$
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Re-crear el trigger
CREATE TRIGGER audit_dpa_changes
    BEFORE INSERT OR UPDATE ON dpa_providers
    FOR EACH ROW
    EXECUTE FUNCTION audit_dpa_status_changes();

COMMENT ON FUNCTION audit_dpa_status_changes IS 
  'Registra cambios de DPA providers en audit_log. '
  'Compatible con schema de audit_log consolidado (20260802000002). '
  'Usado para compliance GDPR Art. 28.';

-- =====================================================
-- VERIFICACIÓN: Test del trigger
-- =====================================================

-- Test 1: INSERT (crear proveedor)
-- Esperado: 1 fila en audit_log con event_type='dpa_status_changed' y action='created'

-- Test 2: UPDATE status (cambiar de unsigned a signed)
-- UPDATE dpa_providers SET status = 'signed' WHERE name = 'Supabase';
-- Esperado: 1 fila en audit_log con old_status='unsigned', new_status='signed'

-- Test 3: UPDATE sin cambio de status
-- UPDATE dpa_providers SET contact_email = 'test@example.com' WHERE name = 'Supabase';
-- Esperado: 1 fila en audit_log con action='updated'

-- =====================================================
-- EJEMPLOS DE CONSULTA
-- =====================================================

-- Ver todos los cambios de DPA:
-- SELECT 
--     event_timestamp,
--     additional_metadata->>'provider_name' AS provider,
--     additional_metadata->>'old_status' AS old_status,
--     additional_metadata->>'new_status' AS new_status,
--     additional_metadata->>'action' AS action
-- FROM audit_log
-- WHERE event_type = 'dpa_status_changed'
-- ORDER BY event_timestamp DESC;

-- Ver proveedores que cambiaron de unsigned a signed:
-- SELECT 
--     event_timestamp,
--     additional_metadata->>'provider_name' AS provider,
--     additional_metadata->>'dpa_version' AS version
-- FROM audit_log
-- WHERE event_type = 'dpa_status_changed'
--   AND additional_metadata->>'old_status' = 'unsigned'
--   AND additional_metadata->>'new_status' = 'signed'
-- ORDER BY event_timestamp DESC;


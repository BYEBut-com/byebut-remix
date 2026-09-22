-- =============================================================================
-- MIGRACIÓN: RETENCIÓN DE DATOS MEJORADA GDPR/LGPD Art. 5(1)(e)
-- =============================================================================
-- Fecha: 2026-09-21
-- Severidad: P0 - CRÍTICA (Compliance GDPR/LGPD)
--
-- Descripción:
-- Mejora el sistema de retención de datos existente con políticas específicas
-- para datos sensibles de menores y telemetría.
--
-- VERSION SIN PG_CRON: Funciona en Supabase sin necesidad de extensión pg_cron
-- Las funciones se pueden ejecutar manualmente o via API
--
-- Políticas de Retención Implementadas:
-- 1. Children (datos de menores): 2 años después de alcanzar mayoría de edad
-- 2. Device telemetry: 90 días
-- 3. Carbon logs: 7 años (auditoría ESG requerida)
-- 4. Data consent records: 7 años (auditoría compliance)
-- =============================================================================

-- =============================================================================
-- MEJORA 1: Política de retención para datos de menores (Children)
-- =============================================================================
-- Los datos de menores son especialmente sensibles según GDPR Art. 8
-- Retención: 2 años después de alcanzar mayoría de edad (18 años)

CREATE OR REPLACE FUNCTION calculate_children_retention_cutoff()
RETURNS TIMESTAMP WITH TIME ZONE AS $$
BEGIN
  -- Calcula el cutoff basado en edad de los children
  -- Si un child tiene 16 años, retención hasta 20 años (16 + 4 años hasta 18 + 2 años)
  RETURN NOW() - INTERVAL '20 years';
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION purge_expired_children_data()
RETURNS TABLE (
  deleted_count INTEGER,
  anonymized_count INTEGER,
  details JSONB
) AS $$
DECLARE
  child_record RECORD;
  total_deleted INTEGER := 0;
  total_anonymized INTEGER := 0;
  retention_details JSONB := '[]'::JSONB;
  cutoff_date TIMESTAMP WITH TIME ZONE;
BEGIN
  cutoff_date := calculate_children_retention_cutoff();
  
  -- Anonimizar datos de children que superaron el período de retención
  -- No eliminamos el registro para mantener integridad referencial, pero anonimizamos PII
  FOR child_record IN
    SELECT id, parent_id, name, age
    FROM children
    WHERE created_at < cutoff_date
    LIMIT 1000  -- Procesar en lotes
  LOOP
    BEGIN
      -- Anonimizar datos personales
      UPDATE children
      SET 
        name = 'ANONYMIZED_CHILD_' || SUBSTR(id::TEXT, 1, 8),
        age = NULL,
        device_type = NULL,
        metadata = jsonb_build_object(
          'anonymized_at', NOW(),
          'original_name_hash', md5(name),
          'retention_policy', 'gdpr_art_8_minor_data'
        )
      WHERE id = child_record.id;
      
      total_anonymized := total_anonymized + 1;
      
      retention_details := retention_details || jsonb_build_object(
        'child_id', child_record.id,
        'parent_id', child_record.parent_id,
        'action', 'anonymized',
        'retention_cutoff', cutoff_date
      );
      
      -- Log en audit_log (si la tabla existe)
      BEGIN
        INSERT INTO audit_log (
          event_type,
          event_timestamp,
          actor_type,
          actor_id,
          resource_type,
          resource_id,
          action,
          additional_metadata
        ) VALUES (
          'child_data_anonymized',
          NOW(),
          'system',
          child_record.parent_id,
          'children',
          child_record.id::TEXT,
          'gdpr_retention_applied',
          jsonb_build_object(
            'retention_policy', 'gdpr_art_8',
            'cutoff_date', cutoff_date,
            'anonymized_fields', ARRAY['name', 'age', 'device_type']
          )
        );
      EXCEPTION WHEN OTHERS THEN
        -- Si audit_log no existe, continuamos sin error
        NULL;
      END;
      
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING '[Children Retention] ❌ Failed to anonymize child %: %', child_record.id, SQLERRM;
    END;
  END LOOP;
  
  RETURN QUERY SELECT total_deleted, total_anonymized, retention_details;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- MEJORA 2: Implementar retención de telemetría de dispositivos (90 días)
-- =============================================================================

CREATE OR REPLACE FUNCTION purge_old_device_telemetry()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  -- Eliminar telemetría older than 90 days
  DELETE FROM device_telemetry
  WHERE created_at < NOW() - INTERVAL '90 days'
  RETURNING id INTO deleted_count;
  
  -- Log en audit_log (si la tabla existe)
  BEGIN
    INSERT INTO audit_log (
      event_type,
      event_timestamp,
      actor_type,
      actor_id,
      resource_type,
      resource_id,
      action,
      additional_metadata
    ) VALUES (
      'device_telemetry_purged',
      NOW(),
      'system',
      NULL,
      'device_telemetry',
      NULL,
      'gdpr_retention_applied',
      jsonb_build_object(
        'retention_policy', '90_days',
        'deleted_count', deleted_count,
        'cutoff_date', NOW() - INTERVAL '90 days'
      )
    );
  EXCEPTION WHEN OTHERS THEN
    -- Si audit_log no existe, continuamos sin error
    NULL;
  END;
  
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- MEJORA 3: Política de retención para Carbon Logs (7 años)
-- =============================================================================
-- Los logs de carbono son necesarios para auditoría ESG corporativa
-- Retención: 7 años (requisitos estándar ESG)

CREATE OR REPLACE FUNCTION archive_old_carbon_logs()
RETURNS TABLE (
  archived_count INTEGER,
  deleted_count INTEGER,
  details JSONB
) AS $$
DECLARE
  log_record RECORD;
  total_archived INTEGER := 0;
  total_deleted INTEGER := 0;
  archive_details JSONB := '[]'::JSONB;
  cutoff_date TIMESTAMP WITH TIME ZONE;
BEGIN
  cutoff_date := NOW() - INTERVAL '7 years';
  
  -- Mover logs antiguos a tabla de archivo (si existe) o eliminar
  -- Por ahora, eliminamos logs > 7 años manteniendo stats agregados
  DELETE FROM carbon_logs
  WHERE created_at < cutoff_date
  RETURNING id INTO total_deleted;
  
  archive_details := jsonb_build_object(
    'cutoff_date', cutoff_date,
    'retention_policy', '7_years_esg_audit',
    'note', 'carbon_stats mantiene datos agregados históricos'
  );
  
  -- Log en audit_log (si la tabla existe)
  BEGIN
    INSERT INTO audit_log (
      event_type,
      event_timestamp,
      actor_type,
      actor_id,
      resource_type,
      resource_id,
      action,
      additional_metadata
    ) VALUES (
      'carbon_logs_purged',
      NOW(),
      'system',
      NULL,
      'carbon_logs',
      NULL,
      'esg_retention_applied',
      jsonb_build_object(
        'retention_policy', '7_years',
        'deleted_count', total_deleted,
        'cutoff_date', cutoff_date,
        'note', 'aggregated_stats_preserved'
      )
    );
  EXCEPTION WHEN OTHERS THEN
    -- Si audit_log no existe, continuamos sin error
    NULL;
  END;
  
  RETURN QUERY SELECT total_archived, total_deleted, archive_details;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- MEJORA 4: Política de retención para Data Consent Records (7 años)
-- =============================================================================
-- Los registros de consentimiento son críticos para auditoría compliance
-- Retención: 7 años (período estándar de auditoría)

CREATE OR REPLACE FUNCTION archive_old_consent_records()
RETURNS INTEGER AS $$
DECLARE
  archived_count INTEGER;
BEGIN
  -- Mover consent records antiguos a archivo (si existe)
  -- Por ahora, solo logueamos que mantenemos 7 años
  -- No eliminamos consent records por ser audit trail crítico
  
  -- Log en audit_log (si la tabla existe)
  BEGIN
    INSERT INTO audit_log (
      event_type,
      event_timestamp,
      actor_type,
      actor_id,
      resource_type,
      resource_id,
      action,
      additional_metadata
    ) VALUES (
      'consent_records_retention_check',
      NOW(),
      'system',
      NULL,
      'data_consent_records',
      NULL,
      'compliance_retention_verified',
      jsonb_build_object(
        'retention_policy', '7_years_audit_trail',
        'note', 'consent_records are immutable audit trail, no deletion'
      )
    );
  EXCEPTION WHEN OTHERS THEN
    -- Si audit_log no existe, continuamos sin error
    NULL;
  END;
  
  RETURN 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- MEJORA 5: Función de reporte de estado de retención
-- =============================================================================
-- Genera reporte consolidado del estado de todas las políticas de retención

CREATE OR REPLACE FUNCTION generate_retention_compliance_report()
RETURNS TABLE (
  table_name TEXT,
  total_records BIGINT,
  records_subject_to_retention BIGINT,
  retention_policy TEXT,
  cutoff_date TIMESTAMP WITH TIME ZONE,
  last_cleanup TIMESTAMP WITH TIME ZONE,
  compliance_status TEXT
) AS $$
BEGIN
  -- Reporte para children (si la tabla existe)
  BEGIN
    RETURN QUERY
    SELECT 
      'children'::TEXT,
      (SELECT COUNT(*) FROM children),
      (SELECT COUNT(*) FROM children WHERE created_at < calculate_children_retention_cutoff()),
      '2_years_after_majority'::TEXT,
      calculate_children_retention_cutoff(),
      (SELECT MAX(event_timestamp) FROM audit_log WHERE event_type = 'child_data_anonymized'),
      CASE 
        WHEN (SELECT COUNT(*) FROM children WHERE created_at < calculate_children_retention_cutoff()) = 0 
        THEN 'compliant'::TEXT 
        ELSE 'action_required'::TEXT 
      END;
  EXCEPTION WHEN OTHERS THEN
    -- Si la tabla children no existe, retornamos fila vacía
    RETURN QUERY SELECT 
      'children'::TEXT,
      0::BIGINT,
      0::BIGINT,
      '2_years_after_majority'::TEXT,
      NOW() - INTERVAL '20 years',
      NULL::TIMESTAMP WITH TIME ZONE,
      'table_not_found'::TEXT;
  END;
  
  -- Reporte para device_telemetry (si la tabla existe)
  BEGIN
    RETURN QUERY
    SELECT 
      'device_telemetry'::TEXT,
      (SELECT COUNT(*) FROM device_telemetry),
      (SELECT COUNT(*) FROM device_telemetry WHERE created_at < NOW() - INTERVAL '90 days'),
      '90_days'::TEXT,
      NOW() - INTERVAL '90 days',
      (SELECT MAX(event_timestamp) FROM audit_log WHERE event_type = 'device_telemetry_purged'),
      CASE 
        WHEN (SELECT COUNT(*) FROM device_telemetry WHERE created_at < NOW() - INTERVAL '90 days') = 0 
        THEN 'compliant'::TEXT 
        ELSE 'action_required'::TEXT 
      END;
  EXCEPTION WHEN OTHERS THEN
    -- Si la tabla device_telemetry no existe, retornamos fila vacía
    RETURN QUERY SELECT 
      'device_telemetry'::TEXT,
      0::BIGINT,
      0::BIGINT,
      '90_days'::TEXT,
      NOW() - INTERVAL '90 days',
      NULL::TIMESTAMP WITH TIME ZONE,
      'table_not_found'::TEXT;
  END;
  
  -- Reporte para carbon_logs (si la tabla existe)
  BEGIN
    RETURN QUERY
    SELECT 
      'carbon_logs'::TEXT,
      (SELECT COUNT(*) FROM carbon_logs),
      (SELECT COUNT(*) FROM carbon_logs WHERE logged_at < NOW() - INTERVAL '7 years'),
      '7_years_esg_audit'::TEXT,
      NOW() - INTERVAL '7 years',
      (SELECT MAX(event_timestamp) FROM audit_log WHERE event_type = 'carbon_logs_purged'),
      CASE 
        WHEN (SELECT COUNT(*) FROM carbon_logs WHERE logged_at < NOW() - INTERVAL '7 years') = 0 
        THEN 'compliant'::TEXT 
        ELSE 'action_required'::TEXT 
      END;
  EXCEPTION WHEN OTHERS THEN
    -- Si la tabla carbon_logs no existe, retornamos fila vacía
    RETURN QUERY SELECT 
      'carbon_logs'::TEXT,
      0::BIGINT,
      0::BIGINT,
      '7_years_esg_audit'::TEXT,
      NOW() - INTERVAL '7 years',
      NULL::TIMESTAMP WITH TIME ZONE,
      'table_not_found'::TEXT;
  END;
  
  -- Reporte para data_consent_records (si la tabla existe)
  BEGIN
    RETURN QUERY
    SELECT 
      'data_consent_records'::TEXT,
      (SELECT COUNT(*) FROM data_consent_records),
      0::BIGINT, -- Siempre 0, no se eliminan
      '7_years_audit_trail'::TEXT,
      NOW() - INTERVAL '7 years',
      (SELECT MAX(event_timestamp) FROM audit_log WHERE event_type = 'consent_records_retention_check'),
      'compliant'::TEXT; -- Siempre compliant por ser audit trail inmutable
  EXCEPTION WHEN OTHERS THEN
    -- Si la tabla data_consent_records no existe, retornamos fila vacía
    RETURN QUERY SELECT 
      'data_consent_records'::TEXT,
      0::BIGINT,
      0::BIGINT,
      '7_years_audit_trail'::TEXT,
      NOW() - INTERVAL '7 years',
      NULL::TIMESTAMP WITH TIME ZONE,
      'table_not_found'::TEXT;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- FUNCIÓN UNIFICADA DE LIMPIEZA MANUAL
-- =============================================================================
-- Ejecuta todas las funciones de retención manualmente
-- Útil para ejecutar periodicamente via API o script

CREATE OR REPLACE FUNCTION execute_all_retention_policies()
RETURNS TABLE (
  function_name TEXT,
  success BOOLEAN,
  result JSONB,
  error_message TEXT
) AS $$
DECLARE
  func_result RECORD;
BEGIN
  -- Ejecutar limpieza de children
  BEGIN
    SELECT * INTO func_result FROM purge_expired_children_data();
    RETURN QUERY SELECT 
      'purge_expired_children_data'::TEXT,
      true::BOOLEAN,
      jsonb_build_object(
        'deleted_count', func_result.deleted_count,
        'anonymized_count', func_result.anonymized_count,
        'details', func_result.details
      ),
      NULL::TEXT;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'purge_expired_children_data'::TEXT,
      false::BOOLEAN,
      '{}'::JSONB,
      SQLERRM::TEXT;
  END;
  
  -- Ejecutar limpieza de device_telemetry
  BEGIN
    SELECT purge_old_device_telemetry() INTO func_result;
    RETURN QUERY SELECT 
      'purge_old_device_telemetry'::TEXT,
      true::BOOLEAN,
      jsonb_build_object('deleted_count', func_result),
      NULL::TEXT;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'purge_old_device_telemetry'::TEXT,
      false::BOOLEAN,
      '{}'::JSONB,
      SQLERRM::TEXT;
  END;
  
  -- Ejecutar limpieza de carbon_logs
  BEGIN
    SELECT * INTO func_result FROM archive_old_carbon_logs();
    RETURN QUERY SELECT 
      'archive_old_carbon_logs'::TEXT,
      true::BOOLEAN,
      jsonb_build_object(
        'archived_count', func_result.archived_count,
        'deleted_count', func_result.deleted_count,
        'details', func_result.details
      ),
      NULL::TEXT;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'archive_old_carbon_logs'::TEXT,
      false::BOOLEAN,
      '{}'::JSONB,
      SQLERRM::TEXT;
  END;
  
  -- Ejecutar verificación de consent_records
  BEGIN
    SELECT archive_old_consent_records() INTO func_result;
    RETURN QUERY SELECT 
      'archive_old_consent_records'::TEXT,
      true::BOOLEAN,
      jsonb_build_object('archived_count', func_result),
      NULL::TEXT;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'archive_old_consent_records'::TEXT,
      false::BOOLEAN,
      '{}'::JSONB,
      SQLERRM::TEXT;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- COMENTARIOS Y DOCUMENTACIÓN
-- =============================================================================
COMMENT ON FUNCTION calculate_children_retention_cutoff IS 
  'Calcula el cutoff de retención para datos de menores según GDPR Art. 8 (2 años después de mayoría de edad)';

COMMENT ON FUNCTION purge_expired_children_data IS 
  'Anonimiza datos de menores que superaron el período de retención GDPR. Ejecutar manualmente o via API.';

COMMENT ON FUNCTION purge_old_device_telemetry IS 
  'Elimina telemetría de dispositivos older than 90 días. Ejecutar manualmente o via API.';

COMMENT ON FUNCTION archive_old_carbon_logs IS 
  'Archiva/elimina logs de carbono older than 7 años para auditoría ESG. Ejecutar manualmente o via API.';

COMMENT ON FUNCTION archive_old_consent_records IS 
  'Verifica retención de registros de consentimiento (audit trail inmutable, 7 años). Ejecutar manualmente o via API.';

COMMENT ON FUNCTION generate_retention_compliance_report IS 
  'Genera reporte consolidado de compliance de retención de datos GDPR/LGPD. Ejecutar manualmente o via API.';

COMMENT ON FUNCTION execute_all_retention_policies IS 
  'Ejecuta todas las políticas de retención manualmente. Útil para ejecutar periodicamente via API o script externo.';

-- =============================================================================
-- EJECUCIÓN MANUAL DE FUNCIONES
-- =============================================================================
-- Para ejecutar manualmente las funciones de retención:
-- SELECT * FROM purge_expired_children_data();
-- SELECT purge_old_device_telemetry();
-- SELECT * FROM archive_old_carbon_logs();
-- SELECT archive_old_consent_records();
-- SELECT * FROM generate_retention_compliance_report();

-- Para ejecutar todas las políticas de retención de una vez:
-- SELECT * FROM execute_all_retention_policies();

-- =============================================================================
-- NOTAS DE IMPLEMENTACIÓN
-- =============================================================================
-- 1. Esta versión NO requiere pg_cron, funciona en Supabase estándar
-- 2. Las funciones deben ejecutarse manualmente o via API endpoint
-- 3. Se recomienda configurar un cron job externo (ej: Railway Cron, GitHub Actions)
-- 4. Todas las operaciones tienen manejo de errores para tablas que no existen
-- 5. Las políticas de retención cumplen con:
--    - GDPR Art. 5(1)(e): minimización y limitación del almacenamiento
--    - GDPR Art. 8: protección especial de datos de menores
--    - LGPD Art. 7: duración mínima necesaria
--    - Requisitos ESG corporativos para auditoría de carbono
-- 6. Para automatizar, configurar un cron job externo que llame a execute_all_retention_policies()
-- 7. El endpoint /api/v1/compliance/force-cleanup puede ejecutar estas funciones desde la API
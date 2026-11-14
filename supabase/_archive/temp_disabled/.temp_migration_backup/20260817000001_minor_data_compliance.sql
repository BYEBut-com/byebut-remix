-- =====================================================
-- MIGRACIÓN: MINOR DATA COMPLIANCE - COPPA/GDPR
-- Gestión de datos de menores y políticas de retención
-- =====================================================
--
-- Fecha: 2026-08-17
-- Autor: ByeBut Security Team
-- Severidad: P0 - CRÍTICA (Compliance COPPA/GDPR)
--
-- Descripción:
-- Agregar campos a tabla profiles para compliance de datos de menores:
-- - is_minor: flag para identificar usuarios menores de 18
-- - data_retention_policy: política de retención aplicada
-- - data_retention_until: fecha hasta la cual se retienen datos
-- - deletion_requested_by: quién solicitó el borrado (user/parent/legal)
-- - deletion_reason: motivo del borrado
-- - soft_deleted: borrado lógico (para auditoría)
-- - soft_deleted_at: timestamp de borrado lógico
--
-- =====================================================

-- =====================================================
-- AGREGAR COLUMNAS A PROFILES
-- =====================================================
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS is_minor BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS data_retention_policy TEXT DEFAULT 'standard',
ADD COLUMN IF NOT EXISTS data_retention_until TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS deletion_requested_by TEXT,
ADD COLUMN IF NOT EXISTS deletion_reason TEXT,
ADD COLUMN IF NOT EXISTS soft_deleted BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS soft_deleted_at TIMESTAMPTZ;

-- =====================================================
-- AGREGAR CONSTRAINTS
-- =====================================================
ALTER TABLE profiles
ADD CONSTRAINT check_retention_policy 
  CHECK (data_retention_policy IN ('standard', 'minor_extended', 'parent_controlled', 'legal_hold'));

ALTER TABLE profiles
ADD CONSTRAINT check_deletion_requested_by 
  CHECK (deletion_requested_by IN ('user', 'parent', 'legal', 'admin') OR deletion_requested_by IS NULL);

-- =====================================================
-- ÍNDICES PARA PERFORMANCE
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_profiles_is_minor ON profiles(is_minor);
CREATE INDEX IF NOT EXISTS idx_profiles_soft_deleted ON profiles(soft_deleted);
CREATE INDEX IF NOT EXISTS idx_profiles_retention_until ON profiles(data_retention_until) WHERE data_retention_until IS NOT NULL;

-- =====================================================
-- COMENTARIOS
-- =====================================================
COMMENT ON COLUMN profiles.is_minor IS 'TRUE si el usuario es menor de 18 años (GDPR Art. 8)';
COMMENT ON COLUMN profiles.data_retention_policy IS 'Política de retención: standard, minor_extended, parent_controlled, legal_hold';
COMMENT ON COLUMN profiles.data_retention_until IS 'Fecha hasta la cual se retienen datos (según política)';
COMMENT ON COLUMN profiles.deletion_requested_by IS 'Quién solicitó el borrado: user, parent, legal, admin';
COMMENT ON COLUMN profiles.deletion_reason IS 'Motivo del borrado de datos';
COMMENT ON COLUMN profiles.soft_deleted IS 'Borrado lógico (TRUE = datos marcados para eliminación)';
COMMENT ON COLUMN profiles.soft_deleted_at IS 'Timestamp de borrado lógico';

-- =====================================================
-- FUNCIÓN: Calcular is_minor automáticamente
-- =====================================================
CREATE OR REPLACE FUNCTION update_is_minor_flag()
RETURNS TRIGGER AS $$
BEGIN
  -- Calcular si es menor basado en birth_date
  IF NEW.birth_date IS NOT NULL THEN
    NEW.is_minor = (AGE(NEW.birth_date) < INTERVAL '18 years');
  END IF;
  
  -- Si es menor y no tiene política, asignar minor_extended
  IF NEW.is_minor = TRUE AND (NEW.data_retention_policy IS NULL OR NEW.data_retention_policy = 'standard') THEN
    NEW.data_retention_policy = 'minor_extended';
    -- Retener datos hasta los 18 años + 1 año (para transición)
    NEW.data_retention_until = (NEW.birth_date + INTERVAL '19 years');
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- TRIGGER: Actualizar is_minor en insert/update
-- =====================================================
CREATE TRIGGER trigger_update_is_minor
  BEFORE INSERT OR UPDATE OF birth_date ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_is_minor_flag();

-- =====================================================
-- FUNCIÓN: Solicitar borrado de datos de menor
-- =====================================================
CREATE OR REPLACE FUNCTION request_minor_data_deletion(
  user_id_param UUID,
  requested_by_param TEXT,
  reason_param TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  profile RECORD;
  deletion_request_id UUID;
BEGIN
  -- Verificar que el usuario existe y es menor
  SELECT * INTO profile
  FROM profiles
  WHERE id = user_id_param AND is_minor = TRUE AND soft_deleted = FALSE;
  
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'User not found, not a minor, or already deleted'
    );
  END IF;
  
  -- Marcar como soft_deleted
  UPDATE profiles
  SET 
    soft_deleted = TRUE,
    soft_deleted_at = NOW(),
    deletion_requested_by = requested_by_param,
    deletion_reason = reason_param,
    updated_at = NOW()
  WHERE id = user_id_param;
  
  -- Registrar en audit_log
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
    'minor_data_deletion_requested',
    NOW(),
    requested_by_param,
    user_id_param,
    'profile',
    user_id_param::TEXT,
    'soft_delete',
    jsonb_build_object(
      'requested_by', requested_by_param,
      'reason', reason_param,
      'is_minor', true,
      'compliance', 'COPPA/GDPR'
    )
  );
  
  RETURN jsonb_build_object(
    'success', true,
    'user_id', user_id_param,
    'soft_deleted_at', NOW(),
    'message', 'Minor data marked for deletion'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION request_minor_data_deletion IS 'Solicita borrado de datos de menor con auditoría (COPPA/GDPR)';

-- =====================================================
-- FUNCIÓN: Borrado permanente de datos de menor
-- =====================================================
CREATE OR REPLACE FUNCTION permanent_minor_data_deletion(user_id_param UUID)
RETURNS JSONB AS $$
DECLARE
  profile RECORD;
BEGIN
  -- Verificar que el usuario está marcado para borrado
  SELECT * INTO profile
  FROM profiles
  WHERE id = user_id_param AND soft_deleted = TRUE;
  
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'User not marked for deletion'
    );
  END IF;
  
  -- Borrar datos personales (mantener solo registro de auditoría)
  -- Nota: En producción, esto debería ser un procedimiento más complejo
  -- que borra datos de todas las tablas relacionadas
  
  -- Marcar datos como anonimizados en profiles
  UPDATE profiles
  SET 
    email = 'deleted_' || id::TEXT || '@anon.local',
    display_name = 'Deleted User',
    full_name = NULL,
    avatar_url = NULL,
    birth_date = NULL,
    deletion_reason = 'PERMANENTLY_DELETED',
    updated_at = NOW()
  WHERE id = user_id_param;
  
  -- Registrar en audit_log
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
    'minor_data_permanently_deleted',
    NOW(),
    'system',
    user_id_param,
    'profile',
    user_id_param::TEXT,
    'permanent_delete',
    jsonb_build_object(
      'compliance', 'COPPA/GDPR',
      'retention_period_ended', true
    )
  );
  
  RETURN jsonb_build_object(
    'success', true,
    'user_id', user_id_param,
    'message', 'Minor data permanently deleted'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION permanent_minor_data_deletion IS 'Ejecuta borrado permanente de datos de menor (después de período de retención)';

-- =====================================================
-- FUNCIÓN: Verificar política de retención
-- =====================================================
CREATE OR REPLACE FUNCTION check_retention_policies()
RETURNS TABLE(user_id UUID, policy TEXT, retention_until TIMESTAMPTZ, action_required TEXT) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.id,
    p.data_retention_policy,
    p.data_retention_until,
    CASE
      WHEN p.data_retention_until IS NOT NULL AND p.data_retention_until < NOW() THEN 'delete'
      WHEN p.data_retention_until IS NOT NULL AND p.data_retention_until < NOW() + INTERVAL '30 days' THEN 'review'
      ELSE 'none'
    END
  FROM profiles p
  WHERE p.is_minor = TRUE 
    AND p.soft_deleted = FALSE
    AND p.data_retention_until IS NOT NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION check_retention_policies IS 'Verifica políticas de retención de datos de menores y marca acciones requeridas';

-- =====================================================
-- ACTUALIZAR DATOS EXISTENTES
-- =====================================================
-- Actualizar is_minor para usuarios existentes con birth_date
UPDATE profiles
SET is_minor = (AGE(birth_date) < INTERVAL '18 years')
WHERE birth_date IS NOT NULL;

-- Asignar política de retención para menores existentes
UPDATE profiles
SET 
  data_retention_policy = 'minor_extended',
  data_retention_until = birth_date + INTERVAL '19 years'
WHERE is_minor = TRUE 
  AND data_retention_policy = 'standard'
  AND birth_date IS NOT NULL;

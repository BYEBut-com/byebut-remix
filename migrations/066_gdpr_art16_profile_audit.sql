-- =====================================================
-- MIGRACIÓN 066: MEJORAR AUDIT LOG DE CAMBIOS DE PERFIL (GDPR ART. 16)
-- =====================================================

-- Agregar columnas a profiles para rastrear cambios
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS _change_timestamp TIMESTAMPTZ DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS _change_user_id UUID REFERENCES auth.users(id);

-- Crear trigger para registrar cambios en audit_log
CREATE OR REPLACE FUNCTION log_profile_change()
RETURNS TRIGGER AS $$
DECLARE
    old_data JSONB;
    new_data JSONB;
BEGIN
    -- Convertir OLD y NEW a JSONB para registro
    old_data := to_jsonb(OLD);
    new_data := to_jsonb(NEW);
    
    -- Insertar en audit_log
    INSERT INTO audit_log (
        user_id,
        event_type,
        event_timestamp,
        ip_address,
        user_agent,
        success,
        additional_metadata
    ) VALUES (
        NEW.id,
        'profile_updated',
        NOW(),
        NEW.ip_address,
        NEW.user_agent,
        TRUE,
        jsonb_build_object(
            'action', 'profile_update',
            'old_data', old_data,
            'new_data', new_data,
            'changed_fields', (
                SELECT jsonb_object_agg(key, jsonb_build_object('old', old_data->key, 'new', new_data->key))
                FROM jsonb_each(old_data)
                WHERE old_data->key IS DISTINCT FROM new_data->key
            )
        )
    );
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Crear trigger
DROP TRIGGER IF EXISTS trg_log_profile_change ON profiles;
CREATE TRIGGER trg_log_profile_change
    BEFORE UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION log_profile_change();

-- Agregar columna ip_address y user_agent a profiles si no existen
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS ip_address INET,
ADD COLUMN IF NOT EXISTS user_agent TEXT;

-- Comment
COMMENT ON FUNCTION log_profile_change IS 'Registra cambios en el perfil de usuario para cumplimiento GDPR Art. 16 (rectificación)';

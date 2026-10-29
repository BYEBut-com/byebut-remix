-- =====================================================
-- MIGRACIÓN DE REPARACIÓN - PARTE 2
-- Triggers conflictivos y referencias en devices
-- =====================================================

-- =====================================================
-- 1. UNIFICAR TRIGGERS CONFLICTIVOS EN AUTH.USERS
-- =====================================================

-- Eliminar triggers y funciones conflictivos
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user();
DROP FUNCTION IF EXISTS handle_new_user_profiles();

-- Crear función unificada que maneje ambos casos
CREATE OR REPLACE FUNCTION handle_unified_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO profiles (
        id, 
        email, 
        display_name, 
        full_name,
        user_type,
        created_at, 
        updated_at
    )
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(
            NEW.raw_user_meta_data->>'displayName', 
            NEW.raw_user_meta_data->>'display_name',
            NEW.raw_user_meta_data->>'full_name',
            split_part(NEW.email, '@', 1)
        ),
        NEW.raw_user_meta_data->>'full_name',
        COALESCE(
            NEW.raw_user_meta_data->>'user_type',
            NEW.raw_user_meta_data->>'userType',
            'family'
        ),
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE
    SET 
        email = EXCLUDED.email,
        display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
        full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
        user_type = COALESCE(EXCLUDED.user_type, profiles.user_type),
        updated_at = NOW();

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Crear trigger unificado
CREATE TRIGGER on_auth_user_created
    AFTER INSERT OR UPDATE ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION handle_unified_new_user();

-- =====================================================
-- 2. CORREGIR REFERENCIAS INCONSISTENTES EN DEVICES
-- =====================================================

-- Estandarizar en owner_id (versión más reciente)
-- Primero verificar si la columna owner_user_id existe y migrar datos
DO $$
BEGIN
    -- Si existe owner_user_id pero no owner_id, renombrar
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'devices' AND column_name = 'owner_user_id'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'devices' AND column_name = 'owner_id'
    ) THEN
        ALTER TABLE devices RENAME COLUMN owner_user_id TO owner_id;
    END IF;
    
    -- Si existen ambas, migrar datos de owner_user_id a owner_id y eliminar owner_user_id
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'devices' AND column_name = 'owner_user_id'
    ) AND EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'devices' AND column_name = 'owner_id'
    ) THEN
        UPDATE devices SET owner_id = owner_user_id WHERE owner_id IS NULL;
        ALTER TABLE devices DROP COLUMN owner_user_id;
    END IF;
    
    -- Asegurar que owner_id tenga la foreign key correcta
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_name = 'devices' AND constraint_name = 'devices_owner_id_fkey'
    ) THEN
        ALTER TABLE devices ADD CONSTRAINT devices_owner_id_fkey 
            FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
    END IF;
END $$;

-- Actualizar índice de devices para usar owner_id
DROP INDEX IF EXISTS idx_devices_owner;
CREATE INDEX IF NOT EXISTS devices_owner_id_idx ON devices(owner_id);

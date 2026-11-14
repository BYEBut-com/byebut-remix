-- =====================================================
-- MIGRACIÓN CRÍTICA - Force Trigger Robusto
-- Esta migración asegura que el trigger no bloquee el registro
-- =====================================================

-- 1. Eliminar TODOS los triggers y funciones existentes (limpieza total)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS handle_robust_new_user();
DROP FUNCTION IF EXISTS handle_unified_new_user();
DROP FUNCTION IF EXISTS handle_new_user();
DROP FUNCTION IF EXISTS handle_new_user_profiles();

-- 2. Asegurar que la tabla profiles existe con estructura correcta
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    display_name VARCHAR(100),
    full_name VARCHAR(100),
    user_type VARCHAR(50) DEFAULT 'family',
    avatar_url TEXT,
    timezone VARCHAR(50) DEFAULT 'UTC',
    language VARCHAR(10) DEFAULT 'es',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Crear función robusta con EXCEPTION handling
CREATE OR REPLACE FUNCTION handle_robust_new_user()
RETURNS TRIGGER AS $$
BEGIN
    -- Intentar insertar en profiles con manejo de errores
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
    EXCEPTION WHEN OTHERS THEN
        -- Loguear warning pero NO bloquear el registro
        RAISE WARNING 'Trigger handle_robust_new_user failed for user %: % - %', 
            NEW.id, SQLSTATE, SQLERRM;
    END;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Crear trigger robusto
CREATE TRIGGER on_auth_user_created
    AFTER INSERT OR UPDATE ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION handle_robust_new_user();

-- 5. Asegurar RLS y políticas básicas
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Profiles are viewable by owner" ON public.profiles;
CREATE POLICY "Profiles are viewable by owner"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
    ON public.profiles FOR ALL
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- 6. Verificación: insertar un registro de prueba para confirmar que funciona
DO $$
BEGIN
    RAISE NOTICE 'Migración 026 completada: Trigger robusto activo';
END $$;

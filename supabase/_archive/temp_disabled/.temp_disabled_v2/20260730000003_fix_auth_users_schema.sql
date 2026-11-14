-- ============================================================================
-- MIGRACIÓN: Corregir trigger de auth para usar public.profiles
-- Fecha: 2026-07-30
-- Propósito: public.users es una VIEW de auth.users, el trigger debe insertar
--            en public.profiles que ya tiene el esquema correcto con user_type
-- ============================================================================

-- 1. Verificar que public.profiles tenga las columnas necesarias
DO $$
BEGIN
  -- Agregar user_type si no existe
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'user_type'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN user_type TEXT DEFAULT 'family';
    ALTER TABLE public.profiles ADD CONSTRAINT user_type_valid 
      CHECK (user_type IN ('family', 'corporate'));
  END IF;

  -- Agregar full_name si no existe
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'full_name'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN full_name TEXT;
  END IF;
END $$;

-- 2. Recrear función handle_new_user() para usar public.profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _display_name TEXT;
  _full_name TEXT;
  _user_type    TEXT;
BEGIN
  _display_name := COALESCE(
    NEW.raw_user_meta_data->>'display_name',
    NEW.raw_user_meta_data->>'displayName',
    split_part(NEW.email, '@', 1)
  );
  _full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'fullName',
    _display_name
  );
  _user_type := COALESCE(
    NEW.raw_user_meta_data->>'user_type',
    NEW.raw_user_meta_data->>'userType',
    'family'
  );

  INSERT INTO public.profiles (id, email, display_name, full_name, user_type, created_at, updated_at)
  VALUES (NEW.id, NEW.email, _display_name, _full_name, _user_type, NOW(), NOW())
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    display_name = COALESCE(EXCLUDED.display_name, public.profiles.display_name),
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    user_type = COALESCE(EXCLUDED.user_type, public.profiles.user_type),
    updated_at = NOW();

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for %: % - %', NEW.id, SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$$;

-- 3. Recrear trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 4. Permisos
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
GRANT INSERT ON public.profiles TO service_role;
GRANT UPDATE ON public.profiles TO service_role;

-- 5. Comentario
COMMENT ON FUNCTION public.handle_new_user() IS
  'Auto-crea/actualiza public.profiles al registrarse. public.users es una VIEW de auth.users. SECURITY DEFINER bypassa RLS. ON CONFLICT idempotente. EXCEPTION no bloquea signup.';

COMMENT ON TABLE public.profiles IS
  'Tabla principal de perfiles de usuario. Incluye user_type (family/corporate). Sincronizada con auth.users via trigger.';

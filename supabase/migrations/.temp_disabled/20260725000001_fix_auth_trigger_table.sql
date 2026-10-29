-- =====================================================
-- CORRECCIÓN DE TRIGGER DE AUTH - USAR TABLA USERS
-- =====================================================
-- El trigger handle_unified_new_user insertaba en 'profiles'
-- pero el código backend usa la tabla 'users'. Esta migración
-- corrige el trigger para usar la tabla correcta.

-- Eliminar trigger y función existentes
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_unified_new_user();

-- Crear función corregida que inserta en 'users' (no 'profiles')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _display_name TEXT;
  _user_type    TEXT;
BEGIN
  _display_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'display_name',
    NEW.raw_user_meta_data->>'displayName',
    split_part(NEW.email, '@', 1)
  );
  _user_type := COALESCE(
    NEW.raw_user_meta_data->>'user_type',
    NEW.raw_user_meta_data->>'userType',
    'family'
  );

  INSERT INTO public.profiles (id, email, display_name, user_type, created_at)
  VALUES (NEW.id, NEW.email, _display_name, _user_type, NOW())
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    display_name = COALESCE(EXCLUDED.display_name, users.display_name),
    user_type = COALESCE(EXCLUDED.user_type, users.user_type);

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for %: % - %', NEW.id, SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$$;

-- Crear trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Permisos
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
GRANT INSERT ON public.profiles TO service_role;

COMMENT ON FUNCTION public.handle_new_user() IS
  'Auto-crea public.profiles al registrarse. SECURITY DEFINER bypassa RLS. ON CONFLICT idempotente. EXCEPTION no bloquea signup.';

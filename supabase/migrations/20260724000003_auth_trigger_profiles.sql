-- ============================================================================
-- MIGRACIÓN: Trigger seguro para crear perfil en public.profiles al registrarse
-- Fecha: 2026-07-24
-- Propósito: Evitar el HTTP 500 en /auth/v1/signup causado por constraints
--            rotas o triggers fallidos en auth.users → public.profiles
-- ============================================================================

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
    split_part(NEW.email, '@', 1)
  );
  _user_type := COALESCE(
    NEW.raw_user_meta_data->>'user_type',
    'family'
  );

  INSERT INTO public.profiles (id, email, display_name, user_type, created_at)
  VALUES (NEW.id, NEW.email, _display_name, _user_type, NOW())
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- No bloquear el signup si el trigger falla
  RAISE WARNING 'handle_new_user failed for %: % - %', NEW.id, SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Solo crear trigger y permisos si la tabla profiles existe
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'profiles' AND table_schema = 'public') THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_new_user();

    GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
    GRANT INSERT ON public.profiles TO service_role;
  END IF;
END $$;

COMMENT ON FUNCTION public.handle_new_user() IS
  'Auto-crea public.profiles al registrarse. SECURITY DEFINER bypassa RLS. ON CONFLICT idempotente. EXCEPTION no bloquea signup.';

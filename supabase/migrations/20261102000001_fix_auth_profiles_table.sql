-- ============================================================================
-- MIGRACIÓN: Fix Auth Profiles Table - CRITICAL AUTH BLOCKER RESOLUTION
-- Fecha: 2026-11-02
-- Propósito: Crear tabla public.profiles y trigger handle_new_user() para resolver
--            el error 500 en /auth/v1/signup causado por tabla faltante
--
-- Problema: El trigger handle_new_user() intentaba insertar en public.profiles
--            pero la tabla no existía en el schema de producción, causando
--            fallas en el registro de usuarios.
--
-- Solución: Crear tabla profiles + trigger robusto con EXCEPTION handling
-- ============================================================================

-- ============================================================================
-- SECCIÓN 1: Crear tabla PROFILES (extiende auth.users)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  display_name VARCHAR(100),
  full_name TEXT,
  avatar_url TEXT,
  user_type TEXT CHECK (user_type IN ('family', 'corporate')) NOT NULL DEFAULT 'family',
  timezone VARCHAR(50) DEFAULT 'UTC',
  language VARCHAR(10) DEFAULT 'es',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

-- ============================================================================
-- SECCIÓN 2: Índices para performance
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_user_type ON public.profiles(user_type);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON public.profiles(is_active) WHERE is_active = TRUE;

COMMENT ON TABLE public.profiles IS 'Parent/guardian/corporate user accounts. Extends auth.users. Does NOT store minor data.';

-- ============================================================================
-- SECCIÓN 3: Función helper para updated_at
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- SECCIÓN 4: Trigger para auto-update updated_at
-- ============================================================================

DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- SECCIÓN 5: Función handle_new_user() - Auth trigger robusto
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
    NEW.raw_user_meta_data->>'displayName',
    split_part(NEW.email, '@', 1)
  );
  _user_type := COALESCE(
    NEW.raw_user_meta_data->>'user_type',
    NEW.raw_user_meta_data->>'userType',
    'family'
  );

  INSERT INTO public.profiles (id, email, display_name, user_type, created_at, updated_at)
  VALUES (NEW.id, NEW.email, _display_name, _user_type, NOW(), NOW())
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
    updated_at = NOW();

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- No bloquear el signup si el trigger falla
  RAISE WARNING 'handle_new_user failed for %: % - %', NEW.id, SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$$;

-- ============================================================================
-- SECCIÓN 6: Crear trigger en auth.users
-- ============================================================================

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- SECCIÓN 7: Permisos (RLS y grants)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- RLS Policies para usuarios autenticados
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Service role full access profiles" ON public.profiles;
CREATE POLICY "Service role full access profiles"
  ON public.profiles FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- Grants
REVOKE ALL ON public.profiles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

-- ============================================================================
-- SECCIÓN 8: Comentarios
-- ============================================================================

COMMENT ON FUNCTION public.handle_new_user() IS
  'Auto-crea public.profiles al registrarse. SECURITY DEFINER bypassa RLS. ON CONFLICT idempotente. EXCEPTION no bloquea signup.';

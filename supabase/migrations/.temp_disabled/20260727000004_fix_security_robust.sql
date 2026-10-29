-- ============================================================================
-- MIGRACIÓN: Seguridad - Funciones SECURITY DEFINER (Versión Robusta)
-- Fecha: 2026-07-27
-- Propósito:
--   1. Revocar permisos EXECUTE en funciones SECURITY DEFINER para roles públicos
--   2. Fijar search_path en funciones SECURITY DEFINER para evitar ataques
--   3. Usar IF EXISTS para evitar errores con funciones que no existen
-- ============================================================================

-- ============================================================================
-- PARTE 1: Revocar permisos EXECUTE para roles anon/authenticated (con IF EXISTS)
-- ============================================================================

-- Revocar permisos en handle_robust_new_user (solo debería ser invocada por trigger)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'handle_robust_new_user' 
        AND pronamespace = 'public'::regnamespace
    ) THEN
        EXECUTE 'REVOKE EXECUTE ON FUNCTION public.handle_robust_new_user() FROM anon, authenticated';
        RAISE NOTICE 'Revoked EXECUTE on handle_robust_new_user()';
    END IF;
END $$;

-- Revocar permisos en update_profile (solo debería ser invocada por el backend)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'update_profile' 
        AND pronamespace = 'public'::regnamespace
    ) THEN
        EXECUTE 'REVOKE EXECUTE ON FUNCTION public.update_profile(uuid, text, text) FROM anon, authenticated';
        RAISE NOTICE 'Revoked EXECUTE on update_profile()';
    END IF;
END $$;

-- Revocar permisos en funciones de retención de datos (solo deberían ser jobs programados)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'cleanup_relay_sessions' 
        AND pronamespace = 'public'::regnamespace
    ) THEN
        EXECUTE 'REVOKE EXECUTE ON FUNCTION public.cleanup_relay_sessions() FROM anon, authenticated';
        RAISE NOTICE 'Revoked EXECUTE on cleanup_relay_sessions()';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'cleanup_activity_logs' 
        AND pronamespace = 'public'::regnamespace
    ) THEN
        EXECUTE 'REVOKE EXECUTE ON FUNCTION public.cleanup_activity_logs() FROM anon, authenticated';
        RAISE NOTICE 'Revoked EXECUTE on cleanup_activity_logs()';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'cleanup_family_challenges' 
        AND pronamespace = 'public'::regnamespace
    ) THEN
        EXECUTE 'REVOKE EXECUTE ON FUNCTION public.cleanup_family_challenges() FROM anon, authenticated';
        RAISE NOTICE 'Revoked EXECUTE on cleanup_family_challenges()';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'cleanup_expired_sessions' 
        AND pronamespace = 'public'::regnamespace
    ) THEN
        EXECUTE 'REVOKE EXECUTE ON FUNCTION public.cleanup_expired_sessions() FROM anon, authenticated';
        RAISE NOTICE 'Revoked EXECUTE on cleanup_expired_sessions()';
    END IF;
END $$;

-- ============================================================================
-- PARTE 2: Fijar search_path en funciones SECURITY DEFINER existentes
-- ============================================================================

-- Actualizar handle_robust_new_user
CREATE OR REPLACE FUNCTION handle_robust_new_user()
RETURNS TRIGGER AS $$
BEGIN
    BEGIN
        INSERT INTO public.profiles (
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
            display_name = COALESCE(EXCLUDED.display_name, public.profiles.display_name),
            full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
            user_type = COALESCE(EXCLUDED.user_type, public.profiles.user_type),
            updated_at = NOW();
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'handle_robust_new_user failed for %: % - %', NEW.id, SQLSTATE, SQLERRM;
    END;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Actualizar update_profile
CREATE OR REPLACE FUNCTION update_profile(user_id uuid, new_full_name text, new_user_type text)
RETURNS void AS $$
BEGIN
  UPDATE public.profiles
  SET 
    full_name = COALESCE(new_full_name, full_name),
    user_type = COALESCE(new_user_type, user_type)
  WHERE id = user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Actualizar funciones de retención de datos
CREATE OR REPLACE FUNCTION cleanup_relay_sessions()
RETURNS void AS $$
BEGIN
    DELETE FROM public.relay_sessions
    WHERE created_at < NOW() - INTERVAL '7 days';
    
    RAISE NOTICE '[Retention] Cleaned up relay_sessions older than 7 days';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION cleanup_activity_logs()
RETURNS void AS $$
BEGIN
    DELETE FROM public.activity_logs
    WHERE created_at < NOW() - INTERVAL '90 days';
    
    RAISE NOTICE '[Retention] Cleaned up activity_logs older than 90 days';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION cleanup_family_challenges()
RETURNS void AS $$
BEGIN
    DELETE FROM public.family_challenges
    WHERE status = 'completed' 
    AND completed_at < NOW() - INTERVAL '1 year';
    
    RAISE NOTICE '[Retention] Cleaned up completed family_challenges older than 1 year';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM public.sessions
    WHERE updated_at < NOW() - INTERVAL '30 days';
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ============================================================================
-- PARTE 3: Verificación
-- ============================================================================
DO $$
BEGIN
    RAISE NOTICE 'Migración de seguridad completada: Funciones SECURITY DEFINER endurecidas (versión robusta)';
END $$;

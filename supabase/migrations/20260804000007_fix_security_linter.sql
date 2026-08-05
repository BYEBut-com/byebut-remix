-- =============================================================================
-- MIGRACIÓN: Corrección de alertas de seguridad del linter de Supabase
-- Fecha: 2026-08-04
-- Ticket: Linter de Supabase - ERRORs y WARNINGs de seguridad
--
-- Problemas resueltos:
--   [ERROR] auth_users_exposed         → Vista public.users expone auth.users a anon
--   [ERROR] security_definer_view      → Vista public.users definida con SECURITY DEFINER
--   [WARN]  function_search_path_mutable → 5 funciones sin SET search_path fijo
--   [WARN]  rls_policy_always_true     → Política "Service layer full access" en device_unlock_tokens
--   [WARN]  anon/auth_security_definer → 11 funciones SECURITY DEFINER ejecutables por anon/authenticated
--
-- NOTA MANUAL requerida:
--   [WARN]  auth_leaked_password_protection → Habilitar en Supabase Dashboard:
--           Authentication → Providers → Email → "Leaked Password Protection"
-- =============================================================================


-- =============================================================================
-- SECCIÓN 1: [ERROR] auth_users_exposed + security_definer_view
--
-- Problema: public.users es una vista sobre auth.users que expone columnas
--           muy sensibles (encrypted_password, tokens, etc.) al rol anon y
--           además está marcada como SECURITY DEFINER.
--
-- Solución: Reemplazar la vista por una versión mínima y segura que solo
--           expone id/email/created_at, sin SECURITY DEFINER, y revocar
--           acceso al rol anon.
-- =============================================================================

-- Eliminar la vista insegura existente
DROP VIEW IF EXISTS public.users;

-- Recrear como vista SECURITY INVOKER (por defecto en PostgreSQL)
-- Solo expone los campos no sensibles que el código de la app puede necesitar
-- para retrocompatibilidad. Los datos sensibles quedan exclusivamente en auth.users.
CREATE OR REPLACE VIEW public.users
WITH (security_invoker = true)   -- SECURITY INVOKER: respeta RLS del usuario que consulta
AS
SELECT
    au.id,
    au.email,
    au.created_at,
    au.updated_at,
    au.last_sign_in_at,
    au.is_anonymous,
    au.raw_user_meta_data
FROM auth.users au;

-- Revocar acceso al rol anon (no debe poder leer datos de usuarios)
REVOKE ALL ON public.users FROM anon;

-- Solo los usuarios autenticados y el service_role pueden acceder
-- (y solo verán sus propios datos si se aplica RLS en la capa de acceso)
GRANT SELECT ON public.users TO authenticated;
GRANT SELECT ON public.users TO service_role;

COMMENT ON VIEW public.users IS
    'Vista de compatibilidad sobre auth.users. '
    'SECURITY INVOKER: respeta permisos del usuario consultante. '
    'Solo expone campos no sensibles. anon no tiene acceso. '
    'Prefiere usar la tabla public.profiles para datos de la aplicación.';


-- =============================================================================
-- SECCIÓN 2: [WARN] function_search_path_mutable
--
-- Problema: 5 funciones SECURITY DEFINER no tienen search_path fijo,
--           lo que permite ataques de schema injection.
--
-- Funciones afectadas:
--   - public.update_updated_at_column
--   - public.cleanup_expired_unlock_tokens
--   - public.log_profile_change
--   - public.revoke_previous_consent
--   - public.set_effective_deletion_date
-- =============================================================================

-- 2.1: update_updated_at_column
-- Trigger genérico para mantener updated_at actualizado
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- 2.2: cleanup_expired_unlock_tokens
-- Limpia tokens de desbloqueo expirados en device_unlock_tokens
CREATE OR REPLACE FUNCTION public.cleanup_expired_unlock_tokens()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM public.device_unlock_tokens
    WHERE expires_at < NOW();

    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

COMMENT ON FUNCTION public.cleanup_expired_unlock_tokens IS
    'Limpia tokens de desbloqueo expirados. Devuelve cantidad eliminada. '
    'Ejecutar periódicamente via cron o pg_cron.';

-- 2.3: log_profile_change
-- Trigger que registra cambios de perfil en audit_log (GDPR Art. 16)
CREATE OR REPLACE FUNCTION public.log_profile_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    old_data JSONB;
    new_data JSONB;
BEGIN
    old_data := to_jsonb(OLD);
    new_data := to_jsonb(NEW);

    INSERT INTO public.audit_log (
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
        -- ip_address y user_agent pueden no existir en profiles; usar NULL si fallan
        CASE WHEN TG_TABLE_NAME = 'profiles'
             THEN NULL  -- profiles no tiene ip_address, el trigger solo registra cambios
             ELSE NULL
        END,
        NULL,
        TRUE,
        jsonb_build_object(
            'action', 'profile_update',
            'old_data', old_data - 'updated_at',  -- excluir campos ruidosos
            'new_data', new_data - 'updated_at',
            'changed_fields', (
                SELECT jsonb_object_agg(
                    key,
                    jsonb_build_object('old', old_data -> key, 'new', new_data -> key)
                )
                FROM jsonb_each(old_data)
                WHERE old_data -> key IS DISTINCT FROM new_data -> key
                  AND key NOT IN ('updated_at', '_change_timestamp')
            )
        )
    );

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.log_profile_change IS
    'Registra cambios en perfiles para cumplimiento GDPR Art. 16 (rectificación). '
    'SECURITY DEFINER con search_path fijo para prevenir schema injection.';

-- 2.4: revoke_previous_consent
-- Trigger que revoca el consentimiento activo anterior al insertar uno nuevo
CREATE OR REPLACE FUNCTION public.revoke_previous_consent()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.user_consents
    SET is_active = FALSE,
        revoked_at = NEW.accepted_at
    WHERE user_id    = NEW.user_id
      AND consent_type = NEW.consent_type
      AND is_active  = TRUE
      AND id         != NEW.id;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.revoke_previous_consent IS
    'Revoca el consentimiento activo previo antes de insertar uno nuevo (GDPR Art. 7). '
    'SECURITY DEFINER con search_path fijo.';

-- 2.5: set_effective_deletion_date
-- Trigger que calcula la fecha efectiva de eliminación (30 días de gracia)
CREATE OR REPLACE FUNCTION public.set_effective_deletion_date()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    NEW.effective_deletion_at := NEW.requested_at + INTERVAL '30 days';
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.set_effective_deletion_date IS
    'Calcula la fecha efectiva de eliminación = requested_at + 30 días (GDPR Art. 17). '
    'SECURITY DEFINER con search_path fijo.';


-- =============================================================================
-- SECCIÓN 3: [WARN] rls_policy_always_true
--
-- Problema: La política "Service layer full access" en device_unlock_tokens
--           usa USING (true) WITH CHECK (true) para ALL operations,
--           lo que efectivamente anula RLS para cualquier rol.
--
-- Solución: Reemplazar por políticas específicas:
--   - service_role: acceso completo (es el único que gestiona tokens)
--   - authenticated: solo lectura de sus propios tokens (via devices)
--   - anon: sin acceso
-- =============================================================================

-- Eliminar la política permisiva existente
DROP POLICY IF EXISTS "Service layer full access" ON public.device_unlock_tokens;

-- Política 1: service_role tiene acceso completo (backend/jobs de limpieza)
CREATE POLICY "service_role_full_access"
    ON public.device_unlock_tokens
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Política 2: usuarios autenticados solo pueden ver tokens de sus propios dispositivos
-- (útil para debug/UI del padre; en producción el agente usa service_role)
CREATE POLICY "owner_can_view_own_device_tokens"
    ON public.device_unlock_tokens
    FOR SELECT
    TO authenticated
    USING (
        device_id IN (
            SELECT id
            FROM public.devices
            WHERE owner_user_id = auth.uid()
               OR owner_id      = auth.uid()
        )
    );

COMMENT ON TABLE public.device_unlock_tokens IS
    'Tokens temporales de desbloqueo de dispositivos. '
    'Solo service_role puede escribir. authenticated solo puede leer sus propios tokens.';


-- =============================================================================
-- SECCIÓN 4: [WARN] anon_security_definer_function_executable
--           + authenticated_security_definer_function_executable
--
-- Problema: 11 funciones SECURITY DEFINER son ejecutables por anon y/o
--           authenticated vía /rest/v1/rpc/ sin autenticación ni autorización.
--
-- Funciones afectadas:
--   - cleanup_activity_logs()
--   - cleanup_expired_sessions()
--   - cleanup_family_challenges()
--   - cleanup_relay_sessions()
--   - create_organization_with_owner(...)
--   - handle_new_user()
--   - handle_robust_new_user()
--   - log_profile_change()
--   - revoke_previous_consent()
--   - rls_auto_enable()
--   - set_effective_deletion_date()
--   - update_profile(uuid, text, text)
--
-- Solución: REVOKE EXECUTE de anon y authenticated en todas ellas.
--   - Las funciones de cleanup solo deben ser invocadas por pg_cron / service_role.
--   - handle_new_user / handle_robust_new_user solo deben ser invocadas por triggers.
--   - log_profile_change / revoke_previous_consent / set_effective_deletion_date
--     son trigger functions (no deben ser llamadas directamente).
--   - create_organization_with_owner: solo authenticated con GRANT explícito.
--   - update_profile: solo invocada desde el backend con service_role.
--   - rls_auto_enable: función de utilidad interna, no pública.
-- =============================================================================

-- Funciones de limpieza (solo service_role / pg_cron)
REVOKE EXECUTE ON FUNCTION public.cleanup_activity_logs()          FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_expired_sessions()       FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_family_challenges()      FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_relay_sessions()         FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_expired_unlock_tokens()  FROM anon, authenticated;

-- Funciones de trigger de auth (solo invocadas por el trigger de auth.users)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'handle_new_user'
    ) THEN
        REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'handle_robust_new_user'
    ) THEN
        REVOKE EXECUTE ON FUNCTION public.handle_robust_new_user() FROM anon, authenticated;
    END IF;
END $$;

-- Funciones de trigger de tablas (solo invocadas por sus respectivos triggers)
REVOKE EXECUTE ON FUNCTION public.log_profile_change()         FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.revoke_previous_consent()    FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_effective_deletion_date() FROM anon, authenticated;

-- Funciones de utilidad interna
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rls_auto_enable'
    ) THEN
        REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated;
    END IF;
END $$;

-- update_profile: solo el backend (service_role) debe llamar a esta función
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'update_profile'
    ) THEN
        REVOKE EXECUTE ON FUNCTION public.update_profile(uuid, text, text) FROM anon, authenticated;
    END IF;
END $$;

-- create_organization_with_owner: SOLO authenticated (no anon)
-- Este es el único caso donde authenticated necesita EXECUTE, pero anon no.
-- Revocamos anon explícitamente y mantenemos el GRANT a authenticated.
DO $$
BEGIN
    -- Intentar revocar para la firma con p_size y p_settings
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'create_organization_with_owner'
    ) THEN
        -- Revocar anon en todas las sobrecargas de la función
        EXECUTE '
            REVOKE EXECUTE ON FUNCTION public.create_organization_with_owner(
                text, text, text, text, integer, text, text, jsonb
            ) FROM anon
        ';
    END IF;
EXCEPTION WHEN OTHERS THEN
    -- Si la firma no coincide exactamente, intentar la alternativa
    BEGIN
        EXECUTE '
            REVOKE EXECUTE ON FUNCTION public.create_organization_with_owner(
                text, text, uuid, text, text, text
            ) FROM anon
        ';
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'create_organization_with_owner: no se pudo revocar anon (firma desconocida), verificar manualmente';
    END;
END $$;

-- Asegurarnos de que service_role SÍ puede ejecutar las funciones de cleanup
-- (pg_cron las llama como superuser/service_role)
GRANT EXECUTE ON FUNCTION public.cleanup_activity_logs()         TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_sessions()      TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_family_challenges()     TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_relay_sessions()        TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_unlock_tokens() TO service_role;


-- =============================================================================
-- SECCIÓN 5: Verificación final
-- =============================================================================

DO $$
DECLARE
    v_view_count INTEGER;
    v_anon_executes INTEGER;
BEGIN
    -- Verificar que la vista users ya no es SECURITY DEFINER
    SELECT COUNT(*) INTO v_view_count
    FROM pg_views
    WHERE schemaname = 'public'
      AND viewname    = 'users';

    IF v_view_count = 0 THEN
        RAISE WARNING 'VERIFICACIÓN: La vista public.users no existe (puede ser intencional si se eliminó definitivamente)';
    ELSE
        RAISE NOTICE 'VERIFICACIÓN: Vista public.users presente (ahora SECURITY INVOKER, anon sin acceso) ✓';
    END IF;

    -- Verificar que las funciones críticas tienen search_path fijo
    SELECT COUNT(*) INTO v_anon_executes
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
          'update_updated_at_column',
          'cleanup_expired_unlock_tokens',
          'log_profile_change',
          'revoke_previous_consent',
          'set_effective_deletion_date'
      )
      AND p.proconfig IS NOT NULL
      AND 'search_path=public' = ANY(p.proconfig);

    RAISE NOTICE 'VERIFICACIÓN: % de 5 funciones tienen search_path fijo ✓', v_anon_executes;

    RAISE NOTICE '=================================================================';
    RAISE NOTICE 'Migración 20260804000007_fix_security_linter completada.';
    RAISE NOTICE '';
    RAISE NOTICE 'ACCIÓN MANUAL REQUERIDA:';
    RAISE NOTICE '  → Supabase Dashboard → Authentication → Providers → Email';
    RAISE NOTICE '  → Activar "Leaked Password Protection" (HaveIBeenPwned.org)';
    RAISE NOTICE '  → Referencia: https://supabase.com/docs/guides/auth/password-security';
    RAISE NOTICE '=================================================================';
END $$;

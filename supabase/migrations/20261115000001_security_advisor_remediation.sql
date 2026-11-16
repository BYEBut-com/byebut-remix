-- ============================================================================
-- Security advisor remediation (Supabase database linter, 2026-11-15)
--
-- Cierra los WARN de seguridad reportados por el linter de Supabase:
--   1. function_search_path_mutable (~46 funciones sin search_path fijo)
--   2. anon/authenticated_security_definer_function_executable (~60 hallazgos)
--   3. rls_policy_always_true (10 policies permisivas en tablas internas)
--
-- Notas de diseño (verificadas contra la DB remota el 2026-11-15):
--   - Todos los callers legítimos de las funciones RPC usan service_role
--     (server/services/*, server/routes/*, scripts/*). Ningún frontend llama
--     .rpc() — se verificó en todo el repo.
--   - is_admin() se usa dentro de policies RLS (revenue_events,
--     billing_ledger) y NO se toca: revocar EXECUTE rompería esas policies
--     para usuarios anon/authenticated. Queda como WARN residual aceptado.
--   - Las policies "Backend can ..." protegen tablas de backend; service_role
--     bypasea RLS, así que dropearlas no afecta al backend.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) search_path fijo en toda función de public que no lo tenga.
--    Se preservan las que ya tienen proconfig con search_path (p.ej.
--    sync_devices_unified_owner con search_path="" es intencional).
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND (
        p.proconfig IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM unnest(p.proconfig) AS cfg
          WHERE cfg LIKE 'search_path=%'
        )
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions', r.sig);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 2) Revocar EXECUTE a PUBLIC/anon/authenticated en TODAS las funciones
--    SECURITY DEFINER de public (salvo is_admin, ver nota arriba).
--    service_role conserva EXECUTE (es el único rol que las invoca vía API).
--    El loop por pg_proc cubre overloads sin tener que listar firmas.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.proname <> 'is_admin'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 3) RLS: eliminar policies siempre-true en tablas internas.
--    El backend usa service_role (bypasea RLS), así que estas policies
--    solo servían para abrir las tablas a anon/authenticated.
-- ----------------------------------------------------------------------------

-- audit_events: INSERT abierto a PUBLIC (log injection)
DROP POLICY IF EXISTS "Backend can insert audit events" ON public.audit_events;

-- device_commands: FOR ALL con USING(true) exponía lectura/borrado a PUBLIC.
-- Ya existe "service_role_full_access_device_commands" TO service_role.
DROP POLICY IF EXISTS "service_role_all" ON public.device_commands;
-- Redundante: service_role bypasea RLS, la policy nunca se evalúa.
-- Se dropea igual para que el linter no la vuelva a marcar como always-true.
DROP POLICY IF EXISTS "service_role_full_access_device_commands" ON public.device_commands;

-- error_patterns: escritura abierta a PUBLIC
DROP POLICY IF EXISTS "Backend can manage patterns" ON public.error_patterns;
DROP POLICY IF EXISTS "Backend can update patterns" ON public.error_patterns;

-- learning_feedback: escritura abierta a PUBLIC
DROP POLICY IF EXISTS "Backend can insert feedback" ON public.learning_feedback;
DROP POLICY IF EXISTS "Backend can update feedback" ON public.learning_feedback;

-- prediction_*: ALL abierto a PUBLIC (métricas, thresholds, execution records)
DROP POLICY IF EXISTS "Backend can manage accuracy metrics" ON public.prediction_accuracy_metrics;
DROP POLICY IF EXISTS "Backend can manage execution records" ON public.prediction_execution_records;
DROP POLICY IF EXISTS "Backend can manage learned thresholds" ON public.prediction_learned_thresholds;

-- prediction_markets: UPDATE abierto a PUBLIC.
-- Se reemplaza por una policy admin real (is_admin() vía JWT claim role=admin)
-- en lugar de borrarla, para no romper el panel admin autenticado.
DROP POLICY IF EXISTS "Admin can update markets" ON public.prediction_markets;
CREATE POLICY "Admin can update markets"
  ON public.prediction_markets
  FOR UPDATE
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

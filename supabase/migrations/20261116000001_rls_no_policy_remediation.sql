-- ============================================================================
-- RLS enabled no policy remediation (Supabase database linter, 2026-11-16)
--
-- 29 tablas en public tienen RLS habilitado pero cero policies
-- (lint 0008 rls_enabled_no_policy). Todas son backend-only: el acceso real
-- es service_role (bypasea RLS) via supabaseAdmin / service keys en
-- server/ y landing-next/src/app/api/**.
--
-- Con RLS y sin policies ya denegaban todo a anon/authenticated, así que la
-- deny-all policy es funcionalmente neutra: solo satisface el linter.
-- USING/WITH CHECK (false) evita disparar el lint rls_policy_always_true.
--
-- El loop por pg_tables tolera tablas creadas fuera del flujo de migraciones
-- que no existan en un `supabase db reset` local.
-- ============================================================================

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    '_migration_tracker',
    'app_categorization_schedules',
    'carbon_credentials',
    'carbon_credits',
    'carbon_emission_factors',
    'carbon_purchases',
    'carbon_savings_log',
    'class_sessions',
    'classroom_devices',
    'dpa_providers',
    'enforcement_rules',
    'organization_departments',
    'organization_employees',
    'prediction_accuracy_metrics',
    'prediction_accuracy_metrics_by_domain',
    'prediction_execution_records',
    'prediction_learned_thresholds',
    'schema_migrations',
    'school_classrooms',
    'school_systems',
    'school_teachers',
    'schools',
    'screen_time_daily_summary',
    'screen_time_sessions',
    'verification_codes'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF EXISTS (
      SELECT 1 FROM pg_tables
      WHERE schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('DROP POLICY IF EXISTS "backend_only_deny_all" ON public.%I', t);
      EXECUTE format(
        'CREATE POLICY "backend_only_deny_all" ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
        t
      );
    END IF;
  END LOOP;
END $$;

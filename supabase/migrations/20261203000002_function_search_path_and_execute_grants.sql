-- Fix: lint Supabase 2026-12-03 (WARNs)
--
-- 1) function_search_path_mutable (lint 0011): 6 funciones sin search_path
--    fijo. Se fija a 'public' (convención del repo, igual que el resto de
--    funciones SECURITY DEFINER vivas).
--
-- 2) anon/authenticated_security_definer_function_executable (lints
--    0028/0029): 8 funciones SECURITY DEFINER con EXECUTE para PUBLIC
--    (heredado por anon y authenticated). Auditoría de callers:
--    TODAS se invocan solo server-side con service_role
--    (supabaseAdmin o SUPABASE_SERVICE_ROLE_KEY):
--      - check_database_health        → server/routes/storage.ts, crons
--      - cleanup_expired_data_exports → server/scripts/dataExportsCronJob.ts
--      - cleanup_expired_unlock_tokens→ server/services/unlockTokenService.ts
--      - cleanup_old_data             → server/cron/supabase-production-tasks.ts
--      - pg_(try_advisory|advisory_unlock)_helper → stakingDistributionService.ts
--      - generate_verification_code / verify_code → verificationCodeService.ts
--        (cliente propio con SUPABASE_SERVICE_ROLE_KEY, NO anon)
--    Se revoca EXECUTE de PUBLIC, anon y authenticated; service_role
--    conserva su grant explícito → cero cambio de comportamiento.
--
-- NO se toca is_admin(): está invocada dentro de policies RLS
-- TO public (billing_ledger, revenue_events, etc.) — revocar EXECUTE
-- rompería el policy evaluation para authenticated. Su modernización
-- ya está en la migración pendiente 20261130000001_billing_ledger_rls_modernize.sql.
--
-- NO se toca ground_truth_snapshots (rls_policy_always_true): la policy
-- service_role_all_* es el patrón deliberado del repo en ~cientos de tablas.

-- ===== 1) search_path =====

alter function public.wallet_ledger_totals(uuid) set search_path = public;
alter function public.wallet_transfer_atomic(uuid, text, uuid, numeric) set search_path = public;
alter function public.wallet_stake_atomic(uuid, numeric) set search_path = public;
alter function public.wallet_pay_subscription_atomic(uuid, numeric, numeric, text, timestamptz, integer, text, numeric, text) set search_path = public;
alter function public.landing_content_touch_updated_at() set search_path = public;
alter function public.handle_updated_at() set search_path = public;

-- ===== 2) revoke EXECUTE a roles no-service =====

revoke execute on function public.check_database_health() from public, anon, authenticated;
revoke execute on function public.cleanup_expired_data_exports() from public, anon, authenticated;
revoke execute on function public.cleanup_expired_unlock_tokens() from public, anon, authenticated;
revoke execute on function public.cleanup_old_data() from public, anon, authenticated;
revoke execute on function public.generate_verification_code(text, text, text, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.verify_code(text, text, text) from public, anon, authenticated;
revoke execute on function public.pg_advisory_unlock_helper(bigint) from public, anon, authenticated;
revoke execute on function public.pg_try_advisory_lock_helper(bigint) from public, anon, authenticated;

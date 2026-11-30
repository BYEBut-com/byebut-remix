-- Modernización RLS de billing_ledger (hallazgo B-04, audit 2026-11-30).
--
-- 1) is_admin() leía (auth.jwt() ->> 'role') = 'admin', pero ese claim es el
--    rol de Postgres (authenticated/service_role/anon) — NUNCA 'admin'.
--    La rama admin de billing_ledger_select_admin_only era código muerto.
--    El rol de aplicación vive en app_metadata.role (server-controlled);
--    user_metadata NO se usa porque es escribible por el usuario.
-- 2) auth.role() está deprecado → se reemplaza por (auth.jwt() ->> 'role')
--    manteniendo la convención (select ...) del advisor remediation.
--
-- Migración ADITIVA: solo redefinen función y policies de billing_ledger.
-- NO tocar otras tablas (hay ~15 migraciones con el mismo patrón auth.role()
-- que requieren su propia evaluación repo-wide).
--
-- Aplicar con: npx supabase db push (proyecto linkeado) — NO ejecutar sin
-- revisar el diff de `supabase migration list` antes.

-- INVOKER (no DEFINER): la función solo lee auth.jwt(), que es por-request;
-- no necesita privilegios del owner ni toca tablas.
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
BEGIN
  RETURN COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'super_admin', 'owner'),
    FALSE
  );
EXCEPTION WHEN OTHERS THEN
  RETURN FALSE;
END;
$$;

DROP POLICY IF EXISTS "billing_ledger_insert_service_role_only" ON public.billing_ledger;
CREATE POLICY "billing_ledger_insert_service_role_only"
  ON public.billing_ledger
  FOR INSERT TO public
  WITH CHECK (((select auth.jwt()) ->> 'role') = 'service_role');

DROP POLICY IF EXISTS "billing_ledger_select_admin_only" ON public.billing_ledger;
CREATE POLICY "billing_ledger_select_admin_only"
  ON public.billing_ledger
  FOR SELECT TO public
  USING (
    (((select auth.jwt()) ->> 'role') = 'service_role')
    OR is_admin()
  );

-- child_profiles: RLS habilitado sin policies → INSERT/SELECT bloqueados
-- incluso para el backend (detectado por family-funnel-e2e 2026-11-23).
-- Cubre: service_role (backend) + authenticated scoped a parent_user_id.

-- service_role: bypass total (por si hay FORCE ROW LEVEL SECURITY)
DROP POLICY IF EXISTS child_profiles_service_all ON public.child_profiles;
CREATE POLICY child_profiles_service_all ON public.child_profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- authenticated: solo perfiles propios
DROP POLICY IF EXISTS child_profiles_owner_select ON public.child_profiles;
CREATE POLICY child_profiles_owner_select ON public.child_profiles
  FOR SELECT TO authenticated
  USING (parent_user_id = auth.uid());

DROP POLICY IF EXISTS child_profiles_owner_insert ON public.child_profiles;
CREATE POLICY child_profiles_owner_insert ON public.child_profiles
  FOR INSERT TO authenticated
  WITH CHECK (parent_user_id = auth.uid());

DROP POLICY IF EXISTS child_profiles_owner_update ON public.child_profiles;
CREATE POLICY child_profiles_owner_update ON public.child_profiles
  FOR UPDATE TO authenticated
  USING (parent_user_id = auth.uid())
  WITH CHECK (parent_user_id = auth.uid());

DROP POLICY IF EXISTS child_profiles_owner_delete ON public.child_profiles;
CREATE POLICY child_profiles_owner_delete ON public.child_profiles
  FOR DELETE TO authenticated
  USING (parent_user_id = auth.uid());

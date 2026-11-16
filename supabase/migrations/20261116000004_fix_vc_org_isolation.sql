-- Fix de seguridad: la policy "Organizations can view their VCs" comparaba
-- verifiable_credentials.organization_id consigo misma (siempre verdadera),
-- lo que permitia a cualquier miembro de cualquier organizacion ver TODAS
-- las credenciales verificables. Se corrige el join contra organization_members.org_id.

DROP POLICY IF EXISTS "rls_public_select" ON "public"."verifiable_credentials";

CREATE POLICY "rls_public_select" ON "public"."verifiable_credentials"
FOR SELECT TO "public"
USING (
  ((select auth.role()) = 'service_role'::text)
  OR EXISTS (
    SELECT 1 FROM organization_members om
    WHERE om.org_id = verifiable_credentials.organization_id
      AND om.user_id = (select auth.uid())
  )
  OR ((select auth.uid()) = user_id)
);

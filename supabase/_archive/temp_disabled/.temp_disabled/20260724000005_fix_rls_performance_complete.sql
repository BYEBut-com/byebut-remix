-- ============================================================================
-- MIGRACIÓN: Completar optimización de RLS (Supabase Linter Fix - Parte 2)
-- Fecha: 2026-07-25
-- Propósito:
--   1. Completar correcciones de auth_rls_initplan faltantes
--   2. Consolidar políticas permisivas múltiples para mejorar rendimiento
-- ============================================================================

-- ============================================================================
-- PARTE 1: Corregir políticas RLS faltantes con auth.uid() directo
-- ============================================================================

-- ─── ACTIVITY_LOGS ─────────────────────────────────────────────────────────
-- -- DROP POLICY IF EXISTS "Family users view own activity" ON public.activity_logs;
-- -- CREATE POLICY "Family users view own activity" ON public.activity_logs
--   FOR SELECT TO authenticated
--   USING (parent_id = (SELECT auth.uid()));

-- -- DROP POLICY IF EXISTS "Org members view org activity" ON public.activity_logs;
-- -- CREATE POLICY "Org members view org activity" ON public.activity_logs
--   FOR SELECT TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- ─── DEVICES - Política faltante ───────────────────────────────────────────
-- DROP POLICY IF EXISTS "Family users manage own devices" ON public.devices;
-- CREATE POLICY "Family users manage own devices" ON public.devices
--   FOR ALL TO authenticated
--   USING (owner_id = (SELECT auth.uid()))
--   WITH CHECK (owner_id = (SELECT auth.uid()));

-- ============================================================================
-- PARTE 2: Consolidar políticas permisivas múltiples
-- ============================================================================
-- Nota: Las siguientes tablas tienen múltiples políticas permisivas para el
-- mismo rol y acción. Las consolidamos usando OR lógico en políticas unificadas.

-- ─── ACTIVITY_LOGS ─────────────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear una unificada
-- -- DROP POLICY IF EXISTS "Family users view own activity" ON public.activity_logs;
-- -- DROP POLICY IF EXISTS "Org members view org activity" ON public.activity_logs;
-- -- DROP POLICY IF EXISTS "Users can view relevant activity" ON public.activity_logs;

-- Política unificada para SELECT
-- -- CREATE POLICY "Users can view relevant activity" ON public.activity_logs
--   FOR SELECT TO authenticated
--   USING (
--     parent_id = (SELECT auth.uid())
--     OR organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- ─── ALERTS ───────────────────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear políticas unificadas
-- DROP POLICY IF EXISTS "Parents can view their alerts" ON public.alerts;
-- DROP POLICY IF EXISTS "Parents can update their alerts" ON public.alerts;
-- DROP POLICY IF EXISTS "Org members can view org alerts" ON public.alerts;
-- DROP POLICY IF EXISTS "Org admins can manage org alerts" ON public.alerts;
-- DROP POLICY IF EXISTS "Users can view relevant alerts" ON public.alerts;
-- DROP POLICY IF EXISTS "Users can update relevant alerts" ON public.alerts;

-- Política unificada para SELECT
-- CREATE POLICY "Users can view relevant alerts" ON public.alerts
--   FOR SELECT TO authenticated
--   USING (
--     parent_id = (SELECT auth.uid())
--     OR organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- Política unificada para UPDATE
-- CREATE POLICY "Users can update relevant alerts" ON public.alerts
--   FOR UPDATE TO authenticated
--   USING (
--     parent_id = (SELECT auth.uid())
--     OR organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- ─── DEVICES ───────────────────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear políticas unificadas
-- DROP POLICY IF EXISTS "Family users manage own devices" ON public.devices;
-- DROP POLICY IF EXISTS "Org members can view org devices" ON public.devices;
-- DROP POLICY IF EXISTS "Org admins can manage org devices" ON public.devices;
-- DROP POLICY IF EXISTS "devices_select_own" ON public.devices;
-- DROP POLICY IF EXISTS "Users can view relevant devices" ON public.devices;
-- DROP POLICY IF EXISTS "Org admins can manage org devices" ON public.devices;

-- Política unificada para SELECT
-- CREATE POLICY "Users can view relevant devices" ON public.devices
--   FOR SELECT TO authenticated
--   USING (
--     owner_id = (SELECT auth.uid())
--     OR owner_id = (current_setting('app.user_id'::text, true))::uuid
--     OR organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- Política unificada para INSERT/UPDATE/DELETE (family users)
-- CREATE POLICY "Family users manage own devices" ON public.devices
--   FOR ALL TO authenticated
--   USING (owner_id = (SELECT auth.uid()))
--   WITH CHECK (owner_id = (SELECT auth.uid()));

-- Política unificada para org admins
-- CREATE POLICY "Org admins can manage org devices" ON public.devices
--   FOR ALL TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   )
--   WITH CHECK (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- ─── INVITATIONS ───────────────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear política unificada
-- DROP POLICY IF EXISTS "Org admins can manage invitations" ON public.invitations;
-- DROP POLICY IF EXISTS "Users can view invitations sent to them" ON public.invitations;
-- DROP POLICY IF EXISTS "Users can view relevant invitations" ON public.invitations;

-- Política unificada para SELECT
-- CREATE POLICY "Users can view relevant invitations" ON public.invitations
--   FOR SELECT TO authenticated
--   USING (
--     email = (SELECT email FROM auth.users WHERE id = (SELECT auth.uid()))
--     OR organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- Política para org admins (INSERT/UPDATE/DELETE)
-- CREATE POLICY "Org admins can manage invitations" ON public.invitations
--   FOR ALL TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   )
--   WITH CHECK (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- ─── LOCATIONS ────────────────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear política unificada
-- DROP POLICY IF EXISTS "Org members can view locations" ON public.locations;
-- DROP POLICY IF EXISTS "Org admins can manage locations" ON public.locations;
-- DROP POLICY IF EXISTS "Org users can view locations" ON public.locations;

-- Política unificada para SELECT
-- CREATE POLICY "Org users can view locations" ON public.locations
--   FOR SELECT TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- Política para org admins (INSERT/UPDATE/DELETE)
-- CREATE POLICY "Org admins can manage locations" ON public.locations
--   FOR ALL TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   )
--   WITH CHECK (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- ─── ORGANIZATION_MEMBERS ─────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear políticas unificadas
-- DROP POLICY IF EXISTS "Members can view members of their orgs" ON public.organization_members;
-- DROP POLICY IF EXISTS "Owners and admins can manage members" ON public.organization_members;
-- DROP POLICY IF EXISTS "Org users can view members" ON public.organization_members;

-- Política unificada para SELECT
-- CREATE POLICY "Org users can view members" ON public.organization_members
--   FOR SELECT TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- Política para owners y admins (INSERT/UPDATE/DELETE)
-- CREATE POLICY "Owners and admins can manage members" ON public.organization_members
--   FOR ALL TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   )
--   WITH CHECK (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- ─── RULES ────────────────────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear políticas unificadas
-- DROP POLICY IF EXISTS "Family users manage own rules" ON public.rules;
-- DROP POLICY IF EXISTS "Org members can view org rules" ON public.rules;
-- DROP POLICY IF EXISTS "Org admins can manage org rules" ON public.rules;
-- DROP POLICY IF EXISTS "Users can view relevant rules" ON public.rules;

-- Política unificada para SELECT
-- CREATE POLICY "Users can view relevant rules" ON public.rules
--   FOR SELECT TO authenticated
--   USING (
--     owner_id = (SELECT auth.uid())
--     OR organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- Política para family users (INSERT/UPDATE/DELETE)
-- CREATE POLICY "Family users manage own rules" ON public.rules
--   FOR ALL TO authenticated
--   USING (owner_id = (SELECT auth.uid()))
--   WITH CHECK (owner_id = (SELECT auth.uid()));

-- Política para org admins (INSERT/UPDATE/DELETE)
-- CREATE POLICY "Org admins can manage org rules" ON public.rules
--   FOR ALL TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   )
--   WITH CHECK (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- ─── USAGE_LOGS ────────────────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear política unificada
-- DROP POLICY IF EXISTS "Parents can view their usage logs" ON public.usage_logs;
-- DROP POLICY IF EXISTS "Org members can view org usage logs" ON public.usage_logs;
-- DROP POLICY IF EXISTS "Users can view relevant usage logs" ON public.usage_logs;

-- Política unificada para SELECT
-- CREATE POLICY "Users can view relevant usage logs" ON public.usage_logs
--   FOR SELECT TO authenticated
--   USING (
--     device_id IN (
--       SELECT id FROM public.devices WHERE owner_id = (SELECT auth.uid())
--     )
--     OR organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- ─── DEVICE_GROUPS ────────────────────────────────────────────────────────
-- Eliminar políticas múltiples y crear políticas unificadas
-- DROP POLICY IF EXISTS "Parents can manage their device groups" ON public.device_groups;
-- DROP POLICY IF EXISTS "Org members can view org device groups" ON public.device_groups;
-- DROP POLICY IF EXISTS "Org admins can manage org device groups" ON public.device_groups;
-- DROP POLICY IF EXISTS "Users can view relevant device groups" ON public.device_groups;

-- Política unificada para SELECT
-- CREATE POLICY "Users can view relevant device groups" ON public.device_groups
--   FOR SELECT TO authenticated
--   USING (
--     parent_id = (SELECT auth.uid())
--     OR organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- Política para parents (INSERT/UPDATE/DELETE)
-- CREATE POLICY "Parents can manage their device groups" ON public.device_groups
--   FOR ALL TO authenticated
--   USING (parent_id = (SELECT auth.uid()))
--   WITH CHECK (parent_id = (SELECT auth.uid()));

-- Política para org admins (INSERT/UPDATE/DELETE)
-- CREATE POLICY "Org admins can manage org device groups" ON public.device_groups
--   FOR ALL TO authenticated
--   USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   )
--   WITH CHECK (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

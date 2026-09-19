-- ============================================================================
-- MIGRACIÓN: Optimización de RLS (Supabase Linter Fix - auth_rls_initplan)
-- Fecha: 2026-07-24
-- Propósito:
--   Sustituye auth.uid() por (SELECT auth.uid()) en las políticas RLS exactas
--   obtenidas de pg_policies para forzar evaluación InitPlan (1 ejec/consulta).
-- ============================================================================

-- ─── 1. PROFILES ─────────────────────────────────────────────────────────────
-- DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
-- CREATE POLICY "Users can view own profile" ON public.profiles
--   FOR SELECT USING (id = (SELECT auth.uid()));

-- DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
-- CREATE POLICY "Users can update own profile" ON public.profiles
--   FOR UPDATE USING (id = (SELECT auth.uid()))
--   WITH CHECK (id = (SELECT auth.uid()));

-- DROP POLICY IF EXISTS "Users can update own profile via function" ON public.profiles;
-- CREATE POLICY "Users can update own profile via function" ON public.profiles
--   FOR UPDATE USING (id = (SELECT auth.uid()));

-- ─── 2. USERS ────────────────────────────────────────────────────────────────
-- DROP POLICY IF EXISTS "users_select_own" ON public.profiles;
-- CREATE POLICY "users_select_own" ON public.profiles
--   FOR SELECT USING (id = (SELECT auth.uid()) OR id = (current_setting('app.user_id'::text, true))::uuid);

-- ─── 3. CHILDREN ─────────────────────────────────────────────────────────────
-- -- DROP POLICY IF EXISTS "Parents can manage their children" ON public.children;
-- -- CREATE POLICY "Parents can manage their children" ON public.children
--   FOR ALL USING (parent_id = (SELECT auth.uid()))
--   WITH CHECK (parent_id = (SELECT auth.uid()));

-- ─── 4. ORGANIZATIONS ────────────────────────────────────────────────────────
-- DROP POLICY IF EXISTS "Members can view their organizations" ON public.organizations;
-- CREATE POLICY "Members can view their organizations" ON public.organizations
--   FOR SELECT USING (
--     id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- DROP POLICY IF EXISTS "Owners can update their organizations" ON public.organizations;
-- CREATE POLICY "Owners can update their organizations" ON public.organizations
--   FOR UPDATE USING (
--     id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role = 'owner'
--     )
--   );

-- -- DROP POLICY IF EXISTS "organizations_owner_all" ON public.organizations;
-- -- CREATE POLICY "organizations_owner_all" ON public.organizations
--   FOR ALL USING (owner_user_id = (SELECT auth.uid()) OR owner_user_id = (current_setting('app.user_id'::text, true))::uuid);

-- ─── 5. ORGANIZATION MEMBERS ────────────────────────────────────────────────
-- DROP POLICY IF EXISTS "Members can view members of their orgs" ON public.organization_members;
-- CREATE POLICY "Members can view members of their orgs" ON public.organization_members
--   FOR SELECT USING (
--     organization_id IN (
--       SELECT om.organization_id FROM public.organization_members om
--       WHERE om.user_id = (SELECT auth.uid())
--     )
--   );

-- -- DROP POLICY IF EXISTS "Owners and admins can manage members" ON public.organization_members;
-- -- CREATE POLICY "Owners and admins can manage members" ON public.organization_members
--   FOR ALL USING (
--     organization_id IN (
--       SELECT om.organization_id FROM public.organization_members om
--       WHERE om.user_id = (SELECT auth.uid()) AND om.role IN ('owner', 'admin')
--     )
--   );

-- ─── 6. RULES ────────────────────────────────────────────────────────────────
-- -- DROP POLICY IF EXISTS "Family users manage own rules" ON public.rules;
-- -- CREATE POLICY "Family users manage own rules" ON public.rules
--   FOR ALL USING (owner_id = (SELECT auth.uid()));

-- -- DROP POLICY IF EXISTS "Org admins can manage org rules" ON public.rules;
-- -- CREATE POLICY "Org admins can manage org rules" ON public.rules
--   FOR ALL USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- DROP POLICY IF EXISTS "Org members can view org rules" ON public.rules;
-- CREATE POLICY "Org members can view org rules" ON public.rules
--   FOR SELECT USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- ─── 7. LOCATIONS ────────────────────────────────────────────────────────────
-- -- DROP POLICY IF EXISTS "Org admins can manage locations" ON public.locations;
-- -- CREATE POLICY "Org admins can manage locations" ON public.locations
--   FOR ALL USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- DROP POLICY IF EXISTS "Org members can view locations" ON public.locations;
-- CREATE POLICY "Org members can view locations" ON public.locations
--   FOR SELECT USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- ─── 8. ALERTS ───────────────────────────────────────────────────────────────
-- -- DROP POLICY IF EXISTS "Org admins can manage org alerts" ON public.alerts;
-- -- CREATE POLICY "Org admins can manage org alerts" ON public.alerts
--   FOR ALL USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- DROP POLICY IF EXISTS "Org members can view org alerts" ON public.alerts;
-- CREATE POLICY "Org members can view org alerts" ON public.alerts
--   FOR SELECT USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- DROP POLICY IF EXISTS "Parents can update their alerts" ON public.alerts;
-- CREATE POLICY "Parents can update their alerts" ON public.alerts
--   FOR UPDATE USING (parent_id = (SELECT auth.uid()));

-- DROP POLICY IF EXISTS "Parents can view their alerts" ON public.alerts;
-- CREATE POLICY "Parents can view their alerts" ON public.alerts
--   FOR SELECT USING (parent_id = (SELECT auth.uid()));

-- ─── 9. DEVICES & DEVICE GROUPS ──────────────────────────────────────────────
-- -- DROP POLICY IF EXISTS "Org admins can manage org devices" ON public.devices;
-- -- CREATE POLICY "Org admins can manage org devices" ON public.devices
--   FOR ALL USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- DROP POLICY IF EXISTS "Org members can view org devices" ON public.devices;
-- CREATE POLICY "Org members can view org devices" ON public.devices
--   FOR SELECT USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- DROP POLICY IF EXISTS "Users can view devices by owner_user_id" ON public.devices;
-- CREATE POLICY "Users can view devices by owner_user_id" ON public.devices
--   FOR SELECT USING (owner_id = (SELECT auth.uid()));

-- DROP POLICY IF EXISTS "devices_select_own" ON public.devices;
-- CREATE POLICY "devices_select_own" ON public.devices
--   FOR SELECT USING (owner_id = (SELECT auth.uid()) OR owner_id = (current_setting('app.user_id'::text, true))::uuid);

-- -- DROP POLICY IF EXISTS "Org admins can manage org device groups" ON public.device_groups;
-- -- CREATE POLICY "Org admins can manage org device groups" ON public.device_groups
--   FOR ALL USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- DROP POLICY IF EXISTS "Org members can view org device groups" ON public.device_groups;
-- CREATE POLICY "Org members can view org device groups" ON public.device_groups
--   FOR SELECT USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- -- DROP POLICY IF EXISTS "Parents can manage their device groups" ON public.device_groups;
-- -- CREATE POLICY "Parents can manage their device groups" ON public.device_groups
--   FOR ALL USING (parent_id = (SELECT auth.uid()));

-- ─── 10. USAGE LOGS & AUDIT LOG ──────────────────────────────────────────────
-- DROP POLICY IF EXISTS "Org members can view org usage logs" ON public.usage_logs;
-- CREATE POLICY "Org members can view org usage logs" ON public.usage_logs
--   FOR SELECT USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid())
--     )
--   );

-- DROP POLICY IF EXISTS "Parents can view their usage logs" ON public.usage_logs;
-- CREATE POLICY "Parents can view their usage logs" ON public.usage_logs
--   FOR SELECT USING (
--     device_id IN (
--       SELECT d.id FROM public.devices d
--       WHERE d.owner_id = (SELECT auth.uid())
--     )
--   );

-- DROP POLICY IF EXISTS "Org members can view org audit_log" ON public.audit_log;
-- CREATE POLICY "Org members can view org audit_log" ON public.audit_log
--   FOR SELECT USING (
--     user_id IN (
--       SELECT om.user_id FROM public.organization_members om
--       WHERE om.organization_id IN (
--         SELECT om2.organization_id FROM public.organization_members om2
--         WHERE om2.user_id = (SELECT auth.uid())
--       )
--     )
--   );

-- DROP POLICY IF EXISTS "Users can view own audit_log" ON public.audit_log;
-- CREATE POLICY "Users can view own audit_log" ON public.audit_log
--   FOR SELECT USING (user_id = (SELECT auth.uid()));

-- ─── 11. INVITATIONS ─────────────────────────────────────────────────────────
-- -- DROP POLICY IF EXISTS "Org admins can manage invitations" ON public.invitations;
-- -- CREATE POLICY "Org admins can manage invitations" ON public.invitations
--   FOR ALL USING (
--     organization_id IN (
--       SELECT organization_id FROM public.organization_members
--       WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
--     )
--   );

-- DROP POLICY IF EXISTS "Users can view invitations sent to them" ON public.invitations;
-- CREATE POLICY "Users can view invitations sent to them" ON public.invitations
--   FOR SELECT USING (
--     email = (SELECT email FROM auth.users WHERE id = (SELECT auth.uid()))
--   );

-- ─── 12. SUBSCRIPTIONS, RELAY, CURFEW & XP ──────────────────────────────────
-- DROP POLICY IF EXISTS "subscriptions_select_own" ON public.subscriptions;
-- CREATE POLICY "subscriptions_select_own" ON public.subscriptions
--   FOR SELECT USING (user_id = (SELECT auth.uid()) OR user_id = (current_setting('app.user_id'::text, true))::uuid);

-- DROP POLICY IF EXISTS "relay_sessions_select_own" ON public.relay_sessions;
-- CREATE POLICY "relay_sessions_select_own" ON public.relay_sessions
--   FOR SELECT USING (owner_user_id = (SELECT auth.uid()) OR owner_user_id = (current_setting('app.user_id'::text, true))::uuid);

-- -- DROP POLICY IF EXISTS "curfew_configs_owner_all" ON public.curfew_configs;
-- -- CREATE POLICY "curfew_configs_owner_all" ON public.curfew_configs
--   FOR ALL USING (user_id = (SELECT auth.uid()) OR user_id = (current_setting('app.user_id'::text, true))::uuid);

-- DROP POLICY IF EXISTS "xp_transactions_select_own" ON public.xp_transactions;
-- CREATE POLICY "xp_transactions_select_own" ON public.xp_transactions
--   FOR SELECT USING (user_id = (SELECT auth.uid()) OR user_id = (current_setting('app.user_id'::text, true))::uuid);

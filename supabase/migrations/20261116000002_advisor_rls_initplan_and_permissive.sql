-- Supabase Database Advisor remediation (2026-11-15)
-- 1) auth_rls_initplan: envuelve auth.uid()/auth.role()/auth.jwt()/current_setting() en (select ...)
-- 2) multiple_permissive_policies: fusiona policies permisivas duplicadas por (tabla, roles, comando)
-- Semantica preservada: las policies permisivas se combinan con OR, igual que las evaluaba Postgres.

DROP POLICY IF EXISTS "service_role_only_decisiones" ON "intelligence"."decisiones_historicas";
CREATE POLICY "service_role_only_decisiones" ON "intelligence"."decisiones_historicas" FOR ALL TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "service_role_only_fuentes" ON "intelligence"."fuentes_feeds";
CREATE POLICY "service_role_only_fuentes" ON "intelligence"."fuentes_feeds" FOR ALL TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "service_role_only_insights" ON "intelligence"."insights";
CREATE POLICY "service_role_only_insights" ON "intelligence"."insights" FOR ALL TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "service_role_only_reportes" ON "intelligence"."reportes_decision";
CREATE POLICY "service_role_only_reportes" ON "intelligence"."reportes_decision" FOR ALL TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "service_role_only_validaciones" ON "intelligence"."validaciones_cruzadas";
CREATE POLICY "service_role_only_validaciones" ON "intelligence"."validaciones_cruzadas" FOR ALL TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "service_role_all_members" ON "public"."account_members";
DROP POLICY IF EXISTS "admins_delete_members" ON "public"."account_members";
DROP POLICY IF EXISTS "admins_add_members" ON "public"."account_members";
DROP POLICY IF EXISTS "users_view_account_members" ON "public"."account_members";
DROP POLICY IF EXISTS "admins_update_members" ON "public"."account_members";
CREATE POLICY "rls_public_select" ON "public"."account_members" FOR SELECT TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((account_id IN ( SELECT account_members_1.account_id
   FROM account_members account_members_1
  WHERE ((account_members_1.user_id = (select auth.uid())) AND (account_members_1.status = 'active'::text)))) OR (account_id IN ( SELECT accounts.id
   FROM accounts
  WHERE (accounts.owner_id = (select auth.uid())))))));
CREATE POLICY "rls_public_insert" ON "public"."account_members" FOR INSERT TO "public" WITH CHECK (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((account_id IN ( SELECT accounts.id
   FROM accounts
  WHERE (accounts.owner_id = (select auth.uid())))) OR (account_id IN ( SELECT account_members_1.account_id
   FROM account_members account_members_1
  WHERE ((account_members_1.user_id = (select auth.uid())) AND (account_members_1.member_role = ANY (ARRAY['owner'::text, 'admin'::text, 'parent'::text, 'manager'::text, 'teacher'::text])) AND (account_members_1.status = 'active'::text)))))));
CREATE POLICY "rls_public_update" ON "public"."account_members" FOR UPDATE TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((account_id IN ( SELECT accounts.id
   FROM accounts
  WHERE (accounts.owner_id = (select auth.uid())))) OR (account_id IN ( SELECT account_members_1.account_id
   FROM account_members account_members_1
  WHERE ((account_members_1.user_id = (select auth.uid())) AND (account_members_1.member_role = ANY (ARRAY['owner'::text, 'admin'::text, 'parent'::text, 'manager'::text, 'teacher'::text])) AND (account_members_1.status = 'active'::text))))))) WITH CHECK (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((account_id IN ( SELECT accounts.id
   FROM accounts
  WHERE (accounts.owner_id = (select auth.uid())))) OR (account_id IN ( SELECT account_members_1.account_id
   FROM account_members account_members_1
  WHERE ((account_members_1.user_id = (select auth.uid())) AND (account_members_1.member_role = ANY (ARRAY['owner'::text, 'admin'::text, 'parent'::text, 'manager'::text, 'teacher'::text])) AND (account_members_1.status = 'active'::text)))))));
CREATE POLICY "rls_public_delete" ON "public"."account_members" FOR DELETE TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((account_id IN ( SELECT accounts.id
   FROM accounts
  WHERE (accounts.owner_id = (select auth.uid())))) OR (account_id IN ( SELECT account_members_1.account_id
   FROM account_members account_members_1
  WHERE ((account_members_1.user_id = (select auth.uid())) AND (account_members_1.member_role = ANY (ARRAY['owner'::text, 'admin'::text, 'parent'::text, 'manager'::text, 'teacher'::text])) AND (account_members_1.status = 'active'::text)))))));
DROP POLICY IF EXISTS "service_role_all_accounts" ON "public"."accounts";
DROP POLICY IF EXISTS "owners_delete_accounts" ON "public"."accounts";
DROP POLICY IF EXISTS "users_create_accounts" ON "public"."accounts";
DROP POLICY IF EXISTS "users_view_own_accounts" ON "public"."accounts";
DROP POLICY IF EXISTS "owners_update_accounts" ON "public"."accounts";
CREATE POLICY "rls_public_select" ON "public"."accounts" FOR SELECT TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((owner_id = (select auth.uid())) OR (id IN ( SELECT account_members.account_id
   FROM account_members
  WHERE ((account_members.user_id = (select auth.uid())) AND (account_members.status = 'active'::text)))))));
CREATE POLICY "rls_public_insert" ON "public"."accounts" FOR INSERT TO "public" WITH CHECK (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR ((owner_id = (select auth.uid()))));
CREATE POLICY "rls_public_update" ON "public"."accounts" FOR UPDATE TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR ((owner_id = (select auth.uid())))) WITH CHECK (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR ((owner_id = (select auth.uid()))));
CREATE POLICY "rls_public_delete" ON "public"."accounts" FOR DELETE TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR ((owner_id = (select auth.uid()))));
DROP POLICY IF EXISTS "Service role full access activity_logs" ON "public"."activity_logs";
CREATE POLICY "Service role full access activity_logs" ON "public"."activity_logs" FOR ALL TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "own_adaptive_jobs" ON "public"."adaptive_video_jobs";
CREATE POLICY "own_adaptive_jobs" ON "public"."adaptive_video_jobs" FOR ALL TO "public" USING (((user_id = ((select auth.uid()))::text) OR (user_id IS NULL) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Service role can manage all API keys" ON "public"."api_keys";
DROP POLICY IF EXISTS "Organizations can delete their own API keys" ON "public"."api_keys";
DROP POLICY IF EXISTS "Organizations can create their own API keys" ON "public"."api_keys";
DROP POLICY IF EXISTS "Organizations can view their own API keys" ON "public"."api_keys";
DROP POLICY IF EXISTS "Organizations can update their own API keys" ON "public"."api_keys";
CREATE POLICY "rls_public_select" ON "public"."api_keys" FOR SELECT TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR ((organization_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))));
CREATE POLICY "rls_public_insert" ON "public"."api_keys" FOR INSERT TO "public" WITH CHECK ((((select auth.role()) = 'service_role'::text)) OR ((organization_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))));
CREATE POLICY "rls_public_update" ON "public"."api_keys" FOR UPDATE TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR ((organization_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))))) WITH CHECK ((((select auth.role()) = 'service_role'::text)) OR ((organization_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))));
CREATE POLICY "rls_public_delete" ON "public"."api_keys" FOR DELETE TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR ((organization_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))));
DROP POLICY IF EXISTS "Users can view own audit events" ON "public"."audit_events";
CREATE POLICY "Users can view own audit events" ON "public"."audit_events" FOR SELECT TO "public" USING ((((select auth.uid()) = actor_id) OR (resource_id IN ( SELECT prediction_markets.id
   FROM prediction_markets
  WHERE true))));
DROP POLICY IF EXISTS "owner_can_view_own_device_audit_log" ON "public"."audit_log";
CREATE POLICY "owner_can_view_own_device_audit_log" ON "public"."audit_log" FOR SELECT TO "authenticated" USING ((device_id IN ( SELECT devices_unified.id
   FROM devices_unified
  WHERE (devices_unified.owner_id = (select auth.uid())))));
DROP POLICY IF EXISTS "billing_ledger_insert_service_role_only" ON "public"."billing_ledger";
CREATE POLICY "billing_ledger_insert_service_role_only" ON "public"."billing_ledger" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "billing_ledger_select_admin_only" ON "public"."billing_ledger";
CREATE POLICY "billing_ledger_select_admin_only" ON "public"."billing_ledger" FOR SELECT TO "public" USING ((((select auth.role()) = 'service_role'::text) OR is_admin()));
DROP POLICY IF EXISTS "billing_provider_events_select_admin_only" ON "public"."billing_provider_events";
CREATE POLICY "billing_provider_events_select_admin_only" ON "public"."billing_provider_events" FOR SELECT TO "authenticated" USING (((( SELECT (select auth.jwt()) AS jwt) ->> 'role'::text) = 'admin'::text));
DROP POLICY IF EXISTS "bye_token_pricing_insert_service_role" ON "public"."bye_token_pricing";
CREATE POLICY "bye_token_pricing_insert_service_role" ON "public"."bye_token_pricing" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "bye_token_pricing_select_service_role_or_admin" ON "public"."bye_token_pricing";
CREATE POLICY "bye_token_pricing_select_service_role_or_admin" ON "public"."bye_token_pricing" FOR SELECT TO "public" USING ((((select auth.role()) = 'service_role'::text) OR (((select auth.jwt()) ->> 'role'::text) = 'admin'::text)));
DROP POLICY IF EXISTS "bye_token_revenue_no_delete" ON "public"."bye_token_revenue";
DROP POLICY IF EXISTS "bye_token_revenue_insert_service_role" ON "public"."bye_token_revenue";
DROP POLICY IF EXISTS "bye_token_revenue_select_own" ON "public"."bye_token_revenue";
DROP POLICY IF EXISTS "bye_token_revenue_select_service_role_or_admin" ON "public"."bye_token_revenue";
DROP POLICY IF EXISTS "bye_token_revenue_no_update" ON "public"."bye_token_revenue";
CREATE POLICY "rls_public_select" ON "public"."bye_token_revenue" FOR SELECT TO "public" USING ((((select auth.uid()) = user_id)) OR ((((select auth.role()) = 'service_role'::text) OR (((select auth.jwt()) ->> 'role'::text) = 'admin'::text))));
CREATE POLICY "rls_public_insert" ON "public"."bye_token_revenue" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
CREATE POLICY "rls_public_update" ON "public"."bye_token_revenue" FOR UPDATE TO "public" USING (false) WITH CHECK (false);
CREATE POLICY "rls_public_delete" ON "public"."bye_token_revenue" FOR DELETE TO "public" USING (false);
DROP POLICY IF EXISTS "bye_token_transactions_insert_service_role" ON "public"."bye_token_transactions";
CREATE POLICY "bye_token_transactions_insert_service_role" ON "public"."bye_token_transactions" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "bye_token_transactions_select_own" ON "public"."bye_token_transactions";
CREATE POLICY "bye_token_transactions_select_own" ON "public"."bye_token_transactions" FOR SELECT TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Service role can manage carbon ledger" ON "public"."carbon_ledger";
DROP POLICY IF EXISTS "Users can view own carbon ledger" ON "public"."carbon_ledger";
CREATE POLICY "rls_public_select" ON "public"."carbon_ledger" FOR SELECT TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR ((organization_id IN ( SELECT organizations.id
   FROM organizations
  WHERE (organizations.owner_id = (select auth.uid()))))));
CREATE POLICY "rls_public_insert" ON "public"."carbon_ledger" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
CREATE POLICY "rls_public_update" ON "public"."carbon_ledger" FOR UPDATE TO "public" USING (((select auth.role()) = 'service_role'::text)) WITH CHECK (((select auth.role()) = 'service_role'::text));
CREATE POLICY "rls_public_delete" ON "public"."carbon_ledger" FOR DELETE TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "seller_modify_listings" ON "public"."carbon_listings";
DROP POLICY IF EXISTS "public_read_listings" ON "public"."carbon_listings";
CREATE POLICY "rls_public_select" ON "public"."carbon_listings" FOR SELECT TO "public" USING ((((seller_id = ((select auth.uid()))::text) OR ((select auth.role()) = 'service_role'::text))) OR (true));
CREATE POLICY "rls_public_insert" ON "public"."carbon_listings" FOR INSERT TO "public" WITH CHECK (((seller_id = ((select auth.uid()))::text) OR ((select auth.role()) = 'service_role'::text)));
CREATE POLICY "rls_public_update" ON "public"."carbon_listings" FOR UPDATE TO "public" USING (((seller_id = ((select auth.uid()))::text) OR ((select auth.role()) = 'service_role'::text))) WITH CHECK (((seller_id = ((select auth.uid()))::text) OR ((select auth.role()) = 'service_role'::text)));
CREATE POLICY "rls_public_delete" ON "public"."carbon_listings" FOR DELETE TO "public" USING (((seller_id = ((select auth.uid()))::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Service role full access carbon_logs" ON "public"."carbon_logs";
DROP POLICY IF EXISTS "Users can view own carbon logs" ON "public"."carbon_logs";
CREATE POLICY "rls_public_all" ON "public"."carbon_logs" FOR ALL TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR ((user_id = (select auth.uid())))) WITH CHECK ((((select auth.role()) = 'service_role'::text)) OR ((user_id = (select auth.uid()))));
DROP POLICY IF EXISTS "buyer_own_orders" ON "public"."carbon_orders";
CREATE POLICY "buyer_own_orders" ON "public"."carbon_orders" FOR ALL TO "public" USING (((buyer_id = ((select auth.uid()))::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Parents can manage their children" ON "public"."children";
CREATE POLICY "Parents can manage their children" ON "public"."children" FOR ALL TO "public" USING ((parent_id = (select auth.uid()))) WITH CHECK ((parent_id = (select auth.uid())));
DROP POLICY IF EXISTS "Enable write for service role" ON "public"."coherence_metrics";
CREATE POLICY "Enable write for service role" ON "public"."coherence_metrics" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON "public"."coherence_metrics";
CREATE POLICY "Enable read access for authenticated users" ON "public"."coherence_metrics" FOR SELECT TO "public" USING ((((select auth.role()) = 'authenticated'::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Users can view own consents" ON "public"."consents";
CREATE POLICY "Users can view own consents" ON "public"."consents" FOR ALL TO "public" USING ((user_id = (select auth.uid())));
DROP POLICY IF EXISTS "service_role_all" ON "public"."consulting_projects";
DROP POLICY IF EXISTS "admins_read_all" ON "public"."consulting_projects";
DROP POLICY IF EXISTS "users_read_own" ON "public"."consulting_projects";
CREATE POLICY "rls_service_role_all" ON "public"."consulting_projects" FOR ALL TO "service_role" USING (true) WITH CHECK (true);
CREATE POLICY "rls_authenticated_select" ON "public"."consulting_projects" FOR SELECT TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM user_roles
  WHERE ((user_roles.user_id = (select auth.uid())) AND (user_roles.role = 'admin'::text))))) OR (((select auth.uid()) = customer_id)));
DROP POLICY IF EXISTS "Enable write for service role" ON "public"."cross_agent_insights";
CREATE POLICY "Enable write for service role" ON "public"."cross_agent_insights" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON "public"."cross_agent_insights";
CREATE POLICY "Enable read access for authenticated users" ON "public"."cross_agent_insights" FOR SELECT TO "public" USING ((((select auth.role()) = 'authenticated'::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Enable write for service role" ON "public"."cross_validations";
CREATE POLICY "Enable write for service role" ON "public"."cross_validations" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON "public"."cross_validations";
CREATE POLICY "Enable read access for authenticated users" ON "public"."cross_validations" FOR SELECT TO "public" USING ((((select auth.role()) = 'authenticated'::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Users can manage their own curfew configs" ON "public"."curfew_configs";
CREATE POLICY "Users can manage their own curfew configs" ON "public"."curfew_configs" FOR ALL TO "public" USING ((user_id = (select auth.uid()))) WITH CHECK ((user_id = (select auth.uid())));
DROP POLICY IF EXISTS "data_access_audit_insert_own_org" ON "public"."data_access_audit";
CREATE POLICY "data_access_audit_insert_own_org" ON "public"."data_access_audit" FOR INSERT TO "public" WITH CHECK ((requester_org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))));
DROP POLICY IF EXISTS "data_access_audit_select_own_org" ON "public"."data_access_audit";
CREATE POLICY "data_access_audit_select_own_org" ON "public"."data_access_audit" FOR SELECT TO "public" USING ((requester_org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))));
DROP POLICY IF EXISTS "service_role_all" ON "public"."data_analytics_subscriptions";
DROP POLICY IF EXISTS "admins_read_all" ON "public"."data_analytics_subscriptions";
DROP POLICY IF EXISTS "users_read_own" ON "public"."data_analytics_subscriptions";
CREATE POLICY "rls_service_role_all" ON "public"."data_analytics_subscriptions" FOR ALL TO "service_role" USING (true) WITH CHECK (true);
CREATE POLICY "rls_authenticated_select" ON "public"."data_analytics_subscriptions" FOR SELECT TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM user_roles
  WHERE ((user_roles.user_id = (select auth.uid())) AND (user_roles.role = 'admin'::text))))) OR (((select auth.uid()) = customer_id)));
DROP POLICY IF EXISTS "data_consent_records_insert_service_role" ON "public"."data_consent_records";
CREATE POLICY "data_consent_records_insert_service_role" ON "public"."data_consent_records" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "data_consent_records_select_own" ON "public"."data_consent_records";
CREATE POLICY "data_consent_records_select_own" ON "public"."data_consent_records" FOR SELECT TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "data_consent_records_update_service_role" ON "public"."data_consent_records";
CREATE POLICY "data_consent_records_update_service_role" ON "public"."data_consent_records" FOR UPDATE TO "public" USING (((select auth.role()) = 'service_role'::text)) WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "data_contracts_delete_own_org" ON "public"."data_contracts";
CREATE POLICY "data_contracts_delete_own_org" ON "public"."data_contracts" FOR DELETE TO "public" USING ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))));
DROP POLICY IF EXISTS "data_contracts_insert_own_org" ON "public"."data_contracts";
CREATE POLICY "data_contracts_insert_own_org" ON "public"."data_contracts" FOR INSERT TO "public" WITH CHECK ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))));
DROP POLICY IF EXISTS "data_contracts_select_own_org" ON "public"."data_contracts";
CREATE POLICY "data_contracts_select_own_org" ON "public"."data_contracts" FOR SELECT TO "public" USING ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))));
DROP POLICY IF EXISTS "data_contracts_update_own_org" ON "public"."data_contracts";
CREATE POLICY "data_contracts_update_own_org" ON "public"."data_contracts" FOR UPDATE TO "public" USING ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))));
DROP POLICY IF EXISTS "Service role full access data_retention_jobs" ON "public"."data_retention_jobs";
CREATE POLICY "Service role full access data_retention_jobs" ON "public"."data_retention_jobs" FOR ALL TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Service role can manage deletion requests" ON "public"."deletion_requests";
DROP POLICY IF EXISTS "Service role can view all deletion requests" ON "public"."deletion_requests";
DROP POLICY IF EXISTS "Users can view their own deletion requests" ON "public"."deletion_requests";
CREATE POLICY "rls_public_select" ON "public"."deletion_requests" FOR SELECT TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR (((select auth.role()) = 'service_role'::text)) OR (((select auth.uid()) = user_id)));
CREATE POLICY "rls_public_insert" ON "public"."deletion_requests" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
CREATE POLICY "rls_public_update" ON "public"."deletion_requests" FOR UPDATE TO "public" USING (((select auth.role()) = 'service_role'::text)) WITH CHECK (((select auth.role()) = 'service_role'::text));
CREATE POLICY "rls_public_delete" ON "public"."deletion_requests" FOR DELETE TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "owner_can_insert_device_commands" ON "public"."device_commands";
CREATE POLICY "owner_can_insert_device_commands" ON "public"."device_commands" FOR INSERT TO "authenticated" WITH CHECK ((((select auth.uid()) = user_id) AND (device_id IN ( SELECT devices_unified.id
   FROM devices_unified
  WHERE (devices_unified.owner_id = (select auth.uid()))))));
DROP POLICY IF EXISTS "owner_can_view_own_device_commands" ON "public"."device_commands";
CREATE POLICY "owner_can_view_own_device_commands" ON "public"."device_commands" FOR SELECT TO "authenticated" USING ((device_id IN ( SELECT devices_unified.id
   FROM devices_unified
  WHERE (devices_unified.owner_id = (select auth.uid())))));
DROP POLICY IF EXISTS "Service role has full access to device_telemetry" ON "public"."device_telemetry";
DROP POLICY IF EXISTS "Users can insert telemetry for their own devices" ON "public"."device_telemetry";
DROP POLICY IF EXISTS "Users can view their own device telemetry" ON "public"."device_telemetry";
CREATE POLICY "rls_public_select" ON "public"."device_telemetry" FOR SELECT TO "public" USING ((((((select current_setting('request.jwt.claims'::text, true)))::json ->> 'role'::text) = 'service_role'::text)) OR (((select auth.uid()) = user_id)));
CREATE POLICY "rls_public_insert" ON "public"."device_telemetry" FOR INSERT TO "public" WITH CHECK ((((((select current_setting('request.jwt.claims'::text, true)))::json ->> 'role'::text) = 'service_role'::text)) OR (((select auth.uid()) = user_id)));
CREATE POLICY "rls_public_update" ON "public"."device_telemetry" FOR UPDATE TO "public" USING (((((select current_setting('request.jwt.claims'::text, true)))::json ->> 'role'::text) = 'service_role'::text)) WITH CHECK (((((select current_setting('request.jwt.claims'::text, true)))::json ->> 'role'::text) = 'service_role'::text));
CREATE POLICY "rls_public_delete" ON "public"."device_telemetry" FOR DELETE TO "public" USING (((((select current_setting('request.jwt.claims'::text, true)))::json ->> 'role'::text) = 'service_role'::text));
DROP POLICY IF EXISTS "service_role_full_access" ON "public"."device_unlock_tokens";
DROP POLICY IF EXISTS "service_role_full_access_unlock_tokens" ON "public"."device_unlock_tokens";
DROP POLICY IF EXISTS "owner_can_view_own_device_tokens" ON "public"."device_unlock_tokens";
DROP POLICY IF EXISTS "owner_can_view_own_device_unlock_tokens" ON "public"."device_unlock_tokens";
CREATE POLICY "rls_service_role_all" ON "public"."device_unlock_tokens" FOR ALL TO "service_role" USING ((true) OR (true)) WITH CHECK ((true) OR (true));
CREATE POLICY "rls_authenticated_select" ON "public"."device_unlock_tokens" FOR SELECT TO "authenticated" USING (((device_id IN ( SELECT devices_unified.id
   FROM devices_unified
  WHERE (devices_unified.owner_id = (select auth.uid()))))) OR ((device_id IN ( SELECT devices_unified.id
   FROM devices_unified
  WHERE (devices_unified.owner_id = (select auth.uid()))))));
DROP POLICY IF EXISTS "service_role_all_devices" ON "public"."devices_unified";
DROP POLICY IF EXISTS "users_delete_own_devices" ON "public"."devices_unified";
DROP POLICY IF EXISTS "users_insert_own_devices" ON "public"."devices_unified";
DROP POLICY IF EXISTS "users_select_own_devices" ON "public"."devices_unified";
DROP POLICY IF EXISTS "users_update_own_devices" ON "public"."devices_unified";
CREATE POLICY "rls_public_select" ON "public"."devices_unified" FOR SELECT TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((select auth.uid()) = owner_id)));
CREATE POLICY "rls_public_insert" ON "public"."devices_unified" FOR INSERT TO "public" WITH CHECK (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((select auth.uid()) = owner_id)));
CREATE POLICY "rls_public_update" ON "public"."devices_unified" FOR UPDATE TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((select auth.uid()) = owner_id))) WITH CHECK (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((select auth.uid()) = owner_id)));
CREATE POLICY "rls_public_delete" ON "public"."devices_unified" FOR DELETE TO "public" USING (((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text)) OR (((select auth.uid()) = owner_id)));
DROP POLICY IF EXISTS "Users can view own error patterns" ON "public"."error_patterns";
CREATE POLICY "Users can view own error patterns" ON "public"."error_patterns" FOR SELECT TO "public" USING (((select auth.uid()) = created_by));
DROP POLICY IF EXISTS "Org members can view esg certificates" ON "public"."esg_certificates";
CREATE POLICY "Org members can view esg certificates" ON "public"."esg_certificates" FOR ALL TO "public" USING ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid())))));
DROP POLICY IF EXISTS "service_role_all" ON "public"."esg_certifications";
DROP POLICY IF EXISTS "admins_read_all" ON "public"."esg_certifications";
DROP POLICY IF EXISTS "users_read_own" ON "public"."esg_certifications";
CREATE POLICY "rls_service_role_all" ON "public"."esg_certifications" FOR ALL TO "service_role" USING (true) WITH CHECK (true);
CREATE POLICY "rls_authenticated_select" ON "public"."esg_certifications" FOR SELECT TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM user_roles
  WHERE ((user_roles.user_id = (select auth.uid())) AND (user_roles.role = 'admin'::text))))) OR (((select auth.uid()) = customer_id)));
DROP POLICY IF EXISTS "Org members can view esg reports" ON "public"."esg_reports";
DROP POLICY IF EXISTS "Owners and admins can insert ESG reports" ON "public"."esg_reports";
DROP POLICY IF EXISTS "Members can view ESG reports" ON "public"."esg_reports";
CREATE POLICY "rls_public_select" ON "public"."esg_reports" FOR SELECT TO "public" USING (((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid()))))) OR ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid()))))));
CREATE POLICY "rls_public_insert" ON "public"."esg_reports" FOR INSERT TO "public" WITH CHECK (((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid()))))) OR ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))));
CREATE POLICY "rls_public_update" ON "public"."esg_reports" FOR UPDATE TO "public" USING ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid()))))) WITH CHECK ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid())))));
CREATE POLICY "rls_public_delete" ON "public"."esg_reports" FOR DELETE TO "public" USING ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid())))));
DROP POLICY IF EXISTS "family_challenges_member_read" ON "public"."family_challenges";
CREATE POLICY "family_challenges_member_read" ON "public"."family_challenges" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM account_members am
  WHERE ((am.account_id = family_challenges.account_id) AND (am.user_id = (select auth.uid())) AND (am.status = 'active'::text)))));
DROP POLICY IF EXISTS "Users can only delete their own apps" ON "public"."generated_apps";
CREATE POLICY "Users can only delete their own apps" ON "public"."generated_apps" FOR DELETE TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can only create their own apps" ON "public"."generated_apps";
CREATE POLICY "Users can only create their own apps" ON "public"."generated_apps" FOR INSERT TO "public" WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can only view their own generated apps" ON "public"."generated_apps";
CREATE POLICY "Users can only view their own generated apps" ON "public"."generated_apps" FOR SELECT TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can only update their own apps" ON "public"."generated_apps";
CREATE POLICY "Users can only update their own apps" ON "public"."generated_apps" FOR UPDATE TO "public" USING (((select auth.uid()) = user_id)) WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can delete their own generated images" ON "public"."generated_images";
CREATE POLICY "Users can delete their own generated images" ON "public"."generated_images" FOR DELETE TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can insert their own generated images" ON "public"."generated_images";
CREATE POLICY "Users can insert their own generated images" ON "public"."generated_images" FOR INSERT TO "public" WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can view their own generated images" ON "public"."generated_images";
CREATE POLICY "Users can view their own generated images" ON "public"."generated_images" FOR SELECT TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can update their own generated images" ON "public"."generated_images";
CREATE POLICY "Users can update their own generated images" ON "public"."generated_images" FOR UPDATE TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "service_role_all" ON "public"."invoices";
DROP POLICY IF EXISTS "admins_read_all" ON "public"."invoices";
DROP POLICY IF EXISTS "users_read_own" ON "public"."invoices";
CREATE POLICY "rls_service_role_all" ON "public"."invoices" FOR ALL TO "service_role" USING (true) WITH CHECK (true);
CREATE POLICY "rls_authenticated_select" ON "public"."invoices" FOR SELECT TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM user_roles
  WHERE ((user_roles.user_id = (select auth.uid())) AND (user_roles.role = 'admin'::text))))) OR (((select auth.uid()) = customer_id)));
DROP POLICY IF EXISTS "Users can view own feedback" ON "public"."learning_feedback";
CREATE POLICY "Users can view own feedback" ON "public"."learning_feedback" FOR SELECT TO "public" USING ((error_pattern_id IN ( SELECT error_patterns.id
   FROM error_patterns
  WHERE (error_patterns.created_by = (select auth.uid())))));
DROP POLICY IF EXISTS "Users can place bets" ON "public"."market_bets";
CREATE POLICY "Users can place bets" ON "public"."market_bets" FOR INSERT TO "public" WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can view own bets" ON "public"."market_bets";
CREATE POLICY "Users can view own bets" ON "public"."market_bets" FOR SELECT TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can insert own campaigns" ON "public"."marketing_campaigns";
CREATE POLICY "Users can insert own campaigns" ON "public"."marketing_campaigns" FOR INSERT TO "authenticated" WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can view own campaigns" ON "public"."marketing_campaigns";
CREATE POLICY "Users can view own campaigns" ON "public"."marketing_campaigns" FOR SELECT TO "authenticated" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can update own campaigns" ON "public"."marketing_campaigns";
CREATE POLICY "Users can update own campaigns" ON "public"."marketing_campaigns" FOR UPDATE TO "authenticated" USING (((select auth.uid()) = user_id)) WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can insert posts for own campaigns" ON "public"."marketing_posts";
CREATE POLICY "Users can insert posts for own campaigns" ON "public"."marketing_posts" FOR INSERT TO "authenticated" WITH CHECK ((campaign_id IN ( SELECT marketing_campaigns.id
   FROM marketing_campaigns
  WHERE (marketing_campaigns.user_id = (select auth.uid())))));
DROP POLICY IF EXISTS "Users can view own campaign posts" ON "public"."marketing_posts";
CREATE POLICY "Users can view own campaign posts" ON "public"."marketing_posts" FOR SELECT TO "authenticated" USING ((campaign_id IN ( SELECT marketing_campaigns.id
   FROM marketing_campaigns
  WHERE (marketing_campaigns.user_id = (select auth.uid())))));
DROP POLICY IF EXISTS "Users can update posts for own campaigns" ON "public"."marketing_posts";
CREATE POLICY "Users can update posts for own campaigns" ON "public"."marketing_posts" FOR UPDATE TO "authenticated" USING ((campaign_id IN ( SELECT marketing_campaigns.id
   FROM marketing_campaigns
  WHERE (marketing_campaigns.user_id = (select auth.uid()))))) WITH CHECK ((campaign_id IN ( SELECT marketing_campaigns.id
   FROM marketing_campaigns
  WHERE (marketing_campaigns.user_id = (select auth.uid())))));
DROP POLICY IF EXISTS "Users can insert own queue items" ON "public"."marketing_queue";
CREATE POLICY "Users can insert own queue items" ON "public"."marketing_queue" FOR INSERT TO "authenticated" WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can view own queue items" ON "public"."marketing_queue";
CREATE POLICY "Users can view own queue items" ON "public"."marketing_queue" FOR SELECT TO "authenticated" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can update own queue items" ON "public"."marketing_queue";
CREATE POLICY "Users can update own queue items" ON "public"."marketing_queue" FOR UPDATE TO "authenticated" USING (((select auth.uid()) = user_id)) WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "nft_achievements_insert_service_role" ON "public"."nft_achievements";
CREATE POLICY "nft_achievements_insert_service_role" ON "public"."nft_achievements" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "nft_achievements_select_own" ON "public"."nft_achievements";
CREATE POLICY "nft_achievements_select_own" ON "public"."nft_achievements" FOR SELECT TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "nft_achievements_update_own" ON "public"."nft_achievements";
CREATE POLICY "nft_achievements_update_own" ON "public"."nft_achievements" FOR UPDATE TO "public" USING (((select auth.uid()) = user_id)) WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can manage own notification preferences" ON "public"."notification_preferences";
CREATE POLICY "Users can manage own notification preferences" ON "public"."notification_preferences" FOR ALL TO "public" USING ((user_id = (select auth.uid()))) WITH CHECK ((user_id = (select auth.uid())));
DROP POLICY IF EXISTS "Users can view own notifications" ON "public"."notifications";
CREATE POLICY "Users can view own notifications" ON "public"."notifications" FOR ALL TO "public" USING ((user_id = (select auth.uid())));
DROP POLICY IF EXISTS "Members can view org memberships" ON "public"."organization_members";
DROP POLICY IF EXISTS "Owners and admins can remove members" ON "public"."organization_members";
DROP POLICY IF EXISTS "Owners and admins can invite members" ON "public"."organization_members";
DROP POLICY IF EXISTS "Owners and admins can view all members" ON "public"."organization_members";
DROP POLICY IF EXISTS "Users can view their own memberships" ON "public"."organization_members";
DROP POLICY IF EXISTS "Owners and admins can update member roles" ON "public"."organization_members";
CREATE POLICY "rls_public_select" ON "public"."organization_members" FOR SELECT TO "public" USING (((user_id = (select auth.uid()))) OR ((org_id IN ( SELECT organization_members_1.org_id
   FROM organization_members organization_members_1
  WHERE ((organization_members_1.user_id = (select auth.uid())) AND (organization_members_1.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))) OR ((user_id = (select auth.uid()))));
CREATE POLICY "rls_public_insert" ON "public"."organization_members" FOR INSERT TO "public" WITH CHECK (((user_id = (select auth.uid()))) OR ((org_id IN ( SELECT organization_members_1.org_id
   FROM organization_members organization_members_1
  WHERE ((organization_members_1.user_id = (select auth.uid())) AND (organization_members_1.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))));
CREATE POLICY "rls_public_update" ON "public"."organization_members" FOR UPDATE TO "public" USING (((user_id = (select auth.uid()))) OR ((org_id IN ( SELECT organization_members_1.org_id
   FROM organization_members organization_members_1
  WHERE ((organization_members_1.user_id = (select auth.uid())) AND (organization_members_1.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))))) WITH CHECK (((user_id = (select auth.uid()))) OR ((org_id IN ( SELECT organization_members_1.org_id
   FROM organization_members organization_members_1
  WHERE ((organization_members_1.user_id = (select auth.uid())) AND (organization_members_1.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))));
CREATE POLICY "rls_public_delete" ON "public"."organization_members" FOR DELETE TO "public" USING (((user_id = (select auth.uid()))) OR ((org_id IN ( SELECT organization_members_1.org_id
   FROM organization_members organization_members_1
  WHERE ((organization_members_1.user_id = (select auth.uid())) AND (organization_members_1.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))));
DROP POLICY IF EXISTS "Owners and admins can insert metrics" ON "public"."organization_metrics";
CREATE POLICY "Owners and admins can insert metrics" ON "public"."organization_metrics" FOR INSERT TO "public" WITH CHECK ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))));
DROP POLICY IF EXISTS "Members can view organization metrics" ON "public"."organization_metrics";
CREATE POLICY "Members can view organization metrics" ON "public"."organization_metrics" FOR SELECT TO "public" USING ((org_id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid())))));
DROP POLICY IF EXISTS "Users can create organizations" ON "public"."organizations";
CREATE POLICY "Users can create organizations" ON "public"."organizations" FOR INSERT TO "public" WITH CHECK (((select auth.uid()) IS NOT NULL));
DROP POLICY IF EXISTS "Users can view organizations they are members of" ON "public"."organizations";
CREATE POLICY "Users can view organizations they are members of" ON "public"."organizations" FOR SELECT TO "public" USING ((id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE (organization_members.user_id = (select auth.uid())))));
DROP POLICY IF EXISTS "Owners and admins can update organizations" ON "public"."organizations";
CREATE POLICY "Owners and admins can update organizations" ON "public"."organizations" FOR UPDATE TO "public" USING ((id IN ( SELECT organization_members.org_id
   FROM organization_members
  WHERE ((organization_members.user_id = (select auth.uid())) AND (organization_members.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))));
DROP POLICY IF EXISTS "service_role_all" ON "public"."performance_based_contracts";
DROP POLICY IF EXISTS "admins_read_all" ON "public"."performance_based_contracts";
DROP POLICY IF EXISTS "users_read_own" ON "public"."performance_based_contracts";
CREATE POLICY "rls_service_role_all" ON "public"."performance_based_contracts" FOR ALL TO "service_role" USING (true) WITH CHECK (true);
CREATE POLICY "rls_authenticated_select" ON "public"."performance_based_contracts" FOR SELECT TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM user_roles
  WHERE ((user_roles.user_id = (select auth.uid())) AND (user_roles.role = 'admin'::text))))) OR (((select auth.uid()) = customer_id)));
DROP POLICY IF EXISTS "service_role_all" ON "public"."performance_measurements";
DROP POLICY IF EXISTS "admins_read_all" ON "public"."performance_measurements";
DROP POLICY IF EXISTS "users_read_own_contract" ON "public"."performance_measurements";
CREATE POLICY "rls_service_role_all" ON "public"."performance_measurements" FOR ALL TO "service_role" USING (true) WITH CHECK (true);
CREATE POLICY "rls_authenticated_select" ON "public"."performance_measurements" FOR SELECT TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM user_roles
  WHERE ((user_roles.user_id = (select auth.uid())) AND (user_roles.role = 'admin'::text))))) OR ((EXISTS ( SELECT 1
   FROM performance_based_contracts
  WHERE ((performance_based_contracts.id = performance_measurements.contract_id) AND (performance_based_contracts.customer_id = (select auth.uid())))))));
DROP POLICY IF EXISTS "Users can delete own platform connections" ON "public"."platform_connections";
CREATE POLICY "Users can delete own platform connections" ON "public"."platform_connections" FOR DELETE TO "authenticated" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can insert own platform connections" ON "public"."platform_connections";
CREATE POLICY "Users can insert own platform connections" ON "public"."platform_connections" FOR INSERT TO "authenticated" WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can view own platform connections" ON "public"."platform_connections";
CREATE POLICY "Users can view own platform connections" ON "public"."platform_connections" FOR SELECT TO "authenticated" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can update own platform connections" ON "public"."platform_connections";
CREATE POLICY "Users can update own platform connections" ON "public"."platform_connections" FOR UPDATE TO "authenticated" USING (((select auth.uid()) = user_id)) WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can view metrics for own posts" ON "public"."platform_metrics";
CREATE POLICY "Users can view metrics for own posts" ON "public"."platform_metrics" FOR SELECT TO "authenticated" USING ((post_id IN ( SELECT mp.id
   FROM (marketing_posts mp
     JOIN marketing_campaigns mc ON ((mc.id = mp.campaign_id)))
  WHERE (mc.user_id = (select auth.uid())))));
DROP POLICY IF EXISTS "Users can view own profile" ON "public"."profiles";
CREATE POLICY "Users can view own profile" ON "public"."profiles" FOR SELECT TO "authenticated" USING (((select auth.uid()) = id));
DROP POLICY IF EXISTS "Users can update own profile" ON "public"."profiles";
CREATE POLICY "Users can update own profile" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (((select auth.uid()) = id));
DROP POLICY IF EXISTS "Users can manage own relay sessions" ON "public"."relay_sessions";
CREATE POLICY "Users can manage own relay sessions" ON "public"."relay_sessions" FOR ALL TO "public" USING ((owner_user_id = (select auth.uid())));
DROP POLICY IF EXISTS "revenue_events_insert_service_role_only" ON "public"."revenue_events";
CREATE POLICY "revenue_events_insert_service_role_only" ON "public"."revenue_events" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "revenue_events_select_admin_only" ON "public"."revenue_events";
CREATE POLICY "revenue_events_select_admin_only" ON "public"."revenue_events" FOR SELECT TO "public" USING ((((select auth.role()) = 'service_role'::text) OR is_admin()));
DROP POLICY IF EXISTS "Users can manage own rules" ON "public"."rules";
CREATE POLICY "Users can manage own rules" ON "public"."rules" FOR ALL TO "public" USING ((owner_id = (select auth.uid()))) WITH CHECK ((owner_id = (select auth.uid())));
DROP POLICY IF EXISTS "staking_positions_delete_own" ON "public"."staking_positions";
CREATE POLICY "staking_positions_delete_own" ON "public"."staking_positions" FOR DELETE TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "staking_positions_insert_own" ON "public"."staking_positions";
CREATE POLICY "staking_positions_insert_own" ON "public"."staking_positions" FOR INSERT TO "public" WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "staking_positions_select_own" ON "public"."staking_positions";
CREATE POLICY "staking_positions_select_own" ON "public"."staking_positions" FOR SELECT TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "staking_positions_update_own" ON "public"."staking_positions";
CREATE POLICY "staking_positions_update_own" ON "public"."staking_positions" FOR UPDATE TO "public" USING (((select auth.uid()) = user_id)) WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "subscription_events_owner_select" ON "public"."subscription_events";
CREATE POLICY "subscription_events_owner_select" ON "public"."subscription_events" FOR SELECT TO "authenticated" USING ((( SELECT (select auth.uid()) AS uid) = user_id));
DROP POLICY IF EXISTS "subscriptions_owner_select" ON "public"."subscriptions";
CREATE POLICY "subscriptions_owner_select" ON "public"."subscriptions" FOR SELECT TO "authenticated" USING ((( SELECT (select auth.uid()) AS uid) = user_id));
DROP POLICY IF EXISTS "Enable write for service role" ON "public"."training_audit_log";
CREATE POLICY "Enable write for service role" ON "public"."training_audit_log" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON "public"."training_audit_log";
CREATE POLICY "Enable read access for authenticated users" ON "public"."training_audit_log" FOR SELECT TO "public" USING ((((select auth.role()) = 'authenticated'::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Enable write for service role" ON "public"."training_feedback";
CREATE POLICY "Enable write for service role" ON "public"."training_feedback" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON "public"."training_feedback";
CREATE POLICY "Enable read access for authenticated users" ON "public"."training_feedback" FOR SELECT TO "public" USING ((((select auth.role()) = 'authenticated'::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Enable write for service role" ON "public"."training_passes";
CREATE POLICY "Enable write for service role" ON "public"."training_passes" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON "public"."training_passes";
CREATE POLICY "Enable read access for authenticated users" ON "public"."training_passes" FOR SELECT TO "public" USING ((((select auth.role()) = 'authenticated'::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Enable write for service role" ON "public"."unknown_unknowns";
CREATE POLICY "Enable write for service role" ON "public"."unknown_unknowns" FOR INSERT TO "public" WITH CHECK (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON "public"."unknown_unknowns";
CREATE POLICY "Enable read access for authenticated users" ON "public"."unknown_unknowns" FOR SELECT TO "public" USING ((((select auth.role()) = 'authenticated'::text) OR ((select auth.role()) = 'service_role'::text)));
DROP POLICY IF EXISTS "Users can insert own profile" ON "public"."user_profiles";
CREATE POLICY "Users can insert own profile" ON "public"."user_profiles" FOR INSERT TO "public" WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can view own profile" ON "public"."user_profiles";
CREATE POLICY "Users can view own profile" ON "public"."user_profiles" FOR SELECT TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can update own profile" ON "public"."user_profiles";
CREATE POLICY "Users can update own profile" ON "public"."user_profiles" FOR UPDATE TO "public" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Service role can insert referral records" ON "public"."user_referrals";
CREATE POLICY "Service role can insert referral records" ON "public"."user_referrals" FOR INSERT TO "public" WITH CHECK ((((select auth.role()) = 'service_role'::text) OR ((select auth.uid()) IS NOT NULL)));
DROP POLICY IF EXISTS "Users can view their own referral records" ON "public"."user_referrals";
CREATE POLICY "Users can view their own referral records" ON "public"."user_referrals" FOR SELECT TO "public" USING ((((select auth.uid()) = referrer_user_id) OR ((select auth.uid()) = referred_user_id)));
DROP POLICY IF EXISTS "Service role can update referral records" ON "public"."user_referrals";
CREATE POLICY "Service role can update referral records" ON "public"."user_referrals" FOR UPDATE TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Users can view own segment profile" ON "public"."user_segment_profiles";
CREATE POLICY "Users can view own segment profile" ON "public"."user_segment_profiles" FOR SELECT TO "authenticated" USING (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Users can update own segment profile" ON "public"."user_segment_profiles";
CREATE POLICY "Users can update own segment profile" ON "public"."user_segment_profiles" FOR UPDATE TO "authenticated" USING (((select auth.uid()) = user_id)) WITH CHECK (((select auth.uid()) = user_id));
DROP POLICY IF EXISTS "Service role can manage VCs" ON "public"."verifiable_credentials";
DROP POLICY IF EXISTS "Users can insert own VCs" ON "public"."verifiable_credentials";
DROP POLICY IF EXISTS "Organizations can view their VCs" ON "public"."verifiable_credentials";
DROP POLICY IF EXISTS "Users can view own VCs" ON "public"."verifiable_credentials";
CREATE POLICY "rls_public_select" ON "public"."verifiable_credentials" FOR SELECT TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR ((EXISTS ( SELECT 1
   FROM organization_members
  WHERE ((verifiable_credentials.organization_id = verifiable_credentials.organization_id) AND (organization_members.user_id = (select auth.uid())))))) OR (((select auth.uid()) = user_id)));
CREATE POLICY "rls_public_insert" ON "public"."verifiable_credentials" FOR INSERT TO "public" WITH CHECK ((((select auth.role()) = 'service_role'::text)) OR (((select auth.uid()) = user_id)));
CREATE POLICY "rls_public_update" ON "public"."verifiable_credentials" FOR UPDATE TO "public" USING (((select auth.role()) = 'service_role'::text)) WITH CHECK (((select auth.role()) = 'service_role'::text));
CREATE POLICY "rls_public_delete" ON "public"."verifiable_credentials" FOR DELETE TO "public" USING (((select auth.role()) = 'service_role'::text));
DROP POLICY IF EXISTS "Service role can manage passkeys" ON "public"."webauthn_passkeys";
DROP POLICY IF EXISTS "Users can delete own passkeys" ON "public"."webauthn_passkeys";
DROP POLICY IF EXISTS "Users can insert own passkeys" ON "public"."webauthn_passkeys";
DROP POLICY IF EXISTS "Users can view own passkeys" ON "public"."webauthn_passkeys";
DROP POLICY IF EXISTS "Users can update own passkeys" ON "public"."webauthn_passkeys";
CREATE POLICY "rls_public_select" ON "public"."webauthn_passkeys" FOR SELECT TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR (((select auth.uid()) = user_id)));
CREATE POLICY "rls_public_insert" ON "public"."webauthn_passkeys" FOR INSERT TO "public" WITH CHECK ((((select auth.role()) = 'service_role'::text)) OR (((select auth.uid()) = user_id)));
CREATE POLICY "rls_public_update" ON "public"."webauthn_passkeys" FOR UPDATE TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR (((select auth.uid()) = user_id))) WITH CHECK ((((select auth.role()) = 'service_role'::text)) OR (((select auth.uid()) = user_id)));
CREATE POLICY "rls_public_delete" ON "public"."webauthn_passkeys" FOR DELETE TO "public" USING ((((select auth.role()) = 'service_role'::text)) OR (((select auth.uid()) = user_id)));
DROP POLICY IF EXISTS "Users can view own xp" ON "public"."xp_transactions";
CREATE POLICY "Users can view own xp" ON "public"."xp_transactions" FOR ALL TO "public" USING ((user_id = (select auth.uid())));
DROP POLICY IF EXISTS "tenant_own_zkp" ON "public"."zkp_proofs";
CREATE POLICY "tenant_own_zkp" ON "public"."zkp_proofs" FOR ALL TO "public" USING (((tenant_id = ((select auth.uid()))::text) OR ((select auth.role()) = 'service_role'::text)));

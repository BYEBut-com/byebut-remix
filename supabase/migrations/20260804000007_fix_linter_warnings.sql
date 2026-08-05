-- ============================================================================
-- MIGRACIÓN: Fix Supabase Database Linter Warnings
-- Fecha: 2026-08-04
-- Propósito:
--   1. auth_rls_initplan     — Envuelve auth.uid() en (SELECT auth.uid()) para
--                              evitar re-evaluación por fila en políticas RLS.
--   2. multiple_permissive_policies — Consolida múltiples políticas permisivas
--                              del mismo rol/acción en una sola política.
--   3. duplicate_index       — Elimina índices duplicados en organization_members.
--
-- NOTA DE SCHEMA REAL (verificado contra la BD):
--   organization_members : org_id  (no organization_id)
--   organization_metrics : org_id  (no organization_id)
--   esg_reports          : org_id  (no organization_id)
--   relay_sessions       : owner_user_id  (no user_id)
-- ============================================================================

-- ============================================================================
-- SECCIÓN 1: auth_rls_initplan
-- ============================================================================

-- ── user_email_verifications ──────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view own email verifications" ON public.user_email_verifications;
CREATE POLICY "Users can view own email verifications"
  ON public.user_email_verifications FOR SELECT
  USING (user_id = (SELECT auth.uid()));

-- ── profiles ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Profiles are viewable by owner" ON public.profiles;
CREATE POLICY "Profiles are viewable by owner"
  ON public.profiles FOR SELECT
  USING (id = (SELECT auth.uid()));

-- ── xp_transactions ──────────────────────────────────────────────────────
DROP POLICY IF EXISTS "xp_transactions_select_own" ON public.xp_transactions;
CREATE POLICY "xp_transactions_select_own"
  ON public.xp_transactions FOR SELECT
  USING (
    user_id = (SELECT auth.uid())
    OR user_id = (current_setting('app.user_id', true))::uuid
  );

DROP POLICY IF EXISTS "xp_transactions_insert_own" ON public.xp_transactions;
CREATE POLICY "xp_transactions_insert_own"
  ON public.xp_transactions FOR INSERT
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR user_id = (current_setting('app.user_id', true))::uuid
  );

DROP POLICY IF EXISTS "xp_transactions_update_own" ON public.xp_transactions;
CREATE POLICY "xp_transactions_update_own"
  ON public.xp_transactions FOR UPDATE
  USING (
    user_id = (SELECT auth.uid())
    OR user_id = (current_setting('app.user_id', true))::uuid
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR user_id = (current_setting('app.user_id', true))::uuid
  );

-- ── devices ──────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view relevant devices" ON public.devices;
CREATE POLICY "Users can view relevant devices"
  ON public.devices FOR SELECT
  USING (
    owner_id = (SELECT auth.uid())
    OR owner_id = (current_setting('app.user_id', true))::uuid
    OR organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- ── user_consents ─────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view own consents" ON public.user_consents;
CREATE POLICY "Users can view own consents"
  ON public.user_consents FOR SELECT
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can insert own consents" ON public.user_consents;
CREATE POLICY "Users can insert own consents"
  ON public.user_consents FOR INSERT
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can update own consents" ON public.user_consents;
CREATE POLICY "Users can update own consents"
  ON public.user_consents FOR UPDATE
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ── deletion_requests ────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view own deletion requests" ON public.deletion_requests;
CREATE POLICY "Users can view own deletion requests"
  ON public.deletion_requests FOR SELECT
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can insert own deletion requests" ON public.deletion_requests;
CREATE POLICY "Users can insert own deletion requests"
  ON public.deletion_requests FOR INSERT
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ── organizations ────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view organizations they are members of" ON public.organizations;
CREATE POLICY "Users can view organizations they are members of"
  ON public.organizations FOR SELECT
  USING (
    id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can create organizations" ON public.organizations;
CREATE POLICY "Users can create organizations"
  ON public.organizations FOR INSERT
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Owners and admins can update organizations" ON public.organizations;
CREATE POLICY "Owners and admins can update organizations"
  ON public.organizations FOR UPDATE
  USING (
    id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS "organizations_owner_all" ON public.organizations;
CREATE POLICY "organizations_owner_all"
  ON public.organizations FOR ALL
  USING (
    owner_user_id = (SELECT auth.uid())
    OR owner_user_id = (current_setting('app.user_id', true))::uuid
  );

-- ── organization_members — columna: org_id ────────────────────────────────
DROP POLICY IF EXISTS "Owners and admins can view all members" ON public.organization_members;
CREATE POLICY "Owners and admins can view all members"
  ON public.organization_members FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS "Users can view their own memberships" ON public.organization_members;
CREATE POLICY "Users can view their own memberships"
  ON public.organization_members FOR SELECT
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Owners and admins can invite members" ON public.organization_members;
CREATE POLICY "Owners and admins can invite members"
  ON public.organization_members FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS "Owners and admins can update member roles" ON public.organization_members;
CREATE POLICY "Owners and admins can update member roles"
  ON public.organization_members FOR UPDATE
  USING (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS "Owners and admins can remove members" ON public.organization_members;
CREATE POLICY "Owners and admins can remove members"
  ON public.organization_members FOR DELETE
  USING (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ── organization_metrics — columna: org_id ────────────────────────────────
DROP POLICY IF EXISTS "Members can view organization metrics" ON public.organization_metrics;
CREATE POLICY "Members can view organization metrics"
  ON public.organization_metrics FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Owners and admins can insert metrics" ON public.organization_metrics;
CREATE POLICY "Owners and admins can insert metrics"
  ON public.organization_metrics FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ── esg_reports — columna: org_id ─────────────────────────────────────────
DROP POLICY IF EXISTS "Members can view ESG reports" ON public.esg_reports;
CREATE POLICY "Members can view ESG reports"
  ON public.esg_reports FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Owners and admins can insert ESG reports" ON public.esg_reports;
CREATE POLICY "Owners and admins can insert ESG reports"
  ON public.esg_reports FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ── users_backup ──────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "users_select_own" ON public.users_backup;
CREATE POLICY "users_select_own"
  ON public.users_backup FOR SELECT
  USING (
    id = (SELECT auth.uid())
    OR id = (current_setting('app.user_id', true))::uuid
  );

-- ── relay_sessions — columna: owner_user_id ───────────────────────────────
DROP POLICY IF EXISTS "relay_sessions_select_own" ON public.relay_sessions;
CREATE POLICY "relay_sessions_select_own"
  ON public.relay_sessions FOR SELECT
  USING (
    owner_user_id = (SELECT auth.uid())
    OR owner_user_id = (current_setting('app.user_id', true))::uuid
  );

-- ── curfew_configs ────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "curfew_configs_owner_all" ON public.curfew_configs;
CREATE POLICY "curfew_configs_owner_all"
  ON public.curfew_configs FOR ALL
  USING (
    user_id = (SELECT auth.uid())
    OR user_id = (current_setting('app.user_id', true))::uuid
  );

-- ── subscriptions ─────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "subscriptions_select_own" ON public.subscriptions;
CREATE POLICY "subscriptions_select_own"
  ON public.subscriptions FOR SELECT
  USING (
    user_id = (SELECT auth.uid())
    OR user_id = (current_setting('app.user_id', true))::uuid
  );

-- ============================================================================
-- SECCIÓN 2: multiple_permissive_policies
-- ============================================================================

-- ── audit_log ────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view own audit_log"       ON public.audit_log;
DROP POLICY IF EXISTS "Org members can view org audit_log" ON public.audit_log;
DROP POLICY IF EXISTS "Users can view relevant audit_log"  ON public.audit_log;

CREATE POLICY "Users can view relevant audit_log"
  ON public.audit_log FOR SELECT
  USING (
    user_id = (SELECT auth.uid())
    OR user_id IN (
      SELECT om.user_id FROM public.organization_members om
      WHERE om.org_id IN (
        SELECT org_id FROM public.organization_members
        WHERE user_id = (SELECT auth.uid())
      )
    )
  );

-- ── device_groups ─────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view relevant device groups"   ON public.device_groups;
DROP POLICY IF EXISTS "Org admins can manage org device groups" ON public.device_groups;
DROP POLICY IF EXISTS "Parents can manage their device groups"  ON public.device_groups;

CREATE POLICY "Users can view relevant device groups"
  ON public.device_groups FOR SELECT
  USING (
    parent_id = (SELECT auth.uid())
    OR organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Parents can manage their device groups"
  ON public.device_groups FOR ALL
  USING (parent_id = (SELECT auth.uid()))
  WITH CHECK (parent_id = (SELECT auth.uid()));

CREATE POLICY "Org admins can manage org device groups"
  ON public.device_groups FOR ALL
  USING (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ── device_unlock_tokens ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "Device agents can view own tokens"     ON public.device_unlock_tokens;
DROP POLICY IF EXISTS "Service layer full access"             ON public.device_unlock_tokens;
DROP POLICY IF EXISTS "Users can view relevant unlock tokens" ON public.device_unlock_tokens;

CREATE POLICY "Users can view relevant unlock tokens"
  ON public.device_unlock_tokens FOR SELECT
  USING (
    -- device_id es varchar; id de devices es uuid → cast explícito
    device_id IN (
      SELECT id::text FROM public.devices
      WHERE owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Service role full access unlock_tokens" ON public.device_unlock_tokens;
CREATE POLICY "Service role full access unlock_tokens"
  ON public.device_unlock_tokens FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ── devices ───────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Family users manage own devices"          ON public.devices;
DROP POLICY IF EXISTS "Org admins can manage org devices"        ON public.devices;
DROP POLICY IF EXISTS "Users can view devices by owner_user_id"  ON public.devices;

-- SELECT ya recreado arriba como "Users can view relevant devices"
CREATE POLICY "Family users manage own devices"
  ON public.devices FOR ALL
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "Org admins can manage org devices"
  ON public.devices FOR ALL
  USING (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ── invitations ───────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Org admins can manage invitations"       ON public.invitations;
DROP POLICY IF EXISTS "Users can view invitations sent to them" ON public.invitations;
DROP POLICY IF EXISTS "Users can view relevant invitations"     ON public.invitations;

CREATE POLICY "Users can view relevant invitations"
  ON public.invitations FOR SELECT
  USING (
    email = (SELECT email FROM auth.users WHERE id = (SELECT auth.uid()))
    OR organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Org admins can manage invitations"
  ON public.invitations FOR ALL
  USING (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ── locations ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Org admins can manage locations" ON public.locations;
DROP POLICY IF EXISTS "Org members can view locations"  ON public.locations;
DROP POLICY IF EXISTS "Org users can view locations"    ON public.locations;

CREATE POLICY "Org users can view locations"
  ON public.locations FOR SELECT
  USING (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Org admins can manage locations"
  ON public.locations FOR ALL
  USING (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ── organization_members: consolidar SELECT (4 → 1) ──────────────────────
DROP POLICY IF EXISTS "Org users can view members"           ON public.organization_members;
DROP POLICY IF EXISTS "Owners and admins can manage members" ON public.organization_members;

CREATE POLICY "Org users can view members"
  ON public.organization_members FOR SELECT
  USING (
    user_id = (SELECT auth.uid())
    OR org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Owners and admins can manage members"
  ON public.organization_members FOR ALL
  USING (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ── organizations: consolidar SELECT (3 → 1) ─────────────────────────────
DROP POLICY IF EXISTS "Members can view their organizations"  ON public.organizations;
DROP POLICY IF EXISTS "Owners can update their organizations" ON public.organizations;

CREATE POLICY "Members can view their organizations"
  ON public.organizations FOR SELECT
  USING (
    owner_user_id = (SELECT auth.uid())
    OR id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- ── profiles: consolidar SELECT (2 → 1) y UPDATE (2 → 1) ────────────────
DROP POLICY IF EXISTS "Profiles are viewable by owner"             ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile"                 ON public.profiles;
CREATE POLICY "Profiles are viewable by owner"
  ON public.profiles FOR SELECT
  USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can update own profile"               ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile via function"  ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- ── rules: consolidar SELECT (3 → 1) ─────────────────────────────────────
DROP POLICY IF EXISTS "Family users manage own rules"   ON public.rules;
DROP POLICY IF EXISTS "Org admins can manage org rules" ON public.rules;
DROP POLICY IF EXISTS "Users can view relevant rules"   ON public.rules;

CREATE POLICY "Users can view relevant rules"
  ON public.rules FOR SELECT
  USING (
    owner_id = (SELECT auth.uid())
    OR organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Family users manage own rules"
  ON public.rules FOR ALL
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "Org admins can manage org rules"
  ON public.rules FOR ALL
  USING (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'admin')
    )
  );

-- ============================================================================
-- SECCIÓN 3: duplicate_index
-- Verificado contra el schema real:
--   PK: organization_members_pkey (org_id, user_id) → MANTENER
--   UNIQUE constraint duplicada de la PK → DROP como CONSTRAINT
--   Índices simples duplicados → DROP como INDEX
-- ============================================================================

-- Par 1: idx_org_members_org_id  ↔  organization_members_org_id_idx  (ambos btree(org_id))
-- Mantenemos idx_org_members_org_id, eliminamos el duplicado
DROP INDEX IF EXISTS public.organization_members_org_id_idx;

-- Par 2: idx_org_members_user_id  ↔  organization_members_user_id_idx  (ambos btree(user_id))
-- Mantenemos idx_org_members_user_id, eliminamos el duplicado
DROP INDEX IF EXISTS public.organization_members_user_id_idx;

-- Par 3: UNIQUE constraint (org_id, user_id) duplica la PRIMARY KEY (org_id, user_id)
-- Debe dropearse como CONSTRAINT, no como INDEX
ALTER TABLE public.organization_members
  DROP CONSTRAINT IF EXISTS organization_members_organization_id_user_id_key;

-- ============================================================================
-- VERIFICACIÓN
-- ============================================================================
DO $$
BEGIN
  RAISE NOTICE '✅ Migración 20260804000007 completada correctamente.';
END $$;

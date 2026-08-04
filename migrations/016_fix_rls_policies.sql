-- =====================================================
-- MIGRACIÓN DE REPARACIÓN - PARTE 3
-- Estandarizar políticas RLS con auth.uid()
-- =====================================================

-- =====================================================
-- CREAR TABLA ACTIVITY_LOGS FALTANTE
-- =====================================================
CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID REFERENCES devices(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id),
  parent_id UUID REFERENCES profiles(id),
  event_type TEXT,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para activity_logs
CREATE INDEX IF NOT EXISTS activity_logs_device_id_idx ON activity_logs(device_id);
CREATE INDEX IF NOT EXISTS activity_logs_organization_id_idx ON activity_logs(organization_id);
CREATE INDEX IF NOT EXISTS activity_logs_parent_id_idx ON activity_logs(parent_id);
CREATE INDEX IF NOT EXISTS activity_logs_created_at_idx ON activity_logs(created_at);

-- Habilitar RLS en activity_logs
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- PROFILES
-- =====================================================
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by owner" ON profiles;

CREATE POLICY "Users can view own profile"
    ON profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
    ON profiles FOR UPDATE
    USING (auth.uid() = id);

-- =====================================================
-- CHILDREN
-- =====================================================
DROP POLICY IF EXISTS "Parents can manage their children" ON children;

CREATE POLICY "Parents can manage their children"
    ON children FOR ALL
    USING (auth.uid() = parent_id)
    WITH CHECK (auth.uid() = parent_id);

-- =====================================================
-- DEVICES
-- =====================================================
DROP POLICY IF EXISTS "Family users manage own devices" ON devices;
DROP POLICY IF EXISTS "Org members can view org devices" ON devices;
DROP POLICY IF EXISTS "Org admins can manage org devices" ON devices;
DROP POLICY IF EXISTS "Users can view devices by owner_user_id" ON devices;

CREATE POLICY "Family users manage own devices"
    ON devices FOR ALL
    USING (auth.uid() = owner_id)
    WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Org members can view org devices"
    ON devices FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Org admins can manage org devices"
    ON devices FOR ALL
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- =====================================================
-- ORGANIZATIONS
-- =====================================================
DROP POLICY IF EXISTS "Members can view their organizations" ON organizations;
DROP POLICY IF EXISTS "Owners can update their organizations" ON organizations;
DROP POLICY IF EXISTS "organizations_owner_all" ON organizations;

CREATE POLICY "Members can view their organizations"
    ON organizations FOR SELECT
    USING (
        id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can update their organizations"
    ON organizations FOR UPDATE
    USING (
        id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role = 'owner'
        )
    );

-- =====================================================
-- ORGANIZATION_MEMBERS
-- =====================================================
DROP POLICY IF EXISTS "Members can view members of their orgs" ON organization_members;
DROP POLICY IF EXISTS "Owners and admins can manage members" ON organization_members;

CREATE POLICY "Members can view members of their orgs"
    ON organization_members FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Owners and admins can manage members"
    ON organization_members FOR ALL
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- =====================================================
-- RULES
-- =====================================================
DROP POLICY IF EXISTS "Family users manage own rules" ON rules;
DROP POLICY IF EXISTS "Org members can view org rules" ON rules;
DROP POLICY IF EXISTS "Org admins can manage org rules" ON rules;

CREATE POLICY "Family users manage own rules"
    ON rules FOR ALL
    USING (auth.uid() = owner_id)
    WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Org members can view org rules"
    ON rules FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Org admins can manage org rules"
    ON rules FOR ALL
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- =====================================================
-- ACTIVITY_LOGS
-- =====================================================
DROP POLICY IF EXISTS "Family users view own activity" ON activity_logs;
DROP POLICY IF EXISTS "Org members view org activity" ON activity_logs;

CREATE POLICY "Family users view own activity"
    ON activity_logs FOR SELECT
    USING (auth.uid() = parent_id);

CREATE POLICY "Org members view org activity"
    ON activity_logs FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

-- =====================================================
-- LOCATIONS
-- =====================================================
DROP POLICY IF EXISTS "Org members can view locations" ON locations;
DROP POLICY IF EXISTS "Org admins can manage locations" ON locations;

CREATE POLICY "Org members can view locations"
    ON locations FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Org admins can manage locations"
    ON locations FOR ALL
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- =====================================================
-- ALERTS
-- =====================================================
DROP POLICY IF EXISTS "Parents can view their alerts" ON alerts;
DROP POLICY IF EXISTS "Parents can update their alerts" ON alerts;
DROP POLICY IF EXISTS "Org members can view org alerts" ON alerts;
DROP POLICY IF EXISTS "Org admins can manage org alerts" ON alerts;

CREATE POLICY "Parents can view their alerts"
    ON alerts FOR SELECT
    USING (auth.uid() = parent_id);

CREATE POLICY "Parents can update their alerts"
    ON alerts FOR UPDATE
    USING (auth.uid() = parent_id);

CREATE POLICY "Org members can view org alerts"
    ON alerts FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Org admins can manage org alerts"
    ON alerts FOR ALL
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- =====================================================
-- USAGE_LOGS
-- =====================================================
DROP POLICY IF EXISTS "Parents can view their usage logs" ON usage_logs;
DROP POLICY IF EXISTS "Org members can view org usage logs" ON usage_logs;

CREATE POLICY "Parents can view their usage logs"
    ON usage_logs FOR SELECT
    USING (
        device_id IN (
            SELECT id FROM devices WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Org members can view org usage logs"
    ON usage_logs FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

-- =====================================================
-- INVITATIONS
-- =====================================================
DROP POLICY IF EXISTS "Org admins can manage invitations" ON invitations;
DROP POLICY IF EXISTS "Users can view invitations sent to them" ON invitations;

CREATE POLICY "Org admins can manage invitations"
    ON invitations FOR ALL
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

CREATE POLICY "Users can view invitations sent to them"
    ON invitations FOR SELECT
    USING (
        email = (SELECT email FROM auth.users WHERE id = auth.uid())
    );

-- =====================================================
-- DEVICE_GROUPS
-- =====================================================
DROP POLICY IF EXISTS "Parents can manage their device groups" ON device_groups;
DROP POLICY IF EXISTS "Org members can view org device groups" ON device_groups;
DROP POLICY IF EXISTS "Org admins can manage org device groups" ON device_groups;

CREATE POLICY "Parents can manage their device groups"
    ON device_groups FOR ALL
    USING (auth.uid() = parent_id)
    WITH CHECK (auth.uid() = parent_id);

CREATE POLICY "Org members can view org device groups"
    ON device_groups FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Org admins can manage org device groups"
    ON device_groups FOR ALL
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- =====================================================
-- AUDIT_LOG
-- =====================================================
DROP POLICY IF EXISTS "Users can view own audit_log" ON audit_log;
DROP POLICY IF EXISTS "Org members can view org audit_log" ON audit_log;

CREATE POLICY "Users can view own audit_log"
    ON audit_log FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Org members can view org audit_log"
    ON audit_log FOR SELECT
    USING (
        user_id IN (
            SELECT user_id FROM organization_members
            WHERE organization_id = (
                SELECT organization_id FROM organization_members
                WHERE user_id = auth.uid()
            )
        )
    );

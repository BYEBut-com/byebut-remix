-- Biological Phase 8: Multi-Tenant Support
-- Adds organizations and organization_members tables for tenant isolation
-- Adds tenant_id foreign keys to existing biological tables for backward-compatible multi-tenancy
-- Created: 2026-10-15

-- Organizations Table
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    tier TEXT NOT NULL CHECK (tier IN ('free', 'pro', 'enterprise')) DEFAULT 'free',
    billing_email TEXT,
    settings JSONB DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_owner_id ON organizations(owner_id);
CREATE INDEX IF NOT EXISTS idx_org_slug ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_org_is_active ON organizations(is_active) WHERE is_active = true;

-- Organization Members Table
CREATE TABLE IF NOT EXISTS organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')) DEFAULT 'member',
    invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    UNIQUE(org_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org_id ON organization_members(org_id);
CREATE INDEX IF NOT EXISTS idx_org_members_role ON organization_members(role);

-- RLS for Organizations
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view organizations they belong to"
    ON organizations FOR SELECT
    USING (
        id IN (
            SELECT org_id FROM organization_members WHERE user_id = auth.uid()
        )
        OR owner_id = auth.uid()
    );

CREATE POLICY "Users can create organizations"
    ON organizations FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Org owners/admins can update organizations"
    ON organizations FOR UPDATE
    USING (
        owner_id = auth.uid()
        OR id IN (
            SELECT org_id FROM organization_members 
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        owner_id = auth.uid()
        OR id IN (
            SELECT org_id FROM organization_members 
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

CREATE POLICY "Org owners can delete organizations"
    ON organizations FOR DELETE
    USING (owner_id = auth.uid());

-- RLS for Organization Members
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view their organization members"
    ON organization_members FOR SELECT
    USING (
        org_id IN (
            SELECT org_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Org admins can manage members"
    ON organization_members FOR ALL
    USING (
        org_id IN (
            SELECT org_id FROM organization_members 
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        org_id IN (
            SELECT org_id FROM organization_members 
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- Add tenant_id to existing biological tables (backward compatible: nullable)
ALTER TABLE biological_metrics_history 
    ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_bmh_tenant_id ON biological_metrics_history(tenant_id) WHERE tenant_id IS NOT NULL;

ALTER TABLE biological_alerts 
    ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_bal_alerts_tenant_id ON biological_alerts(tenant_id) WHERE tenant_id IS NOT NULL;

ALTER TABLE biological_audit_log 
    ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_bal_audit_tenant_id ON biological_audit_log(tenant_id) WHERE tenant_id IS NOT NULL;

-- Update RLS policies to include tenant isolation for biological tables
-- These policies allow backward compatibility (NULL tenant_id = single-tenant/legacy)
-- while enforcing tenant isolation for multi-tenant orgs

-- biological_metrics_history: Add tenant isolation
CREATE POLICY "Users can view metrics from their tenant"
    ON biological_metrics_history FOR SELECT
    USING (
        -- Legacy: user_id match without tenant
        (tenant_id IS NULL AND auth.uid()::uuid = user_id)
        -- Multi-tenant: tenant_id must match user's org membership
        OR (
            tenant_id IS NOT NULL 
            AND tenant_id IN (
                SELECT org_id FROM organization_members WHERE user_id = auth.uid()
            )
        )
        -- Admins can see all
        OR (auth.jwt() ->> 'role' = 'admin')
    );

-- biological_alerts: Add tenant isolation
CREATE POLICY "Users can view alerts from their tenant"
    ON biological_alerts FOR SELECT
    USING (
        -- Legacy: user_id match without tenant
        (tenant_id IS NULL AND auth.uid()::uuid = user_id)
        -- Multi-tenant: tenant_id must match user's org membership
        OR (
            tenant_id IS NOT NULL 
            AND tenant_id IN (
                SELECT org_id FROM organization_members WHERE user_id = auth.uid()
            )
        )
        -- Admins can see all
        OR (auth.jwt() ->> 'role' = 'admin')
    );

-- biological_audit_log: Add tenant isolation
CREATE POLICY "Users can view audit logs from their tenant"
    ON biological_audit_log FOR SELECT
    USING (
        -- Legacy: user_id match without tenant
        (tenant_id IS NULL AND auth.uid()::uuid = user_id)
        -- Multi-tenant: tenant_id must match user's org membership
        OR (
            tenant_id IS NOT NULL 
            AND tenant_id IN (
                SELECT org_id FROM organization_members WHERE user_id = auth.uid()
            )
        )
        -- Admins can see all
        OR (auth.jwt() ->> 'role' = 'admin')
    );

-- Add tenant_id to recovery tables if they exist
ALTER TABLE biological_recovery_policies 
    ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_brp_tenant_id ON biological_recovery_policies(tenant_id) WHERE tenant_id IS NOT NULL;

ALTER TABLE biological_recovery_executions 
    ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_bre_tenant_id ON biological_recovery_executions(tenant_id) WHERE tenant_id IS NOT NULL;

-- Add tenant_id to prediction_cache
ALTER TABLE prediction_cache 
    ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_pc_tenant_id ON prediction_cache(tenant_id) WHERE tenant_id IS NOT NULL;

-- Update biological_recovery_policies RLS to include tenant isolation
CREATE POLICY "Users can manage policies from their tenant"
    ON biological_recovery_policies FOR SELECT
    USING (
        -- Legacy: user_id match without tenant
        (tenant_id IS NULL AND auth.uid()::uuid = user_id)
        -- Multi-tenant: tenant_id must match user's org membership
        OR (
            tenant_id IS NOT NULL 
            AND tenant_id IN (
                SELECT org_id FROM organization_members WHERE user_id = auth.uid()
            )
        )
        -- Service role for internal operations
        OR (auth.jwt() ->> 'role' = 'service_role')
    );

COMMENT ON TABLE organizations IS 'Multi-tenant organization structure for tenant isolation and multi-user support';
COMMENT ON COLUMN organizations.slug IS 'URL-friendly organization identifier (e.g., "acme-corp")';
COMMENT ON COLUMN organizations.tier IS 'Subscription tier: free (basic), pro (advanced), enterprise (custom)';
COMMENT ON COLUMN organizations.settings IS 'JSON: org-level settings (notification preferences, feature flags, etc.)';

COMMENT ON TABLE organization_members IS 'Organization membership with role-based access control (RBAC)';
COMMENT ON COLUMN organization_members.role IS 'Role: owner (full control), admin (manage members/policies), member (use features), viewer (read-only)';
COMMENT ON COLUMN organization_members.accepted_at IS 'When member accepted invitation (NULL = pending)';

COMMENT ON COLUMN biological_metrics_history.tenant_id IS 'Multi-tenant reference (NULL = single-tenant/legacy mode)';
COMMENT ON COLUMN biological_alerts.tenant_id IS 'Multi-tenant reference (NULL = single-tenant/legacy mode)';
COMMENT ON COLUMN biological_audit_log.tenant_id IS 'Multi-tenant reference (NULL = single-tenant/legacy mode)';
COMMENT ON COLUMN biological_recovery_policies.tenant_id IS 'Multi-tenant reference (NULL = single-tenant/legacy mode)';

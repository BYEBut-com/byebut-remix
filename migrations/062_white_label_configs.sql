-- Migration 062: White-label configuration for ISP/Telco resellers
-- Stores branding, feature flags, and custom domain settings per tenant

CREATE TABLE IF NOT EXISTS white_label_configs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,

  -- Brand identity
  brand_name        TEXT NOT NULL,
  logo_url          TEXT,
  favicon_url       TEXT,
  primary_color     TEXT NOT NULL DEFAULT '#0EA5E9',
  accent_color      TEXT NOT NULL DEFAULT '#F59E0B',

  -- Support contact
  support_email     TEXT NOT NULL,
  support_phone     TEXT,

  -- Routing
  domain            TEXT UNIQUE,               -- e.g. control.fibernet.com

  -- Legal
  privacy_policy_url TEXT,
  terms_url          TEXT,

  -- Feature toggles (JSONB so new features don't require migrations)
  features          JSONB NOT NULL DEFAULT '{
    "carbonCredits": true,
    "swarmAI": true,
    "parentalControls": true,
    "enterpriseSso": false,
    "publicApi": false,
    "customReports": true,
    "deviceEnforcement": true
  }'::jsonb,

  -- Custom CSS snippet injected into <head>
  custom_css        TEXT,

  -- Plan / limits
  plan_tier         TEXT NOT NULL DEFAULT 'reseller' CHECK (plan_tier IN ('reseller','enterprise','gov')),
  max_seats         INTEGER NOT NULL DEFAULT 500,

  -- Soft-delete
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,

  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Only one active config per org
CREATE UNIQUE INDEX IF NOT EXISTS white_label_configs_org_active
  ON white_label_configs (organization_id)
  WHERE is_active = TRUE;

-- Domain index for fast domain-based routing lookups
CREATE INDEX IF NOT EXISTS white_label_configs_domain_idx
  ON white_label_configs (domain)
  WHERE domain IS NOT NULL AND is_active = TRUE;

-- Also add stripe columns to subscriptions if not present
ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS payment_provider  TEXT DEFAULT 'mercadopago',
  ADD COLUMN IF NOT EXISTS stripe_session_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT;

CREATE INDEX IF NOT EXISTS subscriptions_stripe_customer_idx
  ON subscriptions (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

-- RLS: only org members can see their tenant's white-label config
ALTER TABLE white_label_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_members_select_wl_config" ON white_label_configs
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "org_admins_insert_wl_config" ON white_label_configs
  FOR INSERT WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM organization_members
       WHERE user_id = auth.uid() AND role IN ('owner','admin')
    )
  );

CREATE POLICY "org_admins_update_wl_config" ON white_label_configs
  FOR UPDATE USING (
    organization_id IN (
      SELECT organization_id FROM organization_members
       WHERE user_id = auth.uid() AND role IN ('owner','admin')
    )
  );

-- Service role bypass (backend reads without RLS context)
CREATE POLICY "service_role_all_wl_config" ON white_label_configs
  USING (auth.role() = 'service_role');

COMMENT ON TABLE white_label_configs IS
  'Per-tenant white-label brand configuration for ISP/telco/school resellers';

-- Migration: Studio Deploy Configs (Phase 3)
-- Purpose: Persist deployment configurations generated dynamically by the Studio
-- Date: 2027-01-04
-- Status: draft (requires testing before applying to production)

BEGIN;

-- Table: deploy_configs
-- Stores generated deployment metadata for Studio-generated apps
CREATE TABLE IF NOT EXISTS deploy_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id UUID NOT NULL UNIQUE REFERENCES generated_apps(id) ON DELETE CASCADE,
  
  -- Configuration for each provider
  vercel_config JSONB, -- {projectName, buildCommand, startCommand, envVars: {...}, regions: [...]}
  supabase_config JSONB, -- {projectName, schema: 'app_<id>', migrations: [...]}
  github_config JSONB, -- {repoName, workflows: [{name, file}], ...}
  
  -- Metadata snapshots for audit trail
  capabilities_snapshot JSONB, -- snapshot of capabilities used (for auditing)
  tech_stack_snapshot JSONB, -- {next_version, node_version, ...}
  
  -- Timestamps and status
  generated_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  deployed_at TIMESTAMPTZ,
  deployment_status TEXT DEFAULT 'draft', -- 'draft' | 'pending' | 'live' | 'failed'
  deployment_error_log TEXT,
  
  -- RLS: only the owner sees their configs
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

-- Indices
CREATE INDEX idx_deploy_configs_app_id ON deploy_configs(app_id);
CREATE INDEX idx_deploy_configs_owner_id ON deploy_configs(owner_id);
CREATE INDEX idx_deploy_configs_status ON deploy_configs(deployment_status);
CREATE INDEX idx_deploy_configs_created_at ON deploy_configs(generated_at DESC);

-- RLS: Row-Level Security
ALTER TABLE deploy_configs ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own deploy configs
CREATE POLICY users_see_own_deploy_configs ON deploy_configs
  AS SELECT
  FOR SELECT
  USING (owner_id = auth.uid());

CREATE POLICY users_insert_own_deploy_configs ON deploy_configs
  AS INSERT
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY users_update_own_deploy_configs ON deploy_configs
  AS UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Function: Update timestamp on record change
CREATE OR REPLACE FUNCTION deploy_configs_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Trigger: Auto-update updated_at
DROP TRIGGER IF EXISTS trigger_deploy_configs_updated_at ON deploy_configs;
CREATE TRIGGER trigger_deploy_configs_updated_at
BEFORE UPDATE ON deploy_configs
FOR EACH ROW
EXECUTE FUNCTION deploy_configs_updated_at();

-- View: Deploy configs with app details (for dashboard)
CREATE OR REPLACE VIEW v_deploy_configs_with_apps AS
SELECT
  dc.id,
  dc.app_id,
  ga.app_name,
  ga.domain,
  dc.deployment_status,
  dc.capabilities_snapshot,
  dc.tech_stack_snapshot,
  dc.generated_at,
  dc.deployed_at,
  dc.owner_id
FROM deploy_configs dc
JOIN generated_apps ga ON dc.app_id = ga.id;

-- RLS on view
CREATE POLICY users_see_own_deploy_configs_with_apps ON v_deploy_configs_with_apps
  AS SELECT
  FOR SELECT
  USING (owner_id = auth.uid());

COMMIT;

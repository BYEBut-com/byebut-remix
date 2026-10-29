-- Add enterprise onboarding fields to organizations table
-- This migration adds SSO configuration and branding fields

-- Add sso_config column (JSONB for SSO configuration)
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS sso_config JSONB DEFAULT NULL;

-- Add branding column (JSONB for branding customization)
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS branding JSONB DEFAULT NULL;

-- Add comment to sso_config
COMMENT ON COLUMN organizations.sso_config IS 'SSO configuration for enterprise (provider, enabled, config)';

-- Add comment to branding
COMMENT ON COLUMN organizations.branding IS 'Branding customization (logo, colors, custom domain)';

-- Create index on sso_config for faster queries
CREATE INDEX IF NOT EXISTS idx_organizations_sso_config ON organizations USING GIN (sso_config);

-- Create index on branding for faster queries
CREATE INDEX IF NOT EXISTS idx_organizations_branding ON organizations USING GIN (branding);

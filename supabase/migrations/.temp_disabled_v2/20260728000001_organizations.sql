-- 029_organizations.sql
-- Tabla de organizaciones para multi-tenancy enterprise
-- Datos 100% reales – sin mocks – multi-tenant

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'enterprise')),
  industry TEXT,
  size INTEGER DEFAULT 0,
  country TEXT,
  timezone TEXT DEFAULT 'America/Montevideo',
  settings JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_organizations_plan_tier ON organizations(plan_tier);
CREATE INDEX IF NOT EXISTS idx_organizations_is_active ON organizations(is_active);

-- Trigger para updated_at
DROP TRIGGER IF EXISTS update_organizations_updated_at ON organizations;
CREATE TRIGGER update_organizations_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE organizations IS 'Organizaciones enterprise para multi-tenancy';
COMMENT ON COLUMN organizations.plan_tier IS 'Plan: free, starter, enterprise';
COMMENT ON COLUMN organizations.settings IS 'Configuración JSON de la organización';

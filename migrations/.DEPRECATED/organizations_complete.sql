-- ============================================
-- MIGRACIONES COMPLETAS DE ORGANIZACIONES
-- Multi-tenant Enterprise - ByeBut
-- Ejecutar en Supabase SQL Editor
-- ============================================

-- 1. Tabla organizations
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

CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_organizations_plan_tier ON organizations(plan_tier);
CREATE INDEX IF NOT EXISTS idx_organizations_is_active ON organizations(is_active);

-- Trigger para updated_at (si no existe)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_organizations_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE organizations IS 'Organizaciones enterprise para multi-tenancy';
COMMENT ON COLUMN organizations.plan_tier IS 'Plan: free, starter, enterprise';
COMMENT ON COLUMN organizations.settings IS 'Configuración JSON de la organización';

-- 2. Enum y tabla organization_members
CREATE TYPE org_role AS ENUM ('owner', 'admin', 'member');

CREATE TABLE IF NOT EXISTS organization_members (
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role org_role NOT NULL DEFAULT 'member',
  invited_at TIMESTAMPTZ DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  PRIMARY KEY (org_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org_id ON organization_members(org_id);
CREATE INDEX IF NOT EXISTS idx_org_members_role ON organization_members(role);

COMMENT ON TABLE organization_members IS 'Miembros de organizaciones enterprise';
COMMENT ON COLUMN organization_members.role IS 'Rol: owner, admin, member';
COMMENT ON COLUMN organization_members.accepted_at IS 'Fecha en que el usuario aceptó la invitación';

-- 3. Tabla organization_metrics
CREATE TABLE IF NOT EXISTS organization_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  co2_kg DECIMAL(10,2) DEFAULT 0,
  screen_time_hours DECIMAL(10,2) DEFAULT 0,
  burnout_risk_score DECIMAL(5,2) CHECK (burnout_risk_score BETWEEN 0 AND 100),
  focus_score DECIMAL(5,2) CHECK (focus_score BETWEEN 0 AND 100),
  active_devices INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(org_id, date)
);

CREATE INDEX IF NOT EXISTS idx_org_metrics_org_date ON organization_metrics(org_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_org_metrics_date ON organization_metrics(date DESC);

COMMENT ON TABLE organization_metrics IS 'Métricas diarias de organizaciones (CO₂, screen time, burnout, focus)';
COMMENT ON COLUMN organization_metrics.co2_kg IS 'CO₂ evitado en kg (calculado por agente CO₂ del Rust sidecar)';
COMMENT ON COLUMN organization_metrics.burnout_risk_score IS 'Score de riesgo de burnout (0-100)';
COMMENT ON COLUMN organization_metrics.focus_score IS 'Score de enfoque (0-100)';

-- 4. Tabla esg_reports
CREATE TABLE IF NOT EXISTS esg_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_co2_kg DECIMAL(10,2) DEFAULT 0,
  carbon_credits_generated DECIMAL(10,2) DEFAULT 0,
  report_json JSONB DEFAULT '{}',
  generated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_esg_reports_org_period ON esg_reports(org_id, period_start DESC);
CREATE INDEX IF NOT EXISTS idx_esg_reports_period ON esg_reports(period_start DESC);

COMMENT ON TABLE esg_reports IS 'Reportes ESG generados para organizaciones';
COMMENT ON COLUMN esg_reports.total_co2_kg IS 'Total CO₂ evitado en el período (kg)';
COMMENT ON COLUMN esg_reports.carbon_credits_generated IS 'Créditos de carbono generados';
COMMENT ON COLUMN esg_reports.report_json IS 'Reporte completo en JSON';

-- 5. Row Level Security (RLS)
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;

-- Organizations policies
CREATE POLICY "Users can view organizations they are members of"
  ON organizations FOR SELECT
  USING (
    id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create organizations"
  ON organizations FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Owners and admins can update organizations"
  ON organizations FOR UPDATE
  USING (
    id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Organization members policies
CREATE POLICY "Owners and admins can view all members"
  ON organization_members FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Users can view their own memberships"
  ON organization_members FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Owners and admins can invite members"
  ON organization_members FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Owners and admins can update member roles"
  ON organization_members FOR UPDATE
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Owners and admins can remove members"
  ON organization_members FOR DELETE
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Organization metrics policies
CREATE POLICY "Members can view organization metrics"
  ON organization_metrics FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Owners and admins can insert metrics"
  ON organization_metrics FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- ESG reports policies
CREATE POLICY "Members can view ESG reports"
  ON esg_reports FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Owners and admins can insert ESG reports"
  ON esg_reports FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- 6. Función create_organization_with_owner
CREATE OR REPLACE FUNCTION create_organization_with_owner(
  p_name TEXT,
  p_slug TEXT,
  p_plan_tier TEXT DEFAULT 'free',
  p_industry TEXT DEFAULT NULL,
  p_size INTEGER DEFAULT 0,
  p_country TEXT DEFAULT NULL,
  p_timezone TEXT DEFAULT 'America/Montevideo',
  p_settings JSONB DEFAULT '{}'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM organizations WHERE slug = p_slug) THEN
    RAISE EXCEPTION 'Slug ya existe: %', p_slug;
  END IF;

  INSERT INTO organizations (name, slug, plan_tier, industry, size, country, timezone, settings)
  VALUES (p_name, p_slug, p_plan_tier, p_industry, p_size, p_country, p_timezone, p_settings)
  RETURNING id INTO v_org_id;
  
  INSERT INTO organization_members (org_id, user_id, role, accepted_at)
  VALUES (v_org_id, auth.uid(), 'owner', NOW());
  
  RETURN v_org_id;
END;
$$;

GRANT EXECUTE ON FUNCTION create_organization_with_owner TO authenticated;

COMMENT ON FUNCTION create_organization_with_owner IS 'Crea organización y asigna al usuario actual como owner';

-- ============================================
-- FIN DE MIGRACIONES
-- ============================================

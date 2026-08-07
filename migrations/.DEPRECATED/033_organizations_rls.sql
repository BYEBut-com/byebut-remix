-- 033_organizations_rls.sql
-- Row Level Security para tablas de organizaciones
-- Datos 100% reales – sin mocks – multi-tenant

-- Enable RLS
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;

-- Organizations: Solo miembros pueden ver
CREATE POLICY "Users can view organizations they are members of"
  ON organizations FOR SELECT
  USING (
    id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

-- Organizations: Cualquier usuario autenticado puede crear (se hace vía función)
CREATE POLICY "Users can create organizations"
  ON organizations FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Organizations: Solo owner/admin pueden actualizar
CREATE POLICY "Owners and admins can update organizations"
  ON organizations FOR UPDATE
  USING (
    id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Organization members: Solo owner/admin pueden ver todos los miembros
CREATE POLICY "Owners and admins can view all members"
  ON organization_members FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Organization members: Cualquiera puede ver su propio membership
CREATE POLICY "Users can view their own memberships"
  ON organization_members FOR SELECT
  USING (user_id = auth.uid());

-- Organization members: Solo owner/admin pueden insertar (invitar miembros)
CREATE POLICY "Owners and admins can invite members"
  ON organization_members FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Organization members: Solo owner/admin pueden actualizar roles
CREATE POLICY "Owners and admins can update member roles"
  ON organization_members FOR UPDATE
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Organization members: Solo owner/admin pueden eliminar miembros
CREATE POLICY "Owners and admins can remove members"
  ON organization_members FOR DELETE
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Organization metrics: Solo miembros pueden ver
CREATE POLICY "Members can view organization metrics"
  ON organization_metrics FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

-- Organization metrics: Solo owner/admin pueden insertar (se hace vía backend)
CREATE POLICY "Owners and admins can insert metrics"
  ON organization_metrics FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- ESG reports: Solo miembros pueden ver
CREATE POLICY "Members can view ESG reports"
  ON esg_reports FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

-- ESG reports: Solo owner/admin pueden insertar (se hace vía backend)
CREATE POLICY "Owners and admins can insert ESG reports"
  ON esg_reports FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

COMMENT ON POLICY "Users can view organizations they are members of" ON organizations IS 'Solo miembros pueden ver la organización';
COMMENT ON POLICY "Users can create organizations" ON organizations IS 'Cualquier usuario puede crear organización';
COMMENT ON POLICY "Owners and admins can update organizations" ON organizations IS 'Solo owner/admin pueden actualizar';

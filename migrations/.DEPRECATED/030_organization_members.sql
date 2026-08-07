-- 030_organization_members.sql
-- Tabla de miembros de organizaciones para multi-tenancy
-- Datos 100% reales – sin mocks – multi-tenant

-- Enum para roles de organización
CREATE TYPE org_role AS ENUM ('owner', 'admin', 'member');

CREATE TABLE IF NOT EXISTS organization_members (
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role org_role NOT NULL DEFAULT 'member',
  invited_at TIMESTAMPTZ DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  PRIMARY KEY (org_id, user_id)
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org_id ON organization_members(org_id);
CREATE INDEX IF NOT EXISTS idx_org_members_role ON organization_members(role);

COMMENT ON TABLE organization_members IS 'Miembros de organizaciones enterprise';
COMMENT ON COLUMN organization_members.role IS 'Rol: owner, admin, member';
COMMENT ON COLUMN organization_members.accepted_at IS 'Fecha en que el usuario aceptó la invitación';

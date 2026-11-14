-- 038_fix_organization_members_structure.sql
-- Corregir la estructura de organization_members para que coincida con el diseño multi-tenant

-- Crear enum org_role si no existe
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'org_role') THEN
        CREATE TYPE org_role AS ENUM ('owner', 'admin', 'member');
    END IF;
END $$;

-- Renombrar organization_id a org_id si existe organization_id
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organization_members' AND column_name = 'organization_id'
    ) THEN
        ALTER TABLE organization_members RENAME COLUMN organization_id TO org_id;
    END IF;
END $$;

-- Cambiar tipo de role a org_role si no es org_role
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organization_members' AND column_name = 'role'
        AND data_type = 'character varying'
    ) THEN
        ALTER TABLE organization_members ALTER COLUMN role TYPE org_role USING role::org_role;
    END IF;
END $$;

-- Agregar columnas faltantes
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organization_members' AND column_name = 'invited_at'
    ) THEN
        ALTER TABLE organization_members ADD COLUMN invited_at TIMESTAMPTZ DEFAULT NOW();
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organization_members' AND column_name = 'accepted_at'
    ) THEN
        ALTER TABLE organization_members ADD COLUMN accepted_at TIMESTAMPTZ;
    END IF;
END $$;

-- Eliminar la columna id si existe (no debería estar en esta tabla)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organization_members' AND column_name = 'id'
    ) THEN
        -- Primero eliminar constraints relacionados con id
        ALTER TABLE organization_members DROP CONSTRAINT IF EXISTS organization_members_pkey;
        ALTER TABLE organization_members DROP COLUMN IF EXISTS id;
    END IF;
END $$;

-- Crear primary key compuesta si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_name = 'organization_members' AND constraint_type = 'PRIMARY KEY'
    ) THEN
        ALTER TABLE organization_members ADD PRIMARY KEY (org_id, user_id);
    END IF;
END $$;

-- Crear foreign key a organizations
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'organization_members_org_id_fkey'
    ) THEN
        ALTER TABLE organization_members 
        ADD CONSTRAINT organization_members_org_id_fkey 
        FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
    END IF;
END $$;

-- Crear foreign key a auth.users
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'organization_members_user_id_fkey'
    ) THEN
        ALTER TABLE organization_members 
        ADD CONSTRAINT organization_members_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
END $$;

-- Crear índices
CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org_id ON organization_members(org_id);
CREATE INDEX IF NOT EXISTS idx_org_members_role ON organization_members(role);

COMMENT ON TABLE organization_members IS 'Miembros de organizaciones enterprise';
COMMENT ON COLUMN organization_members.role IS 'Rol: owner, admin, member';
COMMENT ON COLUMN organization_members.invited_at IS 'Fecha de invitación';
COMMENT ON COLUMN organization_members.accepted_at IS 'Fecha en que el usuario aceptó la invitación';

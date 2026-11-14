-- =====================================================
-- ADAPTACIÓN AL ESQUEMA EXISTENTE DE BYEBUT
-- =====================================================
-- Este script agrega solo las tablas y columnas necesarias
-- sin romper el esquema existente (users, devices, relay_sessions, etc.)

-- =====================================================
-- AGREGAR COLUMNAS A TABLA DEVICES EXISTENTE
-- =====================================================
-- Verificar si las columnas existen antes de agregarlas
DO $$
BEGIN
    -- Agregar organization_id si no existe
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'devices' AND column_name = 'organization_id'
    ) THEN
        ALTER TABLE devices ADD COLUMN organization_id uuid;
    END IF;

    -- Agregar child_id si no existe
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'devices' AND column_name = 'child_id'
    ) THEN
        ALTER TABLE devices ADD COLUMN child_id uuid;
    END IF;
END $$;

-- =====================================================
-- CREAR TABLA PROFILES (extiende auth.users)
-- =====================================================
CREATE TABLE IF NOT EXISTS profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  user_type text check (user_type in ('family', 'corporate')) not null default 'family',
  created_at timestamptz default now()
);

-- =====================================================
-- CREAR TABLA CHILDREN (solo lado familiar)
-- =====================================================
CREATE TABLE IF NOT EXISTS children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references profiles(id) on delete cascade not null,
  name text not null,
  age int,
  device_type text,
  created_at timestamptz default now()
);

-- =====================================================
-- CREAR TABLA ORGANIZATIONS (lado corporativo)
-- =====================================================
CREATE TABLE IF NOT EXISTS organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

-- =====================================================
-- CREAR TABLA ORGANIZATION_MEMBERS
-- =====================================================
CREATE TABLE IF NOT EXISTS organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role text check (role in ('owner', 'admin', 'viewer')) default 'admin',
  created_at timestamptz default now(),
  unique(organization_id, user_id)
);

-- =====================================================
-- CREAR TABLA RULES
-- =====================================================
CREATE TABLE IF NOT EXISTS rules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id), -- familiar
  organization_id uuid references organizations(id), -- corporativo
  name text not null,
  config jsonb,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- =====================================================
-- CREAR TABLA LOCATIONS (multi-sede corporativo)
-- =====================================================
CREATE TABLE IF NOT EXISTS locations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade not null,
  name text not null,
  address text,
  created_at timestamptz default now()
);

-- =====================================================
-- CREAR TABLA ALERTS
-- =====================================================
CREATE TABLE IF NOT EXISTS alerts (
  id uuid primary key default gen_random_uuid(),
  device_id uuid references devices(id) on delete cascade,
  organization_id uuid references organizations(id),
  parent_id uuid references profiles(id),
  alert_type text not null,
  severity text check (severity in ('low', 'medium', 'high')) default 'medium',
  title text not null,
  description text,
  is_resolved boolean default false,
  created_at timestamptz default now()
);

-- =====================================================
-- CREAR TABLA USAGE_LOGS
-- =====================================================
CREATE TABLE IF NOT EXISTS usage_logs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid references devices(id) on delete cascade not null,
  child_id uuid references children(id) on delete set null,
  organization_id uuid references organizations(id),
  date date not null default current_date,
  total_minutes int default 0,
  by_category jsonb,
  created_at timestamptz default now()
);

-- =====================================================
-- CREAR TABLA INVITATIONS
-- =====================================================
CREATE TABLE IF NOT EXISTS invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade not null,
  email text not null,
  role text check (role in ('admin', 'viewer')) default 'admin',
  invited_by uuid references profiles(id),
  status text check (status in ('pending', 'accepted', 'expired')) default 'pending',
  token text unique,
  expires_at timestamptz,
  created_at timestamptz default now()
);

-- =====================================================
-- CREAR TABLA DEVICE_GROUPS
-- =====================================================
CREATE TABLE IF NOT EXISTS device_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade,
  parent_id uuid references profiles(id),
  name text not null,
  created_at timestamptz default now()
);

-- =====================================================
-- ÍNDICES
-- =====================================================
CREATE INDEX IF NOT EXISTS profiles_user_type_idx ON profiles(user_type);
CREATE INDEX IF NOT EXISTS children_parent_id_idx ON children(parent_id);
CREATE INDEX IF NOT EXISTS devices_organization_id_idx ON devices(organization_id);
CREATE INDEX IF NOT EXISTS devices_child_id_idx ON devices(child_id);
CREATE INDEX IF NOT EXISTS organization_members_org_id_idx ON organization_members(organization_id);
CREATE INDEX IF NOT EXISTS organization_members_user_id_idx ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS rules_owner_id_idx ON rules(owner_id);
CREATE INDEX IF NOT EXISTS rules_organization_id_idx ON rules(organization_id);
CREATE INDEX IF NOT EXISTS locations_org_id_idx ON locations(organization_id);
CREATE INDEX IF NOT EXISTS alerts_device_id_idx ON alerts(device_id);
CREATE INDEX IF NOT EXISTS alerts_organization_id_idx ON alerts(organization_id);
CREATE INDEX IF NOT EXISTS alerts_parent_id_idx ON alerts(parent_id);
CREATE INDEX IF NOT EXISTS alerts_is_resolved_idx ON alerts(is_resolved);
CREATE INDEX IF NOT EXISTS alerts_created_at_idx ON alerts(created_at);
CREATE INDEX IF NOT EXISTS usage_logs_device_id_idx ON usage_logs(device_id);
CREATE INDEX IF NOT EXISTS usage_logs_child_id_idx ON usage_logs(child_id);
CREATE INDEX IF NOT EXISTS usage_logs_organization_id_idx ON usage_logs(organization_id);
CREATE INDEX IF NOT EXISTS usage_logs_date_idx ON usage_logs(date);
CREATE INDEX IF NOT EXISTS invitations_org_id_idx ON invitations(organization_id);
CREATE INDEX IF NOT EXISTS invitations_email_idx ON invitations(email);
CREATE INDEX IF NOT EXISTS invitations_token_idx ON invitations(token);
CREATE INDEX IF NOT EXISTS invitations_status_idx ON invitations(status);
CREATE INDEX IF NOT EXISTS device_groups_org_id_idx ON device_groups(organization_id);
CREATE INDEX IF NOT EXISTS device_groups_parent_id_idx ON device_groups(parent_id);

-- =====================================================
-- TABLAS PRINCIPALES - BYEBUT
-- =====================================================

-- Perfiles (extiende auth.users)
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  user_type text check (user_type in ('family', 'corporate')) not null default 'family',
  created_at timestamptz default now()
);

-- Hijos (solo lado familiar)
create table children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references profiles(id) on delete cascade not null,
  name text not null,
  age int,
  device_type text,
  created_at timestamptz default now()
);

-- Dispositivos
create table devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id) on delete cascade, -- familiar
  organization_id uuid, -- corporativo
  child_id uuid references children(id) on delete set null,
  name text,
  status text default 'active',
  created_at timestamptz default now()
);

-- Organizaciones (lado corporativo)
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

-- Miembros de organización
create table organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role text check (role in ('owner', 'admin', 'viewer')) default 'admin',
  created_at timestamptz default now(),
  unique(organization_id, user_id)
);

-- Reglas / Políticas
create table rules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id), -- familiar
  organization_id uuid references organizations(id), -- corporativo
  name text not null,
  config jsonb,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Logs de actividad
create table activity_logs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid references devices(id) on delete cascade,
  organization_id uuid references organizations(id),
  parent_id uuid references profiles(id),
  event_type text,
  description text,
  created_at timestamptz default now()
);

-- =====================================================
-- ÍNDICES PARA OPTIMIZACIÓN
-- =====================================================

create index profiles_user_type_idx on profiles(user_type);
create index children_parent_id_idx on children(parent_id);
create index devices_owner_id_idx on devices(owner_id);
create index devices_organization_id_idx on devices(organization_id);
create index devices_child_id_idx on devices(child_id);
create index organization_members_org_id_idx on organization_members(organization_id);
create index organization_members_user_id_idx on organization_members(user_id);
create index rules_owner_id_idx on rules(owner_id);
create index rules_organization_id_idx on rules(organization_id);
create index activity_logs_device_id_idx on activity_logs(device_id);
create index activity_logs_organization_id_idx on activity_logs(organization_id);
create index activity_logs_parent_id_idx on activity_logs(parent_id);
create index activity_logs_created_at_idx on activity_logs(created_at);

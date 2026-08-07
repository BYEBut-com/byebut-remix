-- =====================================================
-- TABLAS ADICIONALES - BYEBUT
-- =====================================================

-- =====================================================
-- SEDES / LOCATIONS (multi-sede corporativo)
-- =====================================================
create table locations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade not null,
  name text not null,
  address text,
  created_at timestamptz default now()
);

-- =====================================================
-- ALERTAS
-- =====================================================
create table alerts (
  id uuid primary key default gen_random_uuid(),
  device_id uuid references devices(id) on delete cascade,
  organization_id uuid references organizations(id),
  parent_id uuid references profiles(id),
  alert_type text not null, -- 'time_limit', 'blocked_content', 'schedule_violation', etc.
  severity text check (severity in ('low', 'medium', 'high')) default 'medium',
  title text not null,
  description text,
  is_resolved boolean default false,
  created_at timestamptz default now()
);

-- =====================================================
-- USAGE LOGS (tiempo de pantalla)
-- =====================================================
create table usage_logs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid references devices(id) on delete cascade not null,
  child_id uuid references children(id) on delete set null,
  organization_id uuid references organizations(id),
  date date not null default current_date,
  total_minutes int default 0,
  by_category jsonb, -- {"social": 45, "games": 120, "education": 30}
  created_at timestamptz default now()
);

-- =====================================================
-- INVITATIONS (invitar miembros a una organización)
-- =====================================================
create table invitations (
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
-- DEVICE GROUPS (opcional - para agrupar dispositivos)
-- =====================================================
create table device_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade,
  parent_id uuid references profiles(id), -- para familias también
  name text not null,
  created_at timestamptz default now()
);

-- =====================================================
-- ÍNDICES PARA OPTIMIZACIÓN
-- =====================================================

create index locations_org_id_idx on locations(organization_id);
create index alerts_device_id_idx on alerts(device_id);
create index alerts_organization_id_idx on alerts(organization_id);
create index alerts_parent_id_idx on alerts(parent_id);
create index alerts_is_resolved_idx on alerts(is_resolved);
create index alerts_created_at_idx on alerts(created_at);
create index usage_logs_device_id_idx on usage_logs(device_id);
create index usage_logs_child_id_idx on usage_logs(child_id);
create index usage_logs_organization_id_idx on usage_logs(organization_id);
create index usage_logs_date_idx on usage_logs(date);
create index invitations_org_id_idx on invitations(organization_id);
create index invitations_email_idx on invitations(email);
create index invitations_token_idx on invitations(token);
create index invitations_status_idx on invitations(status);
create index device_groups_org_id_idx on device_groups(organization_id);
create index device_groups_parent_id_idx on device_groups(parent_id);

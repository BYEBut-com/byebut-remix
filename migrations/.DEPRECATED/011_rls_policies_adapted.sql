-- =====================================================
-- POLÍTICAS RLS ADAPTADAS AL ESQUEMA EXISTENTE
-- =====================================================

-- =====================================================
-- HABILITAR RLS
-- =====================================================
alter table profiles enable row level security;
alter table children enable row level security;
alter table organizations enable row level security;
alter table organization_members enable row level security;
alter table rules enable row level security;
alter table locations enable row level security;
alter table alerts enable row level security;
alter table usage_logs enable row level security;
alter table invitations enable row level security;
alter table device_groups enable row level security;

-- Devices ya tiene RLS del esquema existente, solo agregamos políticas corporativas
-- =====================================================
-- PROFILES
-- =====================================================
create policy "Users can view own profile"
  on profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on profiles for update
  using (auth.uid() = id);

-- =====================================================
-- CHILDREN (solo el padre)
-- =====================================================
create policy "Parents can manage their children"
  on children for all
  using (auth.uid() = parent_id)
  with check (auth.uid() = parent_id);

-- =====================================================
-- DEVICES (políticas corporativas adicionales)
-- =====================================================
-- Corporativo: miembros de la org pueden ver los dispositivos de su org
create policy "Org members can view org devices"
  on devices for select
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Org admins can manage org devices"
  on devices for all
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  )
  with check (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  );

-- Política para uso de owner_user_id (compatibilidad con esquema existente)
create policy "Users can view devices by owner_user_id"
  on devices for select
  using (owner_user_id = auth.uid());

-- =====================================================
-- ORGANIZATIONS
-- =====================================================
create policy "Members can view their organizations"
  on organizations for select
  using (
    id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Owners can update their organizations"
  on organizations for update
  using (
    id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role = 'owner'
    )
  );

-- =====================================================
-- ORGANIZATION MEMBERS
-- =====================================================
create policy "Members can view members of their orgs"
  on organization_members for select
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Owners and admins can manage members"
  on organization_members for all
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  )
  with check (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  );

-- =====================================================
-- RULES
-- =====================================================
create policy "Family users manage own rules"
  on rules for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "Org members can view org rules"
  on rules for select
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Org admins can manage org rules"
  on rules for all
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  )
  with check (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  );

-- =====================================================
-- AUDIT_LOG (usando tabla existente)
-- =====================================================
-- Política para que usuarios vean su propio audit_log
create policy "Users can view own audit_log"
  on audit_log for select
  using (user_id = auth.uid());

-- Política corporativa para ver audit_log de la organización
create policy "Org members can view org audit_log"
  on audit_log for select
  using (
    user_id in (
      select user_id from organization_members
      where organization_id = (
        select organization_id from organization_members
        where user_id = auth.uid()
      )
    )
  );

-- =====================================================
-- LOCATIONS
-- =====================================================
create policy "Org members can view locations"
  on locations for select
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Org admins can manage locations"
  on locations for all
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  )
  with check (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  );

-- =====================================================
-- ALERTS
-- =====================================================
-- Familiar
create policy "Parents can view their alerts"
  on alerts for select
  using (auth.uid() = parent_id);

create policy "Parents can update their alerts"
  on alerts for update
  using (auth.uid() = parent_id);

-- Corporativo
create policy "Org members can view org alerts"
  on alerts for select
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Org admins can manage org alerts"
  on alerts for all
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  );

-- =====================================================
-- USAGE LOGS
-- =====================================================
create policy "Parents can view their usage logs"
  on usage_logs for select
  using (
    device_id in (
      select id from devices where owner_user_id = auth.uid()
    )
  );

create policy "Org members can view org usage logs"
  on usage_logs for select
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

-- =====================================================
-- INVITATIONS
-- =====================================================
create policy "Org admins can manage invitations"
  on invitations for all
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  )
  with check (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  );

-- Permitir que un usuario vea invitaciones dirigidas a su email
create policy "Users can view invitations sent to them"
  on invitations for select
  using (
    email = (select email from auth.users where id = auth.uid())
  );

-- =====================================================
-- DEVICE GROUPS
-- =====================================================
create policy "Parents can manage their device groups"
  on device_groups for all
  using (auth.uid() = parent_id)
  with check (auth.uid() = parent_id);

create policy "Org members can view org device groups"
  on device_groups for select
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Org admins can manage org device groups"
  on device_groups for all
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  )
  with check (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  );

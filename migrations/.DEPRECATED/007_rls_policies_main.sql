-- =====================================================
-- POLÍTICAS RLS - TABLAS PRINCIPALES
-- =====================================================

-- =====================================================
-- HABILITAR RLS
-- =====================================================
alter table profiles enable row level security;
alter table children enable row level security;
alter table devices enable row level security;
alter table organizations enable row level security;
alter table organization_members enable row level security;
alter table rules enable row level security;
alter table activity_logs enable row level security;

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
-- DEVICES
-- =====================================================
-- Familiar: solo ve sus dispositivos
create policy "Family users manage own devices"
  on devices for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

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
-- ACTIVITY LOGS
-- =====================================================
create policy "Family users view own activity"
  on activity_logs for select
  using (auth.uid() = parent_id);

create policy "Org members view org activity"
  on activity_logs for select
  using (
    organization_id in (
      select organization_id from organization_members
      where user_id = auth.uid()
    )
  );

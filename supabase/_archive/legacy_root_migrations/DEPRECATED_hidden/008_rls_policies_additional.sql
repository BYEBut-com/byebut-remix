-- =====================================================
-- POLÍTICAS RLS - TABLAS ADICIONALES
-- =====================================================

-- =====================================================
-- HABILITAR RLS
-- =====================================================
alter table locations enable row level security;
alter table alerts enable row level security;
alter table usage_logs enable row level security;
alter table invitations enable row level security;
alter table device_groups enable row level security;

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
      select id from devices where owner_id = auth.uid()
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

-- Nota: Solo el sistema (service role) debería insertar usage_logs normalmente.
-- Si querés permitir inserción desde el cliente (no recomendado):
-- create policy "Service role can insert usage logs" on usage_logs for insert with check (true);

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

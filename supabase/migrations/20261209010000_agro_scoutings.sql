create table if not exists agro_scoutings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  field_id uuid references agro_fields(id) on delete set null,
  lot_code text,
  scout_type text not null check (scout_type in ('pest', 'disease', 'weed', 'phenology', 'soil', 'other')),
  category text not null,
  severity text check (severity in ('low', 'medium', 'high', 'critical')),
  incidence_pct numeric(5,2),
  gps_lat double precision not null,
  gps_lng double precision not null,
  gps_accuracy_m double precision,
  notes text,
  photo_url text,
  scout_name text,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_agro_scoutings_org_recorded on agro_scoutings(org_id, recorded_at desc);
create index if not exists idx_agro_scoutings_field_recorded on agro_scoutings(field_id, recorded_at desc);
create index if not exists idx_agro_scoutings_org_type on agro_scoutings(org_id, scout_type);

create table if not exists agro_monitoring_points (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  field_id uuid not null references agro_fields(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('rain_gauge', 'pheromone_trap', 'sticky_trap', 'weather', 'min_soil', 'other')),
  gps_lat double precision not null,
  gps_lng double precision not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_agro_monitoring_points_org on agro_monitoring_points(org_id);
create index if not exists idx_agro_monitoring_points_field on agro_monitoring_points(field_id);

alter table agro_scoutings enable row level security;
alter table agro_monitoring_points enable row level security;

create policy "Users can view scoutings of their organizations"
  on agro_scoutings for select
  using (
    org_id in (
      select org_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Users can insert scoutings in their organizations"
  on agro_scoutings for insert
  with check (
    org_id in (
      select org_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Users can update scoutings of their organizations"
  on agro_scoutings for update
  using (
    org_id in (
      select org_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Users can delete scoutings of their organizations"
  on agro_scoutings for delete
  using (
    org_id in (
      select org_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Users can view monitoring points of their organizations"
  on agro_monitoring_points for select
  using (
    org_id in (
      select org_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Users can insert monitoring points in their organizations"
  on agro_monitoring_points for insert
  with check (
    org_id in (
      select org_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Users can update monitoring points of their organizations"
  on agro_monitoring_points for update
  using (
    org_id in (
      select org_id from organization_members
      where user_id = auth.uid()
    )
  );

create policy "Users can delete monitoring points of their organizations"
  on agro_monitoring_points for delete
  using (
    org_id in (
      select org_id from organization_members
      where user_id = auth.uid()
    )
  );
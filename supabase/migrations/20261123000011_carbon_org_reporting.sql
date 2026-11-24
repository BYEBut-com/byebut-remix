-- Carbon org reporting foundation (2026-11-23)
-- Reporting agregado para verticales School/Enterprise + Scope 1/3 + dual
-- reporting Scope 2 (location vs market-based con RECs/EACs) + forecast.
--
--  * activity_emission_factors: kg CO2e por unidad de actividad
--    (combustible, km, refrigerante, compras, nube) — GHG Protocol
--    enfoque basado en actividad para Scope 1 y 3.
--  * emission_activities: registro de actividades por organización.
--  * energy_attribute_certificates: RECs/GO/I-RECs para market-based.

-- 1) Factores por actividad (kg CO2e / unidad). Seed documentado:
--    DEFRA UK Gov GHG Conversion Factors 2024 + IPCC 2006 GL 2019.
create table if not exists public.activity_emission_factors (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  scope text not null,
  unit text not null,
  factor_kg_co2e_per_unit numeric not null,
  source text not null,
  methodology text not null default 'activity_based',
  valid_from date not null,
  valid_to date,
  notes text,
  created_at timestamptz not null default now(),
  unique (category, unit, valid_from)
);
alter table public.activity_emission_factors enable row level security;
drop policy if exists "service_role_all_activity_emission_factors" on public.activity_emission_factors;
create policy "service_role_all_activity_emission_factors" on public.activity_emission_factors
  for all to service_role using (true) with check (true);

insert into public.activity_emission_factors (category, scope, unit, factor_kg_co2e_per_unit, source, valid_from, notes) values
  -- Scope 1: combustión estacionaria y móvil
  ('stationary_combustion_diesel', 'scope_1', 'litre',   2.68,  'DEFRA_2024', '2024-01-01', 'Diésel promedio con biofuel'),
  ('stationary_combustion_gasoline','scope_1', 'litre',   2.31,  'DEFRA_2024', '2024-01-01', 'Nafta promedio'),
  ('stationary_combustion_natgas',  'scope_1', 'kwh',     0.183, 'IPCC_2006_GL_2019', '2024-01-01', 'Gas natural por kWh de energía'),
  ('mobile_combustion_diesel',      'scope_1', 'litre',   2.68,  'DEFRA_2024', '2024-01-01', 'Flota diésel'),
  ('mobile_combustion_gasoline',    'scope_1', 'litre',   2.31,  'DEFRA_2024', '2024-01-01', 'Flota nafta'),
  ('refrigerants_r410a',            'scope_1', 'kg',      2088,  'IPCC_AR5_GWP', '2024-01-01', 'GWP100 R-410A'),
  -- Scope 2: consumo eléctrico (se multiplica por emission_factors regional)
  ('grid_electricity',              'scope_2', 'kwh',     1.0,   'BYEBUT_GRID_FACTOR', '2024-01-01', 'Factor 1.0 = se aplica emission_factors regional'),
  -- Scope 3: viaje de negocios, commuting, compras, nube
  ('business_travel_flight_domestic','scope_3', 'passenger_km', 0.153, 'DEFRA_2024', '2024-01-01', 'Aviación doméstica economy'),
  ('business_travel_flight_intl',   'scope_3', 'passenger_km', 0.195, 'DEFRA_2024', '2024-01-01', 'Aviación internacional economy'),
  ('commuting_car_petrol',          'scope_3', 'passenger_km', 0.171, 'DEFRA_2024', '2024-01-01', 'Auto nafta promedio'),
  ('purchased_goods_services',      'scope_3', 'usd',     0.5,   'EEIO_ESTIMATE_V1', '2024-01-01', 'Estimación input-output económica — baja confianza'),
  ('cloud_compute',                 'scope_3', 'kwh',     1.0,   'BYEBUT_GRID_FACTOR', '2024-01-01', 'Factor 1.0 = se aplica emission_factors regional'),
  ('waste_landfill',                'scope_3', 'kg',      0.57,  'EPA_WARM_2024', '2024-01-01', 'Residuos sólidos a relleno')
on conflict (category, unit, valid_from) do nothing;

-- 2) Actividades de emisión por organización (inventario real)
create table if not exists public.emission_activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  scope text not null check (scope in ('scope_1','scope_2','scope_3')),
  category text not null,
  activity_value numeric not null,
  activity_unit text not null,
  activity_date date not null,
  factor_kg_co2e_per_unit numeric not null,
  factor_source text not null,
  co2e_kg numeric not null,
  region text,
  source text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.emission_activities enable row level security;
drop policy if exists "service_role_all_emission_activities" on public.emission_activities;
create policy "service_role_all_emission_activities" on public.emission_activities
  for all to service_role using (true) with check (true);
create index if not exists emission_activities_org_idx on public.emission_activities(organization_id);
create index if not exists emission_activities_date_idx on public.emission_activities(activity_date);
create index if not exists emission_activities_scope_idx on public.emission_activities(scope);

-- 3) Certificados de energía renovable (RECs/GO/I-RECs) — dual reporting
create table if not exists public.energy_attribute_certificates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  certificate_type text not null,
  serial_number text,
  volume_mwh numeric not null,
  generation_source text,
  country text,
  vintage_year integer,
  valid_from date,
  valid_to date,
  retired boolean not null default false,
  retired_at timestamptz,
  certificate_url text,
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.energy_attribute_certificates enable row level security;
drop policy if exists "service_role_all_eacs" on public.energy_attribute_certificates;
create policy "service_role_all_eacs" on public.energy_attribute_certificates
  for all to service_role using (true) with check (true);
create index if not exists eacs_org_idx on public.energy_attribute_certificates(organization_id);

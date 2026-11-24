-- Carbon MRV foundation (2026-11-23)
-- Alinea el dominio con GHG Protocol / ISO 14064:
--  * emission_factors: factores de emisión con fuente y vigencia
--    (hoy 0.45/0.42/0.065 estaban hardcodeados y dispersos).
--  * scope en carbon_metrics/carbon_logs/carbon_transactions:
--    screen/device energy = Scope 2 (electricidad comprada);
--    Scope 1 y 3 quedan para futuros conectores.
--  * methodology/vintage en carbon_transactions para trazabilidad
--    estilo CCP (Core Carbon Principles).

-- 1) Factores de emisión de red eléctrica (kg CO2e / kWh), location-based.
--    Valores de referencia públicos (EMBER / IEA); se actualizan por fila,
--    no por código. methodology='location_based_estimate'.
create table if not exists public.emission_factors (
  id uuid primary key default gen_random_uuid(),
  region text not null,
  scope text not null default 'scope_2',
  factor_kg_co2e_per_kwh numeric not null,
  source text not null,
  methodology text not null default 'location_based_estimate',
  valid_from date not null,
  valid_to date,
  notes text,
  created_at timestamptz not null default now(),
  unique (region, valid_from)
);
alter table public.emission_factors enable row level security;
drop policy if exists "service_role_all_emission_factors" on public.emission_factors;
create policy "service_role_all_emission_factors" on public.emission_factors
  for all to service_role using (true) with check (true);

insert into public.emission_factors (region, scope, factor_kg_co2e_per_kwh, source, methodology, valid_from, notes) values
  ('global',      'scope_2', 0.475, 'EMBER_GLOBAL_ELECTRICITY_REVIEW_2024', 'location_based_estimate', '2024-01-01', 'Promedio mundial generación eléctrica'),
  ('latam',       'scope_2', 0.210, 'IEA_WORLTD_ENERGY_BALANCES_2024',     'location_based_estimate', '2024-01-01', 'Latinoamérica: matriz con fuerte componente hidro/renovable'),
  ('europe',      'scope_2', 0.230, 'EMBER_EU_2024',                       'location_based_estimate', '2024-01-01', 'UE promedio en descenso por renovables'),
  ('north_america','scope_2', 0.360, 'IEA_NORTH_AMERICA_2024',             'location_based_estimate', '2024-01-01', 'EEUU+Canadá promedio'),
  ('device_mobile','scope_2', 0.005, 'BYEBUT_DEVICE_TELEMETRY_MODEL_V1',    'device_level_estimate',   '2026-01-01', 'Smartphone pantalla activa ~5W; kWh por hora de uso')
on conflict (region, valid_from) do nothing;

-- 2) scope + procedencia del factor en carbon_metrics (telemetría CO2)
alter table public.carbon_metrics
  add column if not exists scope text not null default 'scope_2',
  add column if not exists emission_factor_kg_per_kwh numeric,
  add column if not exists emission_factor_source text;

create index if not exists carbon_metrics_scope_idx on public.carbon_metrics(scope);

-- 3) carbon_logs: scope en metadata jsonb ya existe; se estandariza la key
--    'scope' dentro de metadata sin tocar el schema (metadata es jsonb).

-- 4) carbon_transactions: trazabilidad tipo CCP
alter table public.carbon_transactions
  add column if not exists scope text,
  add column if not exists methodology text,
  add column if not exists vintage_year integer;

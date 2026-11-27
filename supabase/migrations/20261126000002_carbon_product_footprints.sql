-- Product carbon footprint (CBAM readiness / ISO 14067 lite) — 2026-11-26
--
-- CBAM (CBAM regulation (EU) 2023/956) exige a importadores declarar
-- emisiones embebidas por tonelada de producto (cemento, acero, aluminio,
-- fertilizantes, electricidad, hidrógeno). ISO 14067 define la huella de
-- producto por unidad funcional con inventario de ciclo de vida.
--
-- Modelo:
--   product_definitions        - el producto declarado (SKU, unidad funcional,
--                                categoría CBAM opcional, país de producción)
--   product_footprint_items    - insumos por unidad funcional (materiales,
--                                electricidad, proceso, transporte) con factor
--                                de emisión snapshot + metodología
--
-- Reglas de honestidad (mismas que el resto del dominio):
--   - Los factores se guardan con snapshot (valor + fuente + metodología) —
--     el reporte es trazable aunque el catálogo cambie.
--   - Ítems tipo 'electricity' se re-evalúan al reportar con el factor de red
--     regional vigente (location-based) y EACs de la org (market-based),
--     igual que el dual reporting Scope 2 del inventario.
--   - cbam_verified queda false hasta atestación; nunca se declara
--     "CBAM-compliant" — solo "datos declarados con metodología X".

create table if not exists public.product_definitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  name text not null,
  sku text,
  functional_unit text not null default 'unit',
  cbam_goods_category text,
  country_of_production text,
  declared_output_quantity numeric,
  declared_output_unit text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.product_definitions enable row level security;
drop policy if exists "service_role_all_product_definitions" on public.product_definitions;
create policy "service_role_all_product_definitions" on public.product_definitions
  for all to service_role using (true) with check (true);
create index if not exists product_definitions_org_idx on public.product_definitions(organization_id);

create table if not exists public.product_footprint_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.product_definitions(id) on delete cascade,
  organization_id uuid not null,
  item_type text not null check (item_type in ('material','electricity','process','transport','other')),
  scope_class text not null default 'other'
    check (scope_class in ('direct','indirect_electricity','precursor','other')),
  description text not null,
  quantity_per_functional_unit numeric not null,
  unit text not null,
  emission_factor_kg_co2e_per_unit numeric,
  factor_source text,
  factor_methodology text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.product_footprint_items enable row level security;
drop policy if exists "service_role_all_product_footprint_items" on public.product_footprint_items;
create policy "service_role_all_product_footprint_items" on public.product_footprint_items
  for all to service_role using (true) with check (true);
create index if not exists product_footprint_items_product_idx on public.product_footprint_items(product_id);
create index if not exists product_footprint_items_org_idx on public.product_footprint_items(organization_id);

-- Custody Scan-Chain — dominio logístico/custodia por eventos de escaneo.
-- Diseño: docs/CUSTODY_SCAN_CHAIN_DESIGN.md
-- Cadena de custodia POR SHIPMENT: cada evento lleva seq + prev_hash +
-- payload_hash + event_hash (sha256). El head se ancla en L1 periódicamente.

CREATE TABLE IF NOT EXISTS carriers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'courier',           -- courier|postal|customs|warehouse|fleet
  api_key_id UUID,                                -- referencia lógica a api_keys
  config JSONB NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_carriers_org ON carriers(org_id);

CREATE TABLE IF NOT EXISTS shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  tracking_number TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'package',           -- package|letter|pallet|document|vehicle
  description TEXT,
  origin JSONB,
  destination JSONB,
  mode TEXT NOT NULL DEFAULT 'road',               -- road|air|sea|rail|courier
  carrier_id UUID REFERENCES carriers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'created',
  weight_kg NUMERIC,
  volume_m3 NUMERIC,
  declared_value NUMERIC,
  currency TEXT DEFAULT 'UYU',
  metadata JSONB NOT NULL DEFAULT '{}',
  head_hash TEXT,                                  -- event_hash del último evento (para anclaje L1)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, tracking_number)
);
CREATE INDEX IF NOT EXISTS idx_shipments_org ON shipments(org_id);
CREATE INDEX IF NOT EXISTS idx_shipments_tracking ON shipments(tracking_number);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments(org_id, status);

CREATE TABLE IF NOT EXISTS custody_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  seq INT NOT NULL,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL,                       -- device|user|api_key|webhook|system
  actor_id TEXT NOT NULL,
  location JSONB,
  section TEXT,
  quantity NUMERIC,
  condition TEXT,
  notes TEXT,
  payload_hash TEXT NOT NULL,
  prev_hash TEXT,
  event_hash TEXT NOT NULL,
  l1_anchor TEXT,
  anomalies JSONB NOT NULL DEFAULT '[]',
  occurred_at TIMESTAMPTZ,                        -- timestamp declarado del evento (created_at es el de ingesta)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shipment_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_custody_events_shipment ON custody_events(shipment_id, seq);
CREATE INDEX IF NOT EXISTS idx_custody_events_hash ON custody_events(event_hash);
CREATE INDEX IF NOT EXISTS idx_custody_events_type ON custody_events(event_type);
CREATE INDEX IF NOT EXISTS idx_custody_events_created ON custody_events(created_at DESC);

CREATE TABLE IF NOT EXISTS co2_legs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  from_event_id UUID REFERENCES custody_events(id) ON DELETE SET NULL,
  to_event_id UUID REFERENCES custody_events(id) ON DELETE SET NULL,
  mode TEXT NOT NULL,
  distance_km NUMERIC NOT NULL,
  co2_kg NUMERIC NOT NULL,
  factor_source TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_co2_legs_shipment ON co2_legs(shipment_id);

CREATE TABLE IF NOT EXISTS co2_factors (
  mode TEXT NOT NULL,                             -- road|air|sea|rail|courier|van
  vehicle_class TEXT NOT NULL DEFAULT 'default',
  co2_kg_per_km NUMERIC NOT NULL,
  source TEXT NOT NULL,                           -- DEFRA|ICAO|local
  valid_from DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_to DATE,
  PRIMARY KEY (mode, vehicle_class, valid_from)
);

CREATE TABLE IF NOT EXISTS custody_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  event_id UUID REFERENCES custody_events(id) ON DELETE SET NULL,
  rule TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'warn',          -- info|warn|crit
  detail JSONB NOT NULL DEFAULT '{}',
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_custody_flags_shipment ON custody_flags(shipment_id);
CREATE INDEX IF NOT EXISTS idx_custody_flags_open ON custody_flags(shipment_id) WHERE resolved_at IS NULL;

-- RLS: mismos patrones que vertical_hub_items (org membership)
ALTER TABLE carriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE custody_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE co2_legs ENABLE ROW LEVEL SECURITY;
ALTER TABLE co2_factors ENABLE ROW LEVEL SECURITY;
ALTER TABLE custody_flags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org members read carriers" ON carriers FOR SELECT TO authenticated
  USING (org_id IN (SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL));
CREATE POLICY "org members insert carriers" ON carriers FOR INSERT TO authenticated
  WITH CHECK (org_id IN (SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL));
CREATE POLICY "org members update carriers" ON carriers FOR UPDATE TO authenticated
  USING (org_id IN (SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL));

CREATE POLICY "org members read shipments" ON shipments FOR SELECT TO authenticated
  USING (org_id IN (SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL));
CREATE POLICY "org members insert shipments" ON shipments FOR INSERT TO authenticated
  WITH CHECK (org_id IN (SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL));
CREATE POLICY "org members update shipments" ON shipments FOR UPDATE TO authenticated
  USING (org_id IN (SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL));

CREATE POLICY "org members read custody_events" ON custody_events FOR SELECT TO authenticated
  USING (shipment_id IN (SELECT id FROM public.shipments WHERE org_id IN (
    SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL)));
CREATE POLICY "org members insert custody_events" ON custody_events FOR INSERT TO authenticated
  WITH CHECK (shipment_id IN (SELECT id FROM public.shipments WHERE org_id IN (
    SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL)));

CREATE POLICY "org members read co2" ON co2_legs FOR SELECT TO authenticated
  USING (shipment_id IN (SELECT id FROM public.shipments WHERE org_id IN (
    SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL)));
CREATE POLICY "org members insert co2" ON co2_legs FOR INSERT TO authenticated
  WITH CHECK (shipment_id IN (SELECT id FROM public.shipments WHERE org_id IN (
    SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL)));

CREATE POLICY "co2_factors readable" ON co2_factors FOR SELECT TO authenticated USING (true);

CREATE POLICY "org members read flags" ON custody_flags FOR SELECT TO authenticated
  USING (shipment_id IN (SELECT id FROM public.shipments WHERE org_id IN (
    SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL)));
CREATE POLICY "org members insert flags" ON custody_flags FOR INSERT TO authenticated
  WITH CHECK (shipment_id IN (SELECT id FROM public.shipments WHERE org_id IN (
    SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL)));
CREATE POLICY "org members update flags" ON custody_flags FOR UPDATE TO authenticated
  USING (shipment_id IN (SELECT id FROM public.shipments WHERE org_id IN (
    SELECT org_id FROM public.organization_members WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL)));

-- Factores CO2 semilla (DEFRA 2024 / ICAO approximations, kg CO2 por km)
INSERT INTO co2_factors (mode, vehicle_class, co2_kg_per_km, source) VALUES
  ('road', 'diesel_truck', 0.1070, 'DEFRA-2024'),
  ('road', 'electric_truck', 0.0270, 'DEFRA-2024'),
  ('road', 'van', 0.1920, 'DEFRA-2024'),
  ('road', 'car', 0.1710, 'DEFRA-2024'),
  ('courier', 'motorcycle', 0.1030, 'DEFRA-2024'),
  ('courier', 'bicycle', 0.0000, 'local'),
  ('courier', 'foot', 0.0000, 'local'),
  ('air', 'freight', 0.6020, 'ICAO'),
  ('sea', 'container_ship', 0.0080, 'ICAO'),
  ('rail', 'diesel', 0.0220, 'DEFRA-2024'),
  ('rail', 'electric', 0.0040, 'DEFRA-2024')
ON CONFLICT DO NOTHING;

-- Agro Hub: campos, lecturas de sensores y trazabilidad
-- Complementa agro_items (registros genéricos) con entidades de dominio real.

-- Campos productivos de la organización
CREATE TABLE IF NOT EXISTS agro_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  crop_type TEXT,
  variety TEXT,
  hectares NUMERIC(12, 2),
  lat NUMERIC(9, 6),
  lng NUMERIC(9, 6),
  season TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'fallow', 'harvested', 'inactive')),
  yield_estimate NUMERIC(14, 2),
  planted_at DATE,
  expected_harvest_at DATE,
  data JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agro_fields_org_id ON agro_fields(org_id);
CREATE INDEX IF NOT EXISTS idx_agro_fields_status ON agro_fields(status);

ALTER TABLE agro_fields ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org agro fields" ON agro_fields
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org agro fields" ON agro_fields
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can update their org agro fields" ON agro_fields
  FOR UPDATE TO authenticated
  USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ))
  WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can delete their org agro fields" ON agro_fields
  FOR DELETE TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

-- Lecturas de sensores / variables de campo (suelo, clima local, NDVI, etc.)
-- source: 'manual' (carga por UI), 'device' (device-agent/edge), 'api' (estaciones)
CREATE TABLE IF NOT EXISTS agro_sensor_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  field_id UUID REFERENCES agro_fields(id) ON DELETE SET NULL,
  device_id TEXT,
  metric TEXT NOT NULL,
  value NUMERIC(14, 4) NOT NULL,
  unit TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agro_readings_org_id ON agro_sensor_readings(org_id);
CREATE INDEX IF NOT EXISTS idx_agro_readings_field_id ON agro_sensor_readings(field_id);
CREATE INDEX IF NOT EXISTS idx_agro_readings_metric ON agro_sensor_readings(org_id, metric, recorded_at DESC);

ALTER TABLE agro_sensor_readings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org agro readings" ON agro_sensor_readings
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org agro readings" ON agro_sensor_readings
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can delete their org agro readings" ON agro_sensor_readings
  FOR DELETE TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

-- Trazabilidad: eventos por lote (siembra, riego, tratamiento, cosecha, envío, venta)
CREATE TABLE IF NOT EXISTS agro_trace_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lot_code TEXT NOT NULL,
  field_id UUID REFERENCES agro_fields(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  notes TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data JSONB NOT NULL DEFAULT '{}',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agro_trace_org_id ON agro_trace_events(org_id);
CREATE INDEX IF NOT EXISTS idx_agro_trace_lot ON agro_trace_events(org_id, lot_code, occurred_at DESC);

ALTER TABLE agro_trace_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org agro trace" ON agro_trace_events
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org agro trace" ON agro_trace_events
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can update their org agro trace" ON agro_trace_events
  FOR UPDATE TO authenticated
  USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ))
  WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

-- RF Sensing / SDR: dispositivos, lecturas de espectro y snapshots.
-- Vertical propuesto en docs/RF_SENSING.md — recepción pasiva únicamente.

-- Dispositivos SDR registrados por la organización (dongles RTL-SDR, etc.)
CREATE TABLE IF NOT EXISTS rf_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sdr_model TEXT,
  antenna TEXT,
  capabilities JSONB NOT NULL DEFAULT '{}',
  location TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'error')),
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rf_devices_org_id ON rf_devices(org_id);

ALTER TABLE rf_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org rf devices" ON rf_devices
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org rf devices" ON rf_devices
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can update their org rf devices" ON rf_devices
  FOR UPDATE TO authenticated
  USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ))
  WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can delete their org rf devices" ON rf_devices
  FOR DELETE TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

-- Lecturas demoduladas: una fila por evento RF decodificado
-- (protocolo rtl_433/ADS-B/AIS, métrica, valor). value_num para métricas
-- cuantitativas; value_text para payloads JSON cortos (posición, callsign).
CREATE TABLE IF NOT EXISTS rf_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  device_id UUID REFERENCES rf_devices(id) ON DELETE SET NULL,
  device_label TEXT,
  band_mhz NUMERIC(12, 3),
  protocol TEXT NOT NULL,
  source_id TEXT,
  metric TEXT,
  value_num NUMERIC(14, 4),
  value_text TEXT,
  unit TEXT,
  confidence NUMERIC(4, 3),
  raw JSONB,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'device' CHECK (source IN ('device', 'sim', 'api', 'manual')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rf_readings_org_id ON rf_readings(org_id);
CREATE INDEX IF NOT EXISTS idx_rf_readings_protocol ON rf_readings(org_id, protocol, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_rf_readings_band ON rf_readings(org_id, band_mhz, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_rf_readings_recorded ON rf_readings(org_id, recorded_at DESC);

ALTER TABLE rf_readings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org rf readings" ON rf_readings
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org rf readings" ON rf_readings
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can delete their org rf readings" ON rf_readings
  FOR DELETE TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

-- Snapshots de espectro: bins de potencia por centro/spans (para detección
-- de portadoras nuevas y análisis del swarm — ver docs/RF_SENSING.md §7).
CREATE TABLE IF NOT EXISTS rf_spectrum_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  device_id UUID REFERENCES rf_devices(id) ON DELETE SET NULL,
  center_mhz NUMERIC(12, 3) NOT NULL,
  span_mhz NUMERIC(10, 3) NOT NULL,
  bin_count INT NOT NULL,
  bins JSONB NOT NULL,
  peak_mhz NUMERIC(12, 3),
  noise_floor_dbm NUMERIC(8, 2),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rf_spectrum_org_id ON rf_spectrum_snapshots(org_id);
CREATE INDEX IF NOT EXISTS idx_rf_spectrum_device ON rf_spectrum_snapshots(org_id, device_id, recorded_at DESC);

ALTER TABLE rf_spectrum_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their org rf spectrum" ON rf_spectrum_snapshots
  FOR SELECT TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can insert their org rf spectrum" ON rf_spectrum_snapshots
  FOR INSERT TO authenticated WITH CHECK (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

CREATE POLICY "Users can delete their org rf spectrum" ON rf_spectrum_snapshots
  FOR DELETE TO authenticated USING (org_id IN (
    SELECT org_id FROM public.organization_members
    WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
  ));

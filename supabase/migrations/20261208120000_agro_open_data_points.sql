-- Agro Hub: serie temporal de open data agropecuario (datos nacionales públicos)
-- A diferencia de agro_sensor_readings (datos de la org), esta tabla guarda
-- series históricas de fuentes públicas (INIA, INUMET, MGAP/DIEA, DICOSE,
-- World Bank, granos.uy, UruguayAPI, datosuruguay) para gráficos de historia.
-- No tiene org_id: los datos son nacionales y públicos; la escritura es
-- solo service_role (vía supabaseAdmin), la lectura authenticated.

CREATE TABLE IF NOT EXISTS agro_open_data_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL,                    -- 'wb' | 'granos_uy' | 'cattle_acg' | 'land_diea' | 'inia_station' | 'inia_gras' | 'dicose' | 'datosuruguay' | 'inumet'
  metric TEXT NOT NULL,                    -- 'grain_price' | 'precip_mm' | 'agro_gdp_usd' | ...
  dims JSONB NOT NULL DEFAULT '{}',        -- {grain:'Soja'} | {dept:15} | {station:'le'} | {cell_lat,cell_lng} | {series:'nominal'}
  series_key TEXT NOT NULL,                -- hash estable: source|metric|dims canónico (para upsert)
  value DOUBLE PRECISION,
  unit TEXT,
  period_start DATE,
  period_end DATE,
  payload JSONB,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upsert idempotente por serie + período
CREATE UNIQUE INDEX IF NOT EXISTS uq_agro_open_data_points_series_period
  ON agro_open_data_points (series_key, period_start);

CREATE INDEX IF NOT EXISTS idx_agro_open_data_points_source_metric
  ON agro_open_data_points (source, metric);

CREATE INDEX IF NOT EXISTS idx_agro_open_data_points_period
  ON agro_open_data_points (period_start);

ALTER TABLE agro_open_data_points ENABLE ROW LEVEL SECURITY;

-- Lectura para cualquier usuario autenticado (datos públicos nacionales)
CREATE POLICY "Authenticated users can read agro open data points" ON agro_open_data_points
  FOR SELECT TO authenticated USING (true);

-- Sin políticas INSERT/UPDATE/DELETE para authenticated: solo service_role escribe.

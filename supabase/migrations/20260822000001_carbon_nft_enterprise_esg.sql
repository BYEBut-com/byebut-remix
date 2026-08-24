-- ============================================================
-- ByeBut Carbon NFT — Migración: Tablas ESG y Enterprise
-- ============================================================
-- Ejecutar en Supabase SQL Editor o via CLI:
--   supabase db push
--
-- Tablas creadas:
--   1. esg_reports              → Registro de certificados ESG generados
--   2. enterprise_nft_assignments → Asignaciones B2B (empleado → tokenId)
--   3. carbon_nft_yield_logs    → Log de distribuciones de yield (si no existe)
-- ============================================================

-- ─── 1. ESG Reports ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS esg_reports (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  period_start    TIMESTAMPTZ NOT NULL,
  period_end      TIMESTAMPTZ NOT NULL,
  period_label    TEXT NOT NULL,                    -- "Agosto 2026", "Q3 2026", etc.
  report_type     TEXT NOT NULL DEFAULT 'monthly',  -- monthly | quarterly | annual
  co2_kg          NUMERIC(12, 4) NOT NULL DEFAULT 0,
  energy_kwh      NUMERIC(12, 4) NOT NULL DEFAULT 0,
  miners_count    INTEGER NOT NULL DEFAULT 0,
  yield_usd       NUMERIC(12, 4) NOT NULL DEFAULT 0,
  report_hash     TEXT NOT NULL,                    -- SHA-256 del contenido
  verification_url TEXT,                            -- URL pública de verificación
  pdf_url         TEXT,                             -- URL del PDF (si se guarda en R2)
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_esg_reports_org_id ON esg_reports(org_id);
CREATE INDEX IF NOT EXISTS idx_esg_reports_user_id ON esg_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_esg_reports_period ON esg_reports(period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_esg_reports_hash ON esg_reports(report_hash);

-- RLS: solo el owner de la org puede ver sus reportes
ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "esg_reports_owner_select" ON esg_reports
  FOR SELECT
  USING (
    auth.uid() = user_id
    OR auth.uid() IN (
      SELECT owner_id FROM organizations WHERE id = org_id
    )
  );

CREATE POLICY "esg_reports_owner_insert" ON esg_reports
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION update_esg_reports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_esg_reports_updated_at
  BEFORE UPDATE ON esg_reports
  FOR EACH ROW EXECUTE FUNCTION update_esg_reports_updated_at();


-- ─── 2. Enterprise NFT Assignments ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS enterprise_nft_assignments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID REFERENCES organizations(id) ON DELETE CASCADE,
  employee_name   TEXT NOT NULL,
  employee_email  TEXT,
  wallet_address  TEXT NOT NULL,
  token_id        TEXT NOT NULL,
  co2_grams       NUMERIC(12, 2) NOT NULL DEFAULT 0,
  minted_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_enterprise_nft_org_id ON enterprise_nft_assignments(org_id);
CREATE INDEX IF NOT EXISTS idx_enterprise_nft_wallet ON enterprise_nft_assignments(wallet_address);
CREATE INDEX IF NOT EXISTS idx_enterprise_nft_token ON enterprise_nft_assignments(token_id);

-- RLS
ALTER TABLE enterprise_nft_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "enterprise_nft_org_select" ON enterprise_nft_assignments
  FOR SELECT
  USING (
    auth.uid() IN (
      SELECT owner_id FROM organizations WHERE id = org_id
    )
  );

CREATE POLICY "enterprise_nft_org_insert" ON enterprise_nft_assignments
  FOR INSERT
  WITH CHECK (
    auth.uid() IN (
      SELECT owner_id FROM organizations WHERE id = org_id
    )
  );


-- ─── 3. Carbon NFT Yield Logs (si no existe aún) ─────────────────────────────

CREATE TABLE IF NOT EXISTS carbon_nft_yield_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  token_id        TEXT NOT NULL,
  yield_co2_kg    NUMERIC(12, 6) NOT NULL DEFAULT 0,
  yield_usd       NUMERIC(12, 6) NOT NULL DEFAULT 0,
  claimed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tx_hash         TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_yield_logs_user_id ON carbon_nft_yield_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_yield_logs_token_id ON carbon_nft_yield_logs(token_id);
CREATE INDEX IF NOT EXISTS idx_yield_logs_claimed_at ON carbon_nft_yield_logs(claimed_at);

ALTER TABLE carbon_nft_yield_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "yield_logs_owner_select" ON carbon_nft_yield_logs
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "yield_logs_service_insert" ON carbon_nft_yield_logs
  FOR INSERT
  WITH CHECK (true);  -- El service role lo inserta vía supabaseAdmin


-- ─── Comentarios de tabla ─────────────────────────────────────────────────────

COMMENT ON TABLE esg_reports IS 'Certificados ESG generados por usuarios/organizaciones de ByeBut Carbon NFT';
COMMENT ON TABLE enterprise_nft_assignments IS 'Asignaciones de Carbon Miners a empleados via el Portal B2B Enterprise';
COMMENT ON TABLE carbon_nft_yield_logs IS 'Log diario de distribución de yield del cron nftYieldDistributionCron';

-- 032_esg_reports.sql
-- Tabla de reportes ESG para organizaciones
-- Datos 100% reales – sin mocks – multi-tenant

CREATE TABLE IF NOT EXISTS esg_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_co2_kg DECIMAL(10,2) DEFAULT 0,
  carbon_credits_generated DECIMAL(10,2) DEFAULT 0,
  report_json JSONB DEFAULT '{}',
  generated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_esg_reports_org_period ON esg_reports(org_id, period_start DESC);
CREATE INDEX IF NOT EXISTS idx_esg_reports_period ON esg_reports(period_start DESC);

COMMENT ON TABLE esg_reports IS 'Reportes ESG generados para organizaciones';
COMMENT ON COLUMN esg_reports.total_co2_kg IS 'Total CO₂ evitado en el período (kg)';
COMMENT ON COLUMN esg_reports.carbon_credits_generated IS 'Créditos de carbono generados';
COMMENT ON COLUMN esg_reports.report_json IS 'Reporte completo en JSON';

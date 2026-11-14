-- 031_organization_metrics.sql
-- Tabla de métricas de organizaciones (CO₂, screen time, burnout, focus)
-- Datos 100% reales – sin mocks – multi-tenant

CREATE TABLE IF NOT EXISTS organization_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  co2_kg DECIMAL(10,2) DEFAULT 0,
  screen_time_hours DECIMAL(10,2) DEFAULT 0,
  burnout_risk_score DECIMAL(5,2) CHECK (burnout_risk_score BETWEEN 0 AND 100),
  focus_score DECIMAL(5,2) CHECK (focus_score BETWEEN 0 AND 100),
  active_devices INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(org_id, date)
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_org_metrics_org_date ON organization_metrics(org_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_org_metrics_date ON organization_metrics(date DESC);

COMMENT ON TABLE organization_metrics IS 'Métricas diarias de organizaciones (CO₂, screen time, burnout, focus)';
COMMENT ON COLUMN organization_metrics.co2_kg IS 'CO₂ evitado en kg (calculado por agente CO₂ del Rust sidecar)';
COMMENT ON COLUMN organization_metrics.burnout_risk_score IS 'Score de riesgo de burnout (0-100)';
COMMENT ON COLUMN organization_metrics.focus_score IS 'Score de enfoque (0-100)';

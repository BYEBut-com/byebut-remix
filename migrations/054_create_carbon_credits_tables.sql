-- 054_create_carbon_credits_tables.sql
-- Crear tablas para el sistema de créditos de carbono

-- Tabla de compras de créditos de carbono
CREATE TABLE IF NOT EXISTS carbon_purchases (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  total_tons DECIMAL(10, 2) NOT NULL,
  total_price DECIMAL(12, 2) NOT NULL,
  currency VARCHAR(3) DEFAULT 'USD',
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  purchased_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  credits_data JSONB DEFAULT '{}',
  retirement_certificates TEXT[],
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Tabla de reportes ESG
CREATE TABLE IF NOT EXISTS esg_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start TIMESTAMP WITH TIME ZONE NOT NULL,
  period_end TIMESTAMP WITH TIME ZONE NOT NULL,
  carbon_savings_tons DECIMAL(10, 2) DEFAULT 0,
  credits_retired_tons DECIMAL(10, 2) DEFAULT 0,
  total_value_usd DECIMAL(12, 2) DEFAULT 0,
  certification_url TEXT,
  report_data JSONB DEFAULT '{}',
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  metadata JSONB DEFAULT '{}'
);

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_org_id ON carbon_purchases(org_id);
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_status ON carbon_purchases(status);
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_purchased_at ON carbon_purchases(purchased_at DESC);

CREATE INDEX IF NOT EXISTS idx_esg_reports_org_id ON esg_reports(org_id);
CREATE INDEX IF NOT EXISTS idx_esg_reports_period ON esg_reports(period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_esg_reports_generated_at ON esg_reports(generated_at DESC);

-- Comentarios
COMMENT ON TABLE carbon_purchases IS 'Compras de créditos de carbono para organizaciones';
COMMENT ON COLUMN carbon_purchases.org_id IS 'ID de la organización';
COMMENT ON COLUMN carbon_purchases.total_tons IS 'Total de toneladas de CO2e compradas';
COMMENT ON COLUMN carbon_purchases.total_price IS 'Precio total de la compra';
COMMENT ON COLUMN carbon_purchases.retirement_certificates IS 'URLs de certificados de retiro de créditos';

COMMENT ON TABLE esg_reports IS 'Reportes ESG con certificación de créditos de carbono';
COMMENT ON COLUMN esg_reports.org_id IS 'ID de la organización';
COMMENT ON COLUMN esg_reports.carbon_savings_tons IS 'Toneladas de CO2e ahorradas en el período';
COMMENT ON COLUMN esg_reports.credits_retired_tons IS 'Toneladas de créditos retirados en el período';
COMMENT ON COLUMN esg_reports.certification_url IS 'URL del certificado de verificación';

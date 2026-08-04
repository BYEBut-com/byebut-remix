-- 057_create_carbon_purchases_table.sql
-- Crear tabla de compras de créditos de carbono (esg_reports ya existe)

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

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_org_id ON carbon_purchases(org_id);
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_status ON carbon_purchases(status);
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_purchased_at ON carbon_purchases(purchased_at DESC);

-- Comentarios
COMMENT ON TABLE carbon_purchases IS 'Compras de créditos de carbono para organizaciones';
COMMENT ON COLUMN carbon_purchases.org_id IS 'ID de la organización';
COMMENT ON COLUMN carbon_purchases.total_tons IS 'Total de toneladas de CO2e compradas';
COMMENT ON COLUMN carbon_purchases.total_price IS 'Precio total de la compra';
COMMENT ON COLUMN carbon_purchases.retirement_certificates IS 'URLs de certificados de retiro de créditos';

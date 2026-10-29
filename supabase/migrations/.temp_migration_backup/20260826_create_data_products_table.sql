-- ============================================================================
-- TABLA: data_products
-- Propósito: Monetización de insights y tendencias generadas por Swarm AI
-- Fecha: 2026-08-26
-- ============================================================================

-- Enum para tipos de productos de datos
CREATE TYPE data_product_type AS ENUM (
  'benchmark_report',      -- Comparativas de industria
  'trend_analysis',        -- Análisis de tendencias de uso
  'wellness_insights',     -- Insights de bienestar digital
  'co2_impact_report',     -- Reportes de impacto ambiental
  'compliance_audit',      -- Auditorías de cumplimiento
  'predictive_model'       -- Modelos predictivos de comportamiento
);

-- Enum para niveles de agregación (anonimización)
CREATE TYPE aggregation_level AS ENUM (
  'individual',            -- Datos individuales (requiere consentimiento explícito)
  'k_5',                   -- k-anonimato nivel 5 (mínimo 5 usuarios)
  'k_10',                  -- k-anonimato nivel 10
  'k_50',                  -- k-anonimato nivel 50
  'k_100',                 -- k-anonimato nivel 100 (máxima privacidad)
  'aggregate_only'         -- Solo agregados estadísticos
);

-- Enum para estados del producto
CREATE TYPE data_product_status AS ENUM (
  'generating',            -- En proceso de generación
  'ready',                 -- Listo para venta
  'sold',                  -- Vendido
  'expired',               -- Expirado (datos ya no relevantes)
  'archived'               -- Archivado
);

-- Tabla principal de productos de datos
CREATE TABLE IF NOT EXISTS data_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Metadatos del producto
  product_type data_product_type NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  aggregation_level aggregation_level NOT NULL DEFAULT 'k_10',
  
  -- Información temporal
  data_period_start TIMESTAMP WITH TIME ZONE NOT NULL,
  data_period_end TIMESTAMP WITH TIME ZONE NOT NULL,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  
  -- Metadatos técnicos
  source_tables TEXT[],                    -- Tablas fuente utilizadas
  anonymization_method VARCHAR(100),       -- Método de anonimización aplicado
  sample_size INTEGER,                     -- Cantidad de registros en la muestra
  confidence_score DECIMAL(5,2),           -- Nivel de confianza estadística (0-100)
  
  -- Información de negocio
  base_price_usd DECIMAL(10,2) NOT NULL,
  currency VARCHAR(3) DEFAULT 'USD',
  license_type VARCHAR(50) DEFAULT 'single_use', -- 'single_use', 'unlimited', 'time_limited'
  
  -- Almacenamiento del producto
  file_url TEXT,                           -- URL al archivo generado (S3/Supabase Storage)
  file_format VARCHAR(20) DEFAULT 'json',  -- 'json', 'csv', 'pdf', 'parquet'
  file_size_bytes BIGINT,
  checksum_sha256 VARCHAR(64),             -- Hash para verificar integridad
  
  -- Control de acceso
  visibility VARCHAR(20) DEFAULT 'private', -- 'private', 'marketplace', 'public'
  allowed_buyer_types TEXT[],              -- ['enterprise', 'research', 'government']
  requires_nda BOOLEAN DEFAULT FALSE,
  
  -- Estado y auditoría
  status data_product_status DEFAULT 'generating',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Metadatos adicionales (JSON flexible)
  metadata JSONB DEFAULT '{}'::jsonb,
  
  -- Constraints
  CONSTRAINT valid_period CHECK (data_period_end > data_period_start),
  CONSTRAINT valid_price CHECK (base_price_usd >= 0),
  CONSTRAINT valid_confidence CHECK (confidence_score >= 0 AND confidence_score <= 100)
);

-- Tabla de ventas de productos de datos
CREATE TABLE IF NOT EXISTS data_product_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES data_products(id) ON DELETE CASCADE,
  
  -- Información del comprador
  buyer_organization_id UUID REFERENCES organizations(id),
  buyer_contact_email VARCHAR(255) NOT NULL,
  buyer_company_name VARCHAR(255),
  buyer_industry VARCHAR(100),
  
  -- Transacción
  sale_price_usd DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(50),              -- 'stripe', 'mercadopago', 'crypto', 'invoice'
  payment_status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'completed', 'refunded'
  payment_reference VARCHAR(255),          -- ID de transacción externa
  
  -- Acceso y entrega
  access_granted_at TIMESTAMP WITH TIME ZONE,
  download_url TEXT,                       -- URL temporal de descarga (con expiración)
  download_expires_at TIMESTAMP WITH TIME ZONE,
  download_count INTEGER DEFAULT 0,
  max_downloads INTEGER DEFAULT 3,
  
  -- Legal y cumplimiento
  nda_signed_at TIMESTAMP WITH TIME ZONE,
  nda_document_url TEXT,
  terms_accepted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  
  -- Auditoría
  sold_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  metadata JSONB DEFAULT '{}'::jsonb,
  
  CONSTRAINT valid_sale_price CHECK (sale_price_usd > 0)
);

-- Tabla de suscripciones a productos de datos recurrentes
CREATE TABLE IF NOT EXISTS data_product_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  subscriber_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_type data_product_type NOT NULL,
  aggregation_level aggregation_level NOT NULL,
  
  -- Configuración de la suscripción
  frequency VARCHAR(20) NOT NULL,          -- 'weekly', 'monthly', 'quarterly'
  auto_delivery BOOLEAN DEFAULT TRUE,
  delivery_format VARCHAR(20) DEFAULT 'json',
  
  -- Pricing
  price_per_period_usd DECIMAL(10,2) NOT NULL,
  billing_cycle VARCHAR(20) NOT NULL,      -- 'monthly', 'quarterly', 'annual'
  
  -- Estado
  status VARCHAR(20) DEFAULT 'active',     -- 'active', 'paused', 'cancelled'
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  next_delivery_at TIMESTAMP WITH TIME ZONE,
  cancelled_at TIMESTAMP WITH TIME ZONE,
  
  -- Auditoría
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================================
-- ÍNDICES PARA OPTIMIZACIÓN
-- ============================================================================

CREATE INDEX idx_data_products_type_status ON data_products(product_type, status);
CREATE INDEX idx_data_products_period ON data_products(data_period_start, data_period_end);
CREATE INDEX idx_data_products_visibility ON data_products(visibility) WHERE visibility IN ('marketplace', 'public');
CREATE INDEX idx_data_products_expires ON data_products(expires_at) WHERE expires_at IS NOT NULL;

CREATE INDEX idx_product_sales_product ON data_product_sales(product_id);
CREATE INDEX idx_product_sales_buyer_org ON data_product_sales(buyer_organization_id);
CREATE INDEX idx_product_sales_payment_status ON data_product_sales(payment_status);

CREATE INDEX idx_product_subscriptions_org ON data_product_subscriptions(subscriber_organization_id);
CREATE INDEX idx_product_subscriptions_status ON data_product_subscriptions(status) WHERE status = 'active';

-- Índice GIN para búsqueda en metadata
CREATE INDEX idx_data_products_metadata ON data_products USING GIN (metadata);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE data_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_product_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_product_subscriptions ENABLE ROW LEVEL SECURITY;

-- Política: Los usuarios solo ven productos que han comprado o que están en el marketplace
CREATE POLICY "Users can view marketplace products"
  ON data_products FOR SELECT
  USING (
    visibility = 'public' OR
    visibility = 'marketplace' OR
    created_by = auth.uid() OR
    id IN (
      SELECT product_id FROM data_product_sales 
      WHERE buyer_organization_id IN (
        SELECT organization_id FROM organization_members 
        WHERE user_id = auth.uid()
      )
    )
  );

-- Política: Solo admins pueden crear productos
CREATE POLICY "Only admins can create products"
  ON data_products FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() AND role IN ('admin', 'data_analyst')
    )
  );

-- Política: Los compradores pueden ver sus ventas
CREATE POLICY "Buyers can view their purchases"
  ON data_product_sales FOR SELECT
  USING (
    buyer_organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Política: Organizaciones pueden ver sus suscripciones
CREATE POLICY "Organizations can view their subscriptions"
  ON data_product_subscriptions FOR SELECT
  USING (
    subscriber_organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

-- ============================================================================
-- FUNCIONES DE UTILIDAD
-- ============================================================================

-- Función para generar URL de descarga temporal
CREATE OR REPLACE FUNCTION generate_temporary_download_url(
  p_sale_id UUID,
  p_expiration_hours INTEGER DEFAULT 24
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_product_url TEXT;
  v_token TEXT;
BEGIN
  -- Obtener la URL del producto
  SELECT dp.file_url INTO v_product_url
  FROM data_product_sales dps
  JOIN data_products dp ON dp.id = dps.product_id
  WHERE dps.id = p_sale_id;
  
  -- Generar token temporal (simplificado - en producción usar JWT)
  v_token := encode(gen_random_bytes(32), 'hex');
  
  -- Actualizar la venta con la URL y expiración
  UPDATE data_product_sales
  SET 
    download_url = v_product_url || '?token=' || v_token,
    download_expires_at = NOW() + (p_expiration_hours || ' hours')::INTERVAL,
    access_granted_at = COALESCE(access_granted_at, NOW())
  WHERE id = p_sale_id;
  
  RETURN v_product_url || '?token=' || v_token;
END;
$$;

-- Función para marcar productos expirados
CREATE OR REPLACE FUNCTION mark_expired_products()
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE data_products
  SET status = 'expired'
  WHERE status = 'ready'
    AND expires_at < NOW();
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_data_products_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_data_products_updated_at
  BEFORE UPDATE ON data_products
  FOR EACH ROW
  EXECUTE FUNCTION update_data_products_updated_at();

CREATE TRIGGER trigger_data_product_sales_updated_at
  BEFORE UPDATE ON data_product_sales
  FOR EACH ROW
  EXECUTE FUNCTION update_data_products_updated_at();

-- ============================================================================
-- VISTAS ÚTILES
-- ============================================================================

-- Vista de productos más vendidos
CREATE OR REPLACE VIEW data_products_bestsellers AS
SELECT 
  dp.id,
  dp.title,
  dp.product_type,
  dp.base_price_usd,
  COUNT(dps.id) as total_sales,
  SUM(dps.sale_price_usd) as total_revenue_usd,
  AVG(dps.sale_price_usd) as avg_sale_price_usd,
  MAX(dps.sold_at) as last_sale_at
FROM data_products dp
LEFT JOIN data_product_sales dps ON dp.id = dps.product_id
WHERE dp.status = 'ready'
GROUP BY dp.id, dp.title, dp.product_type, dp.base_price_usd
ORDER BY total_sales DESC;

-- Vista de ingresos por tipo de producto
CREATE OR REPLACE VIEW data_products_revenue_by_type AS
SELECT 
  dp.product_type,
  COUNT(DISTINCT dp.id) as products_count,
  COUNT(dps.id) as total_sales,
  SUM(dps.sale_price_usd) as total_revenue_usd,
  AVG(dps.sale_price_usd) as avg_sale_price_usd
FROM data_products dp
LEFT JOIN data_product_sales dps ON dp.id = dps.product_id
WHERE dps.payment_status = 'completed'
GROUP BY dp.product_type
ORDER BY total_revenue_usd DESC;

-- ============================================================================
-- DATOS DE EJEMPLO (COMENTADOS - Descomentar para testing)
-- ============================================================================

/*
-- Ejemplo de producto de benchmark
INSERT INTO data_products (
  product_type,
  title,
  description,
  aggregation_level,
  data_period_start,
  data_period_end,
  sample_size,
  confidence_score,
  base_price_usd,
  file_format,
  visibility,
  allowed_buyer_types,
  status,
  metadata
) VALUES (
  'benchmark_report',
  'Q3 2026 Digital Wellness Benchmark - Education Sector',
  'Comprehensive analysis of screen time trends across 500+ educational institutions',
  'k_100',
  '2026-07-01',
  '2026-09-30',
  50000,
  95.5,
  4999.00,
  'pdf',
  'marketplace',
  ARRAY['enterprise', 'research', 'government'],
  'ready',
  jsonb_build_object(
    'industry', 'education',
    'regions', ARRAY['LATAM', 'North America'],
    'metrics_included', ARRAY['screen_time', 'productivity', 'co2_savings']
  )
);
*/

-- ============================================================================
-- COMENTARIOS FINALES
-- ============================================================================

COMMENT ON TABLE data_products IS 'Productos de datos generados por Swarm AI para monetización B2B';
COMMENT ON TABLE data_product_sales IS 'Registro de ventas de productos de datos';
COMMENT ON TABLE data_product_subscriptions IS 'Suscripciones recurrentes a productos de datos';

COMMENT ON COLUMN data_products.aggregation_level IS 'Nivel de k-anonimato aplicado para garantizar privacidad';
COMMENT ON COLUMN data_products.confidence_score IS 'Nivel de confianza estadística del análisis (0-100)';
COMMENT ON COLUMN data_product_sales.download_url IS 'URL temporal con token de seguridad para descarga única';

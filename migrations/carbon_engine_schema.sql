-- ==========================================
-- ByeBut Carbon Engine - Database Schema
-- ==========================================
-- Schema para el sistema de cálculo de huella de carbono,
-- créditos de carbono y scoring ESG
-- ==========================================

-- ==========================================
-- TABLA: carbon_metrics
-- ==========================================
-- Almacena métricas de carbono por dispositivo
CREATE TABLE IF NOT EXISTS carbon_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    organization_id UUID,
    
    -- Energy savings (kWh)
    screen_time_reduction_kwh DECIMAL(10,2) DEFAULT 0,
    battery_optimization_kwh DECIMAL(10,2) DEFAULT 0,
    network_efficiency_kwh DECIMAL(10,2) DEFAULT 0,
    total_energy_saved_kwh DECIMAL(10,2) DEFAULT 0,
    
    -- Carbon footprint (grams CO2)
    co2_saved_grams DECIMAL(10,2) DEFAULT 0,
    co2_equivalent_tonnes DECIMAL(10,6) DEFAULT 0,
    
    -- Device longevity impact
    device_lifetime_extended_days INT DEFAULT 0,
    e_waste_reduced_kg DECIMAL(10,2) DEFAULT 0,
    
    -- Productivity impact
    productivity_hours_saved DECIMAL(10,2) DEFAULT 0,
    productivity_value_usd DECIMAL(10,2) DEFAULT 0,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes para optimización
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_device_id ON carbon_metrics(device_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_user_id ON carbon_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_organization_id ON carbon_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_timestamp ON carbon_metrics(timestamp);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_created_at ON carbon_metrics(created_at);

-- ==========================================
-- TABLA: carbon_credits
-- ==========================================
-- Almacena créditos de carbono generados y su estado
CREATE TABLE IF NOT EXISTS carbon_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    credit_id VARCHAR(255) UNIQUE NOT NULL,
    organization_id UUID NOT NULL,
    
    -- Carbon metrics
    co2_grams DECIMAL(10,2) NOT NULL,
    co2_tonnes DECIMAL(10,6) NOT NULL,
    energy_saved_kwh DECIMAL(10,2) NOT NULL,
    
    -- Credit lifecycle
    status VARCHAR(50) NOT NULL DEFAULT 'active', -- 'active', 'used', 'expired', 'revoked'
    issued_at TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL DEFAULT (NOW() + INTERVAL '1 year'),
    used_at TIMESTAMP,
    
    -- Certification
    certification_id VARCHAR(255),
    certification_level VARCHAR(50), -- 'basic', 'pro', 'enterprise'
    
    -- Verification data
    verification_data JSONB DEFAULT '{}',
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes para optimización
CREATE INDEX IF NOT EXISTS idx_carbon_credits_organization_id ON carbon_credits(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_status ON carbon_credits(status);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_issued_at ON carbon_credits(issued_at);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_expires_at ON carbon_credits(expires_at);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_certification_id ON carbon_credits(certification_id);

-- ==========================================
-- TABLA: esg_scores
-- ==========================================
-- Almacena puntajes ESG de organizaciones
CREATE TABLE IF NOT EXISTS esg_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL UNIQUE,
    
    -- Overall ESG score (0-100)
    score DECIMAL(5,2) NOT NULL,
    
    -- Component scores (0-100)
    environmental DECIMAL(5,2) NOT NULL,
    social DECIMAL(5,2) NOT NULL,
    governance DECIMAL(5,2) NOT NULL,
    
    -- Detailed metrics
    carbon_intensity DECIMAL(10,2), -- gCO2 per employee
    energy_efficiency DECIMAL(10,2), -- kWh per employee
    waste_reduction DECIMAL(10,2), -- kg e-waste reduced
    wellness_score DECIMAL(5,2), -- employee wellness
    
    -- Compliance
    esg_compliance BOOLEAN DEFAULT false,
    certification_level VARCHAR(50), -- 'developing', 'basic', 'silver', 'gold', 'platinum'
    
    -- Metadata
    calculation_metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    calculated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes para optimización
CREATE INDEX IF NOT EXISTS idx_esg_scores_organization_id ON esg_scores(organization_id);
CREATE INDEX IF NOT EXISTS idx_esg_scores_score ON esg_scores(score);
CREATE INDEX IF NOT EXISTS idx_esg_scores_certification_level ON esg_scores(certification_level);
CREATE INDEX IF NOT EXISTS idx_esg_scores_calculated_at ON esg_scores(calculated_at);

-- ==========================================
-- TABLA: carbon_aggregated_metrics
-- ==========================================
-- Métricas agregadas por organización y período
CREATE TABLE IF NOT EXISTS carbon_aggregated_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL,
    
    -- Period
    period_start TIMESTAMP NOT NULL,
    period_end TIMESTAMP NOT NULL,
    period_type VARCHAR(50) NOT NULL, -- 'daily', 'weekly', 'monthly', 'quarterly', 'yearly'
    
    -- Aggregated metrics
    total_energy_saved_kwh DECIMAL(12,2) DEFAULT 0,
    total_co2_saved_tonnes DECIMAL(10,6) DEFAULT 0,
    total_co2_saved_grams DECIMAL(12,2) DEFAULT 0,
    
    -- Device and employee counts
    device_count INT DEFAULT 0,
    employee_count INT DEFAULT 0,
    
    -- Economic value
    monetary_value_usd DECIMAL(12,2) DEFAULT 0,
    productivity_value_usd DECIMAL(12,2) DEFAULT 0,
    total_value_usd DECIMAL(12,2) DEFAULT 0,
    carbon_credit_market_value DECIMAL(12,2) DEFAULT 0,
    
    -- Performance metrics
    carbon_intensity_avg DECIMAL(10,2), -- gCO2 per employee
    energy_efficiency_score DECIMAL(5,2),
    wellness_score DECIMAL(5,2),
    
    -- Credits
    total_credits_issued INT DEFAULT 0,
    active_credits INT DEFAULT 0,
    used_credits INT DEFAULT 0,
    expired_credits INT DEFAULT 0,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    
    -- Unique constraint for organization + period
    UNIQUE(organization_id, period_start, period_end, period_type)
);

-- Indexes para optimización
CREATE INDEX IF NOT EXISTS idx_aggregated_organization_id ON carbon_aggregated_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_aggregated_period_start ON carbon_aggregated_metrics(period_start);
CREATE INDEX IF NOT EXISTS idx_aggregated_period_end ON carbon_aggregated_metrics(period_end);
CREATE INDEX IF NOT EXISTS idx_aggregated_period_type ON carbon_aggregated_metrics(period_type);

-- ==========================================
-- TABLA: carbon_certifications
-- ==========================================
-- Certificaciones ESG emitidas por ByeBut
CREATE TABLE IF NOT EXISTS carbon_certifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    certification_id VARCHAR(255) UNIQUE NOT NULL,
    organization_id UUID NOT NULL,
    
    -- Certification details
    certification_level VARCHAR(50) NOT NULL, -- 'basic', 'silver', 'gold', 'platinum'
    certification_type VARCHAR(50) NOT NULL, -- 'carbon-positive', 'esg-compliant', 'sustainability-leader'
    
    -- Score at time of certification
    esg_score DECIMAL(5,2),
    environmental_score DECIMAL(5,2),
    social_score DECIMAL(5,2),
    governance_score DECIMAL(5,2),
    
    -- Period
    issued_at TIMESTAMP NOT NULL DEFAULT NOW(),
    valid_from TIMESTAMP NOT NULL DEFAULT NOW(),
    valid_until TIMESTAMP NOT NULL DEFAULT (NOW() + INTERVAL '1 year'),
    revoked_at TIMESTAMP,
    revocation_reason TEXT,
    
    -- Verification
    verification_method VARCHAR(100), -- 'automatic', 'manual', 'third-party'
    verification_status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'verified', 'rejected'
    verified_by VARCHAR(255),
    verified_at TIMESTAMP,
    
    -- Documents
    certificate_url TEXT,
    report_url TEXT,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes para optimización
CREATE INDEX IF NOT EXISTS idx_certification_organization_id ON carbon_certifications(organization_id);
CREATE INDEX IF NOT EXISTS idx_certification_level ON carbon_certifications(certification_level);
CREATE INDEX IF NOT EXISTS idx_certification_status ON carbon_certifications(verification_status);
CREATE INDEX IF NOT EXISTS idx_certification_valid_until ON carbon_certifications(valid_until);

-- ==========================================
-- TABLA: carbon_credit_transactions
-- ==========================================
-- Registro de transacciones de créditos de carbono
CREATE TABLE IF NOT EXISTS carbon_credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id VARCHAR(255) UNIQUE NOT NULL,
    
    -- Credits involved
    from_credit_id VARCHAR(255),
    to_credit_id VARCHAR(255),
    
    -- Organizations
    from_organization_id UUID,
    to_organization_id UUID,
    
    -- Transaction details
    transaction_type VARCHAR(50) NOT NULL, -- 'issued', 'transferred', 'used', 'expired', 'revoked'
    co2_tonnes DECIMAL(10,6) NOT NULL,
    price_usd DECIMAL(12,2),
    
    -- Transaction status
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'completed', 'failed', 'cancelled'
    
    -- Marketplace data
    marketplace_id VARCHAR(255),
    listing_price_usd DECIMAL(12,2),
    sold_price_usd DECIMAL(12,2),
    
    -- Metadata
    transaction_metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    initiated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes para optimización
CREATE INDEX IF NOT EXISTS idx_transaction_from_org ON carbon_credit_transactions(from_organization_id);
CREATE INDEX IF NOT EXISTS idx_transaction_to_org ON carbon_credit_transactions(to_organization_id);
CREATE INDEX IF NOT EXISTS idx_transaction_type ON carbon_credit_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_transaction_status ON carbon_credit_transactions(status);
CREATE INDEX IF NOT EXISTS idx_transaction_initiated_at ON carbon_credit_transactions(initiated_at);

-- ==========================================
-- FUNCIONES Y TRIGGERS
-- ==========================================

-- Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Aplicar trigger a todas las tablas
DROP TRIGGER IF EXISTS update_carbon_metrics_updated_at ON carbon_metrics;
CREATE TRIGGER update_carbon_metrics_updated_at BEFORE UPDATE ON carbon_metrics
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_carbon_credits_updated_at ON carbon_credits;
CREATE TRIGGER update_carbon_credits_updated_at BEFORE UPDATE ON carbon_credits
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_esg_scores_updated_at ON esg_scores;
CREATE TRIGGER update_esg_scores_updated_at BEFORE UPDATE ON esg_scores
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_carbon_aggregated_metrics_updated_at ON carbon_aggregated_metrics;
CREATE TRIGGER update_carbon_aggregated_metrics_updated_at BEFORE UPDATE ON carbon_aggregated_metrics
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_carbon_certifications_updated_at ON carbon_certifications;
CREATE TRIGGER update_carbon_certifications_updated_at BEFORE UPDATE ON carbon_certifications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_carbon_credit_transactions_updated_at ON carbon_credit_transactions;
CREATE TRIGGER update_carbon_credit_transactions_updated_at BEFORE UPDATE ON carbon_credit_transactions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ==========================================
-- VISTAS ÚTILES
-- ==========================================

-- Vista: Resumen de carbono por organización
CREATE OR REPLACE VIEW v_organization_carbon_summary
WITH (security_invoker = true) AS
SELECT 
    cm.organization_id,
    COUNT(DISTINCT cm.device_id) as device_count,
    SUM(cm.total_energy_saved_kwh) as total_energy_saved_kwh,
    SUM(cm.co2_saved_grams) as total_co2_saved_grams,
    SUM(cm.co2_equivalent_tonnes) as total_co2_tonnes,
    SUM(cm.productivity_value_usd) as total_productivity_value_usd,
    es.score as esg_score,
    es.certification_level,
    MAX(cm.timestamp) as last_metric_timestamp
FROM carbon_metrics cm
LEFT JOIN esg_scores es ON cm.organization_id = es.organization_id
GROUP BY cm.organization_id, es.score, es.certification_level;

-- Vista: Créditos de carbono activos por organización
CREATE OR REPLACE VIEW v_active_carbon_credits
WITH (security_invoker = true) AS
SELECT 
    cc.organization_id,
    COUNT(*) as active_credits,
    SUM(cc.co2_tonnes) as total_co2_tonnes,
    SUM(cc.energy_saved_kwh) as total_energy_saved_kwh,
    AVG(cc.co2_tonnes) as avg_credit_tonnes,
    MIN(cc.issued_at) as oldest_credit,
    MAX(cc.issued_at) as newest_credit
FROM carbon_credits cc
WHERE cc.status = 'active' AND cc.expires_at > NOW()
GROUP BY cc.organization_id;

-- Vista: Métricas agregadas mensuales
CREATE OR REPLACE VIEW v_monthly_carbon_metrics
WITH (security_invoker = true) AS
SELECT 
    organization_id,
    DATE_TRUNC('month', period_start) as month,
    SUM(total_energy_saved_kwh) as monthly_energy_saved_kwh,
    SUM(total_co2_saved_tonnes) as monthly_co2_tonnes,
    SUM(total_value_usd) as monthly_value_usd,
    AVG(carbon_intensity_avg) as avg_carbon_intensity,
    device_count,
    employee_count
FROM carbon_aggregated_metrics
WHERE period_type = 'monthly'
GROUP BY organization_id, DATE_TRUNC('month', period_start), device_count, employee_count
ORDER BY month DESC;

-- ==========================================
-- COMENTARIOS FINALES
-- ==========================================

-- Este schema proporciona la base para:
-- 1. Cálculo y almacenamiento de métricas de carbono en tiempo real
-- 2. Generación y gestión de créditos de carbono verificables
-- 3. Sistema de scoring ESG completo y certificado
-- 4. Agregación de datos para reporting y analytics
-- 5. Marketplace de créditos de carbono interno
-- 6. Sistema de certificaciones ESG

-- Próximos pasos:
-- 1. Ejecutar este schema en la base de datos
-- 2. Crear migraciones automáticas
-- 3. Integrar con Go Backend
-- 4. Implementar endpoints para cada tabla
-- 5. Crear dashboards de visualización

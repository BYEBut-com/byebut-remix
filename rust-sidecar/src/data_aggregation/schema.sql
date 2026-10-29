-- Data Aggregation Schema for ByeBut
-- Stores anonymized, aggregated data for benchmarking and analytics

-- Organizations (for B2B data products)
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    industry VARCHAR(100),
    size VARCHAR(50), -- small, medium, large, enterprise
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Aggregated Metrics (Anonymized)
CREATE TABLE aggregated_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    context_type VARCHAR(50) NOT NULL, -- 'enterprise', 'school', 'family', 'government'
    metric_category VARCHAR(100) NOT NULL, -- 'productivity', 'wellness', 'focus', 'burnout'
    metric_name VARCHAR(100) NOT NULL,
    metric_value DECIMAL(10, 2) NOT NULL,
    metric_unit VARCHAR(50), -- 'percentage', 'hours', 'score'
    sample_size INTEGER NOT NULL, -- Number of data points aggregated
    period_start TIMESTAMP NOT NULL,
    period_end TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    
    -- Hashing for privacy
    data_hash VARCHAR(64) NOT NULL, -- Hash of input data for verification
    k_anonymity_level INTEGER NOT NULL, -- K-value for k-anonymity
    is_anonymized BOOLEAN DEFAULT true
);

-- Industry Benchmarks
CREATE TABLE industry_benchmarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    industry VARCHAR(100) NOT NULL,
    metric_category VARCHAR(100) NOT NULL,
    metric_name VARCHAR(100) NOT NULL,
    percentile_25 DECIMAL(10, 2),
    percentile_50 DECIMAL(10, 2),
    percentile_75 DECIMAL(10, 2),
    percentile_90 DECIMAL(10, 2),
    sample_size INTEGER NOT NULL,
    period_start TIMESTAMP NOT NULL,
    period_end TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Data Products Catalog
CREATE TABLE data_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(100) NOT NULL, -- 'benchmarking', 'trends', 'reports'
    target_audience VARCHAR(100) NOT NULL, -- 'enterprise', 'school', 'government'
    price DECIMAL(10, 2) NOT NULL,
    pricing_model VARCHAR(50) NOT NULL, -- 'one_time', 'annual', 'subscription'
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Data Product Sales
CREATE TABLE data_product_sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES data_products(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    sale_date TIMESTAMP DEFAULT NOW(),
    amount DECIMAL(10, 2) NOT NULL,
    license_type VARCHAR(50) NOT NULL, -- 'single_use', 'annual', 'unlimited'
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Consent Logs (for compliance)
CREATE TABLE consent_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id_hash VARCHAR(64) NOT NULL, -- Hashed user ID
    consent_type VARCHAR(100) NOT NULL, -- 'aggregated_benchmarking', 'research', etc.
    consent_action VARCHAR(20) NOT NULL, -- 'granted', 'revoked'
    granted_at TIMESTAMP,
    revoked_at TIMESTAMP,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Data Quality Metrics
CREATE TABLE data_quality_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    metric_name VARCHAR(100) NOT NULL,
    metric_value DECIMAL(10, 2) NOT NULL,
    threshold DECIMAL(10, 2) NOT NULL,
    status VARCHAR(20) NOT NULL, -- 'pass', 'fail', 'warning'
    measured_at TIMESTAMP DEFAULT NOW(),
    notes TEXT
);

-- Indexes for performance
CREATE INDEX idx_aggregated_metrics_org ON aggregated_metrics(organization_id);
CREATE INDEX idx_aggregated_metrics_context ON aggregated_metrics(context_type);
CREATE INDEX idx_aggregated_metrics_period ON aggregated_metrics(period_start, period_end);
CREATE INDEX idx_industry_benchmarks_industry ON industry_benchmarks(industry);
CREATE INDEX idx_consent_logs_user ON consent_logs(user_id_hash);
CREATE INDEX idx_consent_logs_type ON consent_logs(consent_type);

-- Views for common queries
CREATE VIEW v_current_benchmarks AS
SELECT 
    industry,
    metric_category,
    metric_name,
    percentile_50 as median,
    percentile_75,
    percentile_90,
    sample_size
FROM industry_benchmarks
WHERE period_end >= NOW() - INTERVAL '1 year'
ORDER BY industry, metric_category, metric_name;

CREATE VIEW v_organization_metrics AS
SELECT 
    o.name as organization_name,
    o.industry,
    am.context_type,
    am.metric_category,
    am.metric_name,
    am.metric_value,
    am.sample_size,
    am.period_start,
    am.period_end
FROM aggregated_metrics am
JOIN organizations o ON am.organization_id = o.id
WHERE am.is_anonymized = true
ORDER BY am.period_end DESC;

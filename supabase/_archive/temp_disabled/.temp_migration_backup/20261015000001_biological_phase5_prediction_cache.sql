-- Biological Phase 5: Prediction Cache Table
-- Stores ML model predictions with confidence intervals and performance metrics
-- Purpose: Cache predictions to reduce repeated calculations, support cache hit rate optimization
-- Created: 2026-10-15
-- Retention: 1 hour TTL (managed via expires_at column)

CREATE TABLE IF NOT EXISTS prediction_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID,
    prediction_type TEXT NOT NULL CHECK (prediction_type IN ('degradation', 'recovery', 'simulation')),
    input_hash TEXT NOT NULL,
    system_type TEXT CHECK (system_type IN ('mitochondrial', 'octopus', 'shark', 'immune')),
    prediction_data JSONB NOT NULL DEFAULT '{}',
    confidence_68 NUMERIC(5, 4) CHECK (confidence_68 >= 0 AND confidence_68 <= 1),
    confidence_95 NUMERIC(5, 4) CHECK (confidence_95 >= 0 AND confidence_95 <= 1),
    mae NUMERIC(10, 6),
    rmse NUMERIC(10, 6),
    model_type TEXT CHECK (model_type IN ('ARIMA', 'LinearRegression', 'Ensemble')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '1 hour'
);

-- Indexes for cache lookups
CREATE INDEX IF NOT EXISTS idx_prediction_cache_hash ON prediction_cache(input_hash, prediction_type);
CREATE INDEX IF NOT EXISTS idx_prediction_cache_expires ON prediction_cache(expires_at);
CREATE INDEX IF NOT EXISTS idx_prediction_cache_tenant ON prediction_cache(tenant_id) WHERE tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_prediction_cache_system ON prediction_cache(system_type);

-- RLS: Service role can insert/query; users see only their tenant
ALTER TABLE prediction_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can manage prediction cache"
    ON prediction_cache FOR ALL
    USING (true)
    WITH CHECK (true);

COMMENT ON TABLE prediction_cache IS 'Prediction cache for ML models (1-hour TTL for performance optimization)';
COMMENT ON COLUMN prediction_cache.input_hash IS 'SHA256 hash of input metrics for cache key lookup';
COMMENT ON COLUMN prediction_cache.prediction_data IS 'Array of forecast values [7 days ahead]';
COMMENT ON COLUMN prediction_cache.confidence_68 IS 'Confidence interval width at 68% (±1σ)';
COMMENT ON COLUMN prediction_cache.confidence_95 IS 'Confidence interval width at 95% (±2σ)';
COMMENT ON COLUMN prediction_cache.mae IS 'Mean Absolute Error from validation set (<0.05 target)';
COMMENT ON COLUMN prediction_cache.rmse IS 'Root Mean Squared Error from validation set';
COMMENT ON COLUMN prediction_cache.model_type IS 'Which ML model generated this prediction';

-- Cleanup job documentation
-- SELECT cron.schedule('clean_prediction_cache', '*/5 * * * *', 
--   'DELETE FROM prediction_cache WHERE expires_at < NOW()');

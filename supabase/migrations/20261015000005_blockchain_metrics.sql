-- Blockchain Metrics Table for ByeBut Chain L1
-- Stores operational metrics for blockchain operations and prediction accuracy
-- Created: 2026-10-18

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create blockchain_metrics table
CREATE TABLE IF NOT EXISTS blockchain_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    block_number BIGINT NOT NULL,
    transaction_count INTEGER NOT NULL DEFAULT 0,
    gas_consumed BIGINT NOT NULL DEFAULT 0,
    execution_time_ms NUMERIC NOT NULL,
    prediction_accuracy_pct NUMERIC NOT NULL,
    
    -- Optional: additional metrics
    validator_count INTEGER,
    impact_score_avg NUMERIC,
    
    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT blockchain_metrics_block_number_positive CHECK (block_number >= 0),
    CONSTRAINT blockchain_metrics_transaction_count_positive CHECK (transaction_count >= 0),
    CONSTRAINT blockchain_metrics_gas_consumed_positive CHECK (gas_consumed >= 0),
    CONSTRAINT blockchain_metrics_execution_time_positive CHECK (execution_time_ms >= 0),
    CONSTRAINT blockchain_metrics_prediction_accuracy_range CHECK (prediction_accuracy_pct BETWEEN 0 AND 100)
);

-- Create index on block_number for fast lookups
CREATE INDEX IF NOT EXISTS idx_blockchain_metrics_block_number ON blockchain_metrics(block_number DESC);

-- Create index on created_at for time-series queries
CREATE INDEX IF NOT EXISTS idx_blockchain_metrics_created_at ON blockchain_metrics(created_at DESC);

-- Create index on prediction_accuracy for analysis
CREATE INDEX IF NOT EXISTS idx_blockchain_metrics_prediction_accuracy ON blockchain_metrics(prediction_accuracy_pct);

-- Function to insert blockchain metrics
CREATE OR REPLACE FUNCTION insert_blockchain_metric(
    p_block_number BIGINT,
    p_transaction_count INTEGER DEFAULT 0,
    p_gas_consumed BIGINT DEFAULT 0,
    p_execution_time_ms NUMERIC,
    p_prediction_accuracy_pct NUMERIC,
    p_validator_count INTEGER DEFAULT NULL,
    p_impact_score_avg NUMERIC DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
    v_metric_id UUID;
BEGIN
    INSERT INTO blockchain_metrics (
        block_number,
        transaction_count,
        gas_consumed,
        execution_time_ms,
        prediction_accuracy_pct,
        validator_count,
        impact_score_avg,
        created_at,
        updated_at
    ) VALUES (
        p_block_number,
        p_transaction_count,
        p_gas_consumed,
        p_execution_time_ms,
        p_prediction_accuracy_pct,
        p_validator_count,
        p_impact_score_avg,
        NOW(),
        NOW()
    )
    RETURNING id INTO v_metric_id;
    
    RETURN v_metric_id;
END;
$$;

-- Function to get average prediction accuracy over time window
CREATE OR REPLACE FUNCTION get_blockchain_prediction_accuracy_avg(
    p_hours INTEGER DEFAULT 24
) RETURNS NUMERIC
LANGUAGE plpgsql
AS $$
DECLARE
    v_avg_accuracy NUMERIC;
BEGIN
    SELECT AVG(prediction_accuracy_pct)
    INTO v_avg_accuracy
    FROM blockchain_metrics
    WHERE created_at >= NOW() - (p_hours || ' hours')::INTERVAL;
    
    RETURN COALESCE(v_avg_accuracy, 0.0);
END;
$$;

-- Function to get blockchain metrics summary
CREATE OR REPLACE FUNCTION get_blockchain_metrics_summary(
    p_hours INTEGER DEFAULT 24
) RETURNS TABLE (
    total_blocks BIGINT,
    total_transactions BIGINT,
    total_gas_consumed BIGINT,
    avg_execution_time_ms NUMERIC,
    avg_prediction_accuracy_pct NUMERIC,
    avg_validator_count NUMERIC
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(*)::BIGINT as total_blocks,
        SUM(transaction_count)::BIGINT as total_transactions,
        SUM(gas_consumed)::BIGINT as total_gas_consumed,
        AVG(execution_time_ms) as avg_execution_time_ms,
        AVG(prediction_accuracy_pct) as avg_prediction_accuracy_pct,
        AVG(validator_count) as avg_validator_count
    FROM blockchain_metrics
    WHERE created_at >= NOW() - (p_hours || ' hours')::INTERVAL;
END;
$$;

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_blockchain_metrics_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER blockchain_metrics_updated_at
    BEFORE UPDATE ON blockchain_metrics
    FOR EACH ROW
    EXECUTE FUNCTION update_blockchain_metrics_updated_at();

-- Add RLS policies (adjust based on your auth requirements)
ALTER TABLE blockchain_metrics ENABLE ROW LEVEL SECURITY;

-- Policy: Service role can insert and read
CREATE POLICY "Service role can insert blockchain metrics"
    ON blockchain_metrics
    FOR INSERT
    TO service_role
    WITH CHECK (true);

CREATE POLICY "Service role can read blockchain metrics"
    ON blockchain_metrics
    FOR SELECT
    TO service_role
    USING (true);

-- Policy: Authenticated users can read metrics
CREATE POLICY "Authenticated users can read blockchain metrics"
    ON blockchain_metrics
    FOR SELECT
    TO authenticated
    USING (true);

-- Comments
COMMENT ON TABLE blockchain_metrics IS 'Stores operational metrics for ByeBut Chain L1 blockchain operations';
COMMENT ON COLUMN blockchain_metrics.block_number IS 'Block height/number in the blockchain';
COMMENT ON COLUMN blockchain_metrics.transaction_count IS 'Number of transactions in the block';
COMMENT ON COLUMN blockchain_metrics.gas_consumed IS 'Total gas consumed by the block';
COMMENT ON COLUMN blockchain_metrics.execution_time_ms IS 'Execution time in milliseconds';
COMMENT ON COLUMN blockchain_metrics.prediction_accuracy_pct IS 'Prediction learning accuracy percentage (0-100)';
COMMENT ON COLUMN blockchain_metrics.validator_count IS 'Number of validators that proposed the block';
COMMENT ON COLUMN blockchain_metrics.impact_score_avg IS 'Average impact score of validators';
COMMENT ON FUNCTION insert_blockchain_metric IS 'Insert a new blockchain metric record';
COMMENT ON FUNCTION get_blockchain_prediction_accuracy_avg IS 'Get average prediction accuracy over time window';
COMMENT ON FUNCTION get_blockchain_metrics_summary IS 'Get summary statistics for blockchain metrics';

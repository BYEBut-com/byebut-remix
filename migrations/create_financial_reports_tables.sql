-- Migration: Financial Reports Tables
-- Description: Tables for Mercado Pago financial reports caching and history
-- Created: 2026-08-14

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: daily_reports
-- Stores automatically generated daily financial reports
CREATE TABLE IF NOT EXISTS daily_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_type TEXT NOT NULL,
  begin_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  data JSONB NOT NULL,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_report_type CHECK (
    report_type IN ('account_money', 'released_money', 'financial_metrics', 'all_transactions')
  ),
  CONSTRAINT valid_date_format CHECK (
    begin_date ~ '^\d{4}-\d{2}-\d{2}$' AND end_date ~ '^\d{4}-\d{2}-\d{2}$'
  )
);

-- Indexes for daily_reports
CREATE INDEX idx_daily_reports_type ON daily_reports(report_type);
CREATE INDEX idx_daily_reports_date_range ON daily_reports(begin_date, end_date);
CREATE INDEX idx_daily_reports_generated_at ON daily_reports(generated_at DESC);
CREATE INDEX idx_daily_reports_type_date ON daily_reports(report_type, begin_date, end_date);

-- Table: report_cache
-- Caches financial reports to reduce API calls to Mercado Pago
CREATE TABLE IF NOT EXISTS report_cache (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cache_key TEXT NOT NULL UNIQUE,
  report_type TEXT NOT NULL,
  params JSONB NOT NULL,
  data JSONB NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_cache_report_type CHECK (
    report_type IN ('account_money', 'released_money', 'all_transactions', 'split_payments')
  )
);

-- Indexes for report_cache
CREATE INDEX idx_report_cache_key ON report_cache(cache_key);
CREATE INDEX idx_report_cache_type ON report_cache(report_type);
CREATE INDEX idx_report_cache_expires ON report_cache(expires_at);
CREATE INDEX idx_report_cache_report_type ON report_cache(report_type, expires_at);

-- Add comments for documentation
COMMENT ON TABLE daily_reports IS 'Stores automatically generated daily financial reports from Mercado Pago';
COMMENT ON TABLE report_cache IS 'Caches financial reports to reduce API calls to Mercado Pago';

COMMENT ON COLUMN daily_reports.report_type IS 'Type of report: account_money, released_money, financial_metrics, all_transactions';
COMMENT ON COLUMN daily_reports.data IS 'Report data in JSON format';
COMMENT ON COLUMN report_cache.cache_key IS 'Unique key for cache identification';
COMMENT ON COLUMN report_cache.expires_at IS 'Cache expiration time';
COMMENT ON COLUMN report_cache.params IS 'Parameters used to generate the report';

-- Row Level Security (RLS) Policies
ALTER TABLE daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_cache ENABLE ROW LEVEL SECURITY;

-- Policy: daily_reports - Service role can manage
CREATE POLICY "Service role can manage daily reports"
  ON daily_reports
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: daily_reports - Authenticated users can read
CREATE POLICY "Authenticated users can read daily reports"
  ON daily_reports
  FOR SELECT
  TO authenticated
  USING (true);

-- Policy: report_cache - Service role can manage
CREATE POLICY "Service role can manage report cache"
  ON report_cache
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: report_cache - Authenticated users can read
CREATE POLICY "Authenticated users can read report cache"
  ON report_cache
  FOR SELECT
  TO authenticated
  USING (true);

-- Function to get daily report summary
CREATE OR REPLACE FUNCTION get_daily_report_summary(target_date TEXT DEFAULT NULL)
RETURNS TABLE (
  report_type TEXT,
  report_count INTEGER,
  last_generated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    report_type,
    COUNT(*) as report_count,
    MAX(generated_at) as last_generated_at
  FROM daily_reports
  WHERE target_date IS NULL OR (begin_date <= target_date AND end_date >= target_date)
  GROUP BY report_type;
END;
$$ LANGUAGE plpgsql;

-- Function to clean expired cache entries
CREATE OR REPLACE FUNCTION clean_expired_report_cache()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM report_cache
  WHERE expires_at < NOW();
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Function to get cache statistics
CREATE OR REPLACE FUNCTION get_cache_statistics()
RETURNS TABLE (
  total_entries INTEGER,
  expired_entries INTEGER,
  active_entries INTEGER,
  by_type JSONB
) AS $$
DECLARE
  total_count INTEGER;
  expired_count INTEGER;
  active_count INTEGER;
  type_stats JSONB;
BEGIN
  SELECT COUNT(*) INTO total_count FROM report_cache;
  SELECT COUNT(*) INTO expired_count FROM report_cache WHERE expires_at < NOW();
  SELECT COUNT(*) INTO active_count FROM report_cache WHERE expires_at >= NOW();
  
  SELECT jsonb_object_agg(report_type, COUNT(*)) INTO type_stats
  FROM report_cache
  WHERE expires_at >= NOW()
  GROUP BY report_type;
  
  RETURN QUERY
  SELECT 
    total_count,
    expired_count,
    active_count,
    COALESCE(type_stats, '{}'::jsonb);
END;
$$ LANGUAGE plpgsql;

-- Comment on functions
COMMENT ON FUNCTION get_daily_report_summary IS 'Returns summary of daily reports for a specific date or overall';
COMMENT ON FUNCTION clean_expired_report_cache IS 'Cleans expired report cache entries. Returns count of deleted rows.';
COMMENT ON FUNCTION get_cache_statistics IS 'Returns statistics about report cache usage';

-- Grant permissions
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT ON daily_reports TO service_role;
GRANT SELECT ON daily_reports TO authenticated;
GRANT SELECT, INSERT, DELETE ON report_cache TO service_role;
GRANT SELECT ON report_cache TO authenticated;
GRANT EXECUTE ON FUNCTION get_daily_report_summary(TEXT) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION clean_expired_report_cache() TO service_role;
GRANT EXECUTE ON FUNCTION get_cache_statistics() TO service_role, authenticated;
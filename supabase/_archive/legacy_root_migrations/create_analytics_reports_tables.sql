-- Create analytics_reports table for comprehensive reporting
-- This table stores report configurations and generated data

CREATE TABLE IF NOT EXISTS analytics_reports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  report_type VARCHAR(50) NOT NULL CHECK (report_type IN ('usage_summary', 'screen_time_analysis', 'compliance_report', 'performance_report', 'custom_report')),
  report_config JSONB DEFAULT '{}',
  report_data JSONB DEFAULT '{}',
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_active BOOLEAN DEFAULT true,
  schedule_enabled BOOLEAN DEFAULT false,
  schedule_config JSONB,
  last_generated_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_analytics_reports_organization_id ON analytics_reports(organization_id);
CREATE INDEX IF NOT EXISTS idx_analytics_reports_created_by ON analytics_reports(created_by);
CREATE INDEX IF NOT EXISTS idx_analytics_reports_report_type ON analytics_reports(report_type);
CREATE INDEX IF NOT EXISTS idx_analytics_reports_is_active ON analytics_reports(is_active);
CREATE INDEX IF NOT EXISTS idx_analytics_reports_last_generated_at ON analytics_reports(last_generated_at);
CREATE INDEX IF NOT EXISTS idx_analytics_reports_org_created_by ON analytics_reports(organization_id, created_by);

-- Add comments for documentation
COMMENT ON TABLE analytics_reports IS 'Stores analytics report configurations and generated data';
COMMENT ON COLUMN analytics_reports.name IS 'Report name';
COMMENT ON COLUMN analytics_reports.description IS 'Report description';
COMMENT ON COLUMN analytics_reports.report_type IS 'Type of report: usage_summary, screen_time_analysis, compliance_report, performance_report, custom_report';
COMMENT ON COLUMN analytics_reports.report_config IS 'Configuration for report generation';
COMMENT ON COLUMN analytics_reports.report_data IS 'Generated report data';
COMMENT ON COLUMN analytics_reports.organization_id IS 'Organization ID for enterprise reports';
COMMENT ON COLUMN analytics_reports.created_by IS 'User who created the report';
COMMENT ON COLUMN analytics_reports.is_active IS 'Whether the report is active';
COMMENT ON COLUMN analytics_reports.schedule_enabled IS 'Whether the report is scheduled for automatic generation';
COMMENT ON COLUMN analytics_reports.schedule_config IS 'Schedule configuration (cron, timezone, etc.)';
COMMENT ON COLUMN analytics_reports.last_generated_at IS 'Timestamp of last report generation';

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_analytics_reports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_analytics_reports_updated_at
  BEFORE UPDATE ON analytics_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_analytics_reports_updated_at();

-- Create report_history table for tracking report generations
CREATE TABLE IF NOT EXISTS report_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  report_id UUID NOT NULL REFERENCES analytics_reports(id) ON DELETE CASCADE,
  generated_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_data JSONB NOT NULL,
  generation_status VARCHAR(50) DEFAULT 'completed' CHECK (generation_status IN ('pending', 'completed', 'failed')),
  error_message TEXT,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for report_history
CREATE INDEX IF NOT EXISTS idx_report_history_report_id ON report_history(report_id);
CREATE INDEX IF NOT EXISTS idx_report_history_generated_by ON report_history(generated_by);
CREATE INDEX IF NOT EXISTS idx_report_history_generation_status ON report_history(generation_status);
CREATE INDEX IF NOT EXISTS idx_report_history_generated_at ON report_history(generated_at);
CREATE INDEX IF NOT EXISTS idx_report_history_report_generated_at ON report_history(report_id, generated_at);

-- Add comments for report_history
COMMENT ON TABLE report_history IS 'History of report generations';
COMMENT ON COLUMN report_history.report_id IS 'Reference to the analytics_reports table';
COMMENT ON COLUMN report_history.generated_by IS 'User who triggered the generation';
COMMENT ON COLUMN report_history.report_data IS 'Generated report data snapshot';
COMMENT ON COLUMN report_history.generation_status IS 'Status of generation: pending, completed, failed';
COMMENT ON COLUMN report_history.error_message IS 'Error message if generation failed';

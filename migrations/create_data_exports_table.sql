-- Data Exports Table
-- Used to track user data export requests (GDPR compliance)

CREATE TABLE IF NOT EXISTS data_exports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  export_type VARCHAR(50) NOT NULL CHECK (export_type IN ('full', 'profile', 'usage', 'devices', 'consents')),
  format VARCHAR(20) NOT NULL DEFAULT 'json' CHECK (format IN ('json', 'csv', 'pdf')),
  download_url TEXT,
  file_size BIGINT,
  record_count INTEGER,
  progress INTEGER DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  current_step TEXT,
  expires_at TIMESTAMP WITH TIME ZONE,
  requested_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_data_exports_user_id ON data_exports(user_id);
CREATE INDEX IF NOT EXISTS idx_data_exports_status ON data_exports(status);
CREATE INDEX IF NOT EXISTS idx_data_exports_export_type ON data_exports(export_type);
CREATE INDEX IF NOT EXISTS idx_data_exports_requested_at ON data_exports(requested_at);
CREATE INDEX IF NOT EXISTS idx_data_exports_expires_at ON data_exports(expires_at);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_data_exports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to update status timestamps
CREATE OR REPLACE FUNCTION update_data_exports_status_timestamps()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    NEW.completed_at = NOW();
  END IF;
  
  IF NEW.status = 'processing' AND OLD.status = 'pending' THEN
    NEW.started_at = NOW();
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update updated_at
CREATE TRIGGER data_exports_updated_at
  BEFORE UPDATE ON data_exports
  FOR EACH ROW
  EXECUTE FUNCTION update_data_exports_updated_at();

-- Trigger to automatically update status timestamps
CREATE TRIGGER data_exports_status_timestamps
  BEFORE UPDATE ON data_exports
  FOR EACH ROW
  EXECUTE FUNCTION update_data_exports_status_timestamps();

-- Function to clean up expired exports
CREATE OR REPLACE FUNCTION cleanup_expired_data_exports()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM data_exports
  WHERE expires_at < NOW();
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Comment
COMMENT ON TABLE data_exports IS 'Tracks user data export requests for GDPR compliance';
COMMENT ON COLUMN data_exports.status IS 'Export status: pending, processing, completed, failed';
COMMENT ON COLUMN data_exports.export_type IS 'Type of data to export: full, profile, usage, devices, consents';
COMMENT ON COLUMN data_exports.format IS 'Export format: json, csv, pdf';
COMMENT ON COLUMN data_exports.download_url IS 'URL to download the exported file';
COMMENT ON COLUMN data_exports.file_size IS 'Size of exported file in bytes';
COMMENT ON COLUMN data_exports.record_count IS 'Number of records exported';
COMMENT ON COLUMN data_exports.expires_at IS 'When the export file expires and should be deleted';
COMMENT ON COLUMN data_exports.metadata IS 'Additional metadata about the export request';
COMMENT ON COLUMN data_exports.progress IS 'Export progress (0-100)';
COMMENT ON COLUMN data_exports.current_step IS 'Current step in export process';

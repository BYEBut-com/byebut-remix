-- Update data_exports table to match service expectations

-- Rename file_url to download_url (if file_url exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'data_exports' 
    AND column_name = 'file_url'
  ) THEN
    ALTER TABLE data_exports RENAME COLUMN file_url TO download_url;
  END IF;
END $$;

-- Add new columns that the service expects
ALTER TABLE data_exports ADD COLUMN IF NOT EXISTS progress INTEGER DEFAULT 0 CHECK (progress >= 0 AND progress <= 100);
ALTER TABLE data_exports ADD COLUMN IF NOT EXISTS current_step TEXT;
ALTER TABLE data_exports ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
ALTER TABLE data_exports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Create updated_at function if it doesn't exist
CREATE OR REPLACE FUNCTION update_data_exports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create status timestamps function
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

-- Drop old triggers if they exist
DROP TRIGGER IF EXISTS data_exports_status_timestamps ON data_exports;

-- Create updated_at trigger
DROP TRIGGER IF EXISTS data_exports_updated_at ON data_exports;
CREATE TRIGGER data_exports_updated_at
  BEFORE UPDATE ON data_exports
  FOR EACH ROW
  EXECUTE FUNCTION update_data_exports_updated_at();

-- Create status timestamps trigger
CREATE TRIGGER data_exports_status_timestamps
  BEFORE UPDATE ON data_exports
  FOR EACH ROW
  EXECUTE FUNCTION update_data_exports_status_timestamps();

-- Update comments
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
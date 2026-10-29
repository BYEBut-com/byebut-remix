-- Generated Apps Table - Template-based App Generator
-- Stores generated application code and metadata

CREATE TABLE IF NOT EXISTS generated_apps (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app_name TEXT NOT NULL,
  template TEXT NOT NULL,
  description TEXT,
  region TEXT DEFAULT 'global',
  features TEXT[] DEFAULT '{}',
  customization JSONB DEFAULT '{}',
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'generating', 'generated', 'error')),
  error_message TEXT,
  
  -- Generated files (filepaths → content)
  generated_files JSONB,
  -- Manifest (metadata about generated app)
  manifest JSONB,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  generated_at TIMESTAMP WITH TIME ZONE,
  
  UNIQUE(user_id, app_name)
);

-- Indexes for fast queries
CREATE INDEX idx_generated_apps_user ON generated_apps(user_id);
CREATE INDEX idx_generated_apps_status ON generated_apps(status);
CREATE INDEX idx_generated_apps_created_at ON generated_apps(created_at DESC);

-- Enable RLS
ALTER TABLE generated_apps ENABLE ROW LEVEL SECURITY;

-- Users see only their own generated apps (SELECT)
CREATE POLICY "Users can only view their own generated apps"
  ON generated_apps
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can only create their own apps (INSERT)
CREATE POLICY "Users can only create their own apps"
  ON generated_apps
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can only update their own apps (UPDATE)
CREATE POLICY "Users can only update their own apps"
  ON generated_apps
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can only delete their own apps (DELETE)
CREATE POLICY "Users can only delete their own apps"
  ON generated_apps
  FOR DELETE
  USING (auth.uid() = user_id);

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON generated_apps TO authenticated;
GRANT SELECT ON generated_apps TO anon;

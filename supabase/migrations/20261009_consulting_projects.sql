-- Consulting Projects Table
-- Supports professional services monetization (implementation, optimization, ESG, training)
-- Migration: 20261009_consulting_projects.sql

CREATE TABLE IF NOT EXISTS consulting_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  project_type TEXT NOT NULL CHECK (project_type IN ('implementation', 'optimization', 'esg', 'training')),
  agreed_fee_usd NUMERIC(10,2) NOT NULL,
  estimated_hours INTEGER NOT NULL,
  hourly_rate_usd NUMERIC(10,2) NOT NULL,
  hours_delivered INTEGER DEFAULT 0,
  hours_remaining INTEGER GENERATED ALWAYS AS (estimated_hours - hours_delivered) STORED,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'on_hold', 'cancelled')),
  start_date DATE,
  end_date DATE,
  completion_date DATE,
  invoice_id UUID,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_consulting_customer ON consulting_projects(customer_id);
CREATE INDEX IF NOT EXISTS idx_consulting_org ON consulting_projects(organization_id);
CREATE INDEX IF NOT EXISTS idx_consulting_type ON consulting_projects(project_type);
CREATE INDEX IF NOT EXISTS idx_consulting_status ON consulting_projects(status);
CREATE INDEX IF NOT EXISTS idx_consulting_dates ON consulting_projects(start_date, end_date);

-- Row Level Security
ALTER TABLE consulting_projects ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON consulting_projects
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own projects
CREATE POLICY "users_read_own" ON consulting_projects
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON consulting_projects
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE consulting_projects IS 'Professional services projects (implementation, optimization, ESG, training)';
COMMENT ON COLUMN consulting_projects.hours_remaining IS 'Calculated as estimated_hours - hours_delivered';
COMMENT ON COLUMN consulting_projects.invoice_id IS 'Reference to invoice when project is completed and billed';
COMMENT ON COLUMN consulting_projects.completion_date IS 'Actual date when project was marked complete';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_consulting_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS consulting_updated_at_trigger ON consulting_projects;
CREATE TRIGGER consulting_updated_at_trigger
  BEFORE UPDATE ON consulting_projects
  FOR EACH ROW
  EXECUTE FUNCTION update_consulting_updated_at();

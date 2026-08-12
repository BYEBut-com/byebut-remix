-- Create A/B testing tables for experiment management and tracking

-- Experiment assignments table
CREATE TABLE IF NOT EXISTS experiment_assignments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  experiment_id VARCHAR(100) NOT NULL,
  variant_id VARCHAR(100) NOT NULL,
  assigned_at TIMESTAMP WITH TIME ZONE NOT NULL,
  converted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for experiment_assignments
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_user_id ON experiment_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_experiment_id ON experiment_assignments(experiment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_variant_id ON experiment_assignments(variant_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_user_experiment ON experiment_assignments(user_id, experiment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_converted_at ON experiment_assignments(converted_at) WHERE converted_at IS NOT NULL;

-- Add comments
COMMENT ON TABLE experiment_assignments IS 'Tracks user assignments to A/B test experiments and variants';
COMMENT ON COLUMN experiment_assignments.experiment_id IS 'ID of the experiment (defined in code)';
COMMENT ON COLUMN experiment_assignments.variant_id IS 'ID of the variant the user was assigned to';
COMMENT ON COLUMN experiment_assignments.converted_at IS 'When the user converted (if applicable)';

-- Experiment events table
CREATE TABLE IF NOT EXISTS experiment_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  assignment_id UUID NOT NULL REFERENCES experiment_assignments(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL CHECK (event_type IN ('view', 'click', 'conversion', 'custom')),
  event_name VARCHAR(100),
  metadata JSONB DEFAULT '{}',
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for experiment_events
CREATE INDEX IF NOT EXISTS idx_experiment_events_assignment_id ON experiment_events(assignment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_events_event_type ON experiment_events(event_type);
CREATE INDEX IF NOT EXISTS idx_experiment_events_timestamp ON experiment_events(timestamp);
CREATE INDEX IF NOT EXISTS idx_experiment_events_event_name ON experiment_events(event_name);

-- Add comments
COMMENT ON TABLE experiment_events IS 'Tracks user interactions and events within A/B test experiments';
COMMENT ON COLUMN experiment_events.event_type IS 'Type of event: view, click, conversion, or custom';
COMMENT ON COLUMN experiment_events.event_name IS 'Name of the custom event (if applicable)';
COMMENT ON COLUMN experiment_events.metadata IS 'Additional context about the event';

-- Create trigger for updated_at on experiment_assignments
CREATE OR REPLACE FUNCTION update_experiment_assignments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_experiment_assignments_updated_at
  BEFORE UPDATE ON experiment_assignments
  FOR EACH ROW
  EXECUTE FUNCTION update_experiment_assignments_updated_at();
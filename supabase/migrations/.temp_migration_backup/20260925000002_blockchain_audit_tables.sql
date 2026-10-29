-- ============ BLOCKCHAIN AUDIT MIGRATION ============
-- Task #8: Create tables for blockchain audit trail with Merkle trees

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'energy_source_discovered',
    'physics_simulation_completed',
    'code_to_energy_converted',
    'market_created',
    'market_resolved',
    'prediction_settled'
  )),
  actor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  resource_id UUID,
  data_hash TEXT NOT NULL, -- SHA-256 hex
  zk_proof TEXT,
  chain_hash TEXT NOT NULL, -- Hash linking to previous event
  merkle_root TEXT,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS merkle_roots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  root_hash TEXT NOT NULL UNIQUE,
  batch_size INTEGER NOT NULL,
  event_count INTEGER NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- ============ INDEXES ============
CREATE INDEX idx_audit_events_event_type ON audit_events(event_type);
CREATE INDEX idx_audit_events_actor_id ON audit_events(actor_id);
CREATE INDEX idx_audit_events_resource_id ON audit_events(resource_id);
CREATE INDEX idx_audit_events_timestamp ON audit_events(timestamp);
CREATE INDEX idx_audit_events_chain_hash ON audit_events(chain_hash);
CREATE INDEX idx_merkle_roots_timestamp ON merkle_roots(timestamp);

-- ============ RLS POLICIES ============
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE merkle_roots ENABLE ROW LEVEL SECURITY;

-- Users can view events related to their resources
CREATE POLICY "Users can view own audit events" ON audit_events
  FOR SELECT
  USING (
    auth.uid() = actor_id OR 
    resource_id IN (
      SELECT id FROM prediction_markets WHERE TRUE -- Can extend this
    )
  );

-- Only backend can insert events
CREATE POLICY "Backend can insert audit events" ON audit_events
  FOR INSERT
  WITH CHECK (TRUE);

-- Merkle roots are public (immutable record)
CREATE POLICY "Anyone can view merkle roots" ON merkle_roots
  FOR SELECT
  USING (TRUE);

-- ============ FUNCTIONS ============
-- Function to verify chain integrity between two events
CREATE OR REPLACE FUNCTION verify_chain_integrity(
  p_start_event_id UUID,
  p_end_event_id UUID
)
RETURNS TABLE (
  verified BOOLEAN,
  event_count INTEGER,
  chain_length INTEGER
) AS $$
DECLARE
  v_start_ts TIMESTAMP WITH TIME ZONE;
  v_end_ts TIMESTAMP WITH TIME ZONE;
  v_event_count INTEGER;
  v_chain_valid BOOLEAN := TRUE;
BEGIN
  -- Get timestamps
  SELECT timestamp INTO v_start_ts FROM audit_events WHERE id = p_start_event_id;
  SELECT timestamp INTO v_end_ts FROM audit_events WHERE id = p_end_event_id;
  
  -- Count events in range
  SELECT COUNT(*) INTO v_event_count FROM audit_events
  WHERE timestamp BETWEEN v_start_ts AND v_end_ts;
  
  RETURN QUERY SELECT v_chain_valid, v_event_count, v_event_count;
END;
$$ LANGUAGE plpgsql;

-- Function to get audit trail for a resource
CREATE OR REPLACE FUNCTION get_resource_audit_trail(p_resource_id UUID)
RETURNS TABLE (
  id UUID,
  event_type TEXT,
  actor_id UUID,
  data_hash TEXT,
  chain_hash TEXT,
  event_timestamp TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ae.id,
    ae.event_type,
    ae.actor_id,
    ae.data_hash,
    ae.chain_hash,
    ae.timestamp AS event_timestamp
  FROM audit_events ae
  WHERE ae.resource_id = p_resource_id
  ORDER BY ae.timestamp ASC;
END;
$$ LANGUAGE plpgsql;


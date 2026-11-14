-- Geo-Routing and Multi-region Deployment Tables
-- FASE 4.1: Multi-region deployment

-- Regions configuration table
CREATE TABLE IF NOT EXISTS regions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  cdn_endpoint TEXT NOT NULL,
  priority INTEGER NOT NULL CHECK (priority >= 1 AND priority <= 10),
  enabled BOOLEAN NOT NULL DEFAULT true,
  country TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude DECIMAL(9, 6) NOT NULL,
  longitude DECIMAL(9, 6) NOT NULL,
  health_status TEXT NOT NULL DEFAULT 'healthy' CHECK (health_status IN ('healthy', 'degraded', 'down')),
  last_health_check TIMESTAMP WITH TIME ZONE,
  response_time_ms INTEGER,
  uptime_percentage DECIMAL(5, 2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Routing decisions log
CREATE TABLE IF NOT EXISTS routing_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  ip_address TEXT,
  user_country TEXT,
  user_city TEXT,
  user_latitude DECIMAL(9, 6),
  user_longitude DECIMAL(9, 6),
  selected_region_id TEXT NOT NULL REFERENCES regions(id),
  fallback_available BOOLEAN NOT NULL,
  estimated_latency_ms INTEGER,
  reason TEXT,
  actual_latency_ms INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- CDN cache purge logs
CREATE TABLE IF NOT EXISTS cdn_cache_purges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  triggered_by TEXT NOT NULL,
  urls_purged INTEGER NOT NULL,
  url_patterns TEXT[],
  status TEXT NOT NULL CHECK (status IN ('pending', 'success', 'failed')),
  error_message TEXT,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Database replication status
CREATE TABLE IF NOT EXISTS db_replication_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_region TEXT NOT NULL,
  replica_region TEXT NOT NULL,
  lag_seconds INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('syncing', 'healthy', 'lagging', 'error')),
  last_check TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  checked_by TEXT NOT NULL
);

-- Failover events log
CREATE TABLE IF NOT EXISTS failover_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_region TEXT NOT NULL,
  to_region TEXT NOT NULL,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('manual', 'automatic', 'health_check')),
  reason TEXT NOT NULL,
  triggered_by TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('initiated', 'success', 'failed')),
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  metadata JSONB
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_routing_decisions_user_id ON routing_decisions(user_id);
CREATE INDEX IF NOT EXISTS idx_routing_decisions_ip_address ON routing_decisions(ip_address);
CREATE INDEX IF NOT EXISTS idx_routing_decisions_created_at ON routing_decisions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_routing_decisions_region_id ON routing_decisions(selected_region_id);

CREATE INDEX IF NOT EXISTS idx_cdn_purges_status ON cdn_cache_purges(status);
CREATE INDEX IF NOT EXISTS idx_cdn_purges_created_at ON cdn_cache_purges(started_at DESC);

CREATE INDEX IF NOT EXISTS idx_db_replication_status_replica_region ON db_replication_status(replica_region);
CREATE INDEX IF NOT EXISTS idx_db_replication_status_last_check ON db_replication_status(last_check DESC);

CREATE INDEX IF NOT EXISTS idx_failover_events_from_region ON failover_events(from_region);
CREATE INDEX IF NOT EXISTS idx_failover_events_to_region ON failover_events(to_region);
CREATE INDEX IF NOT EXISTS idx_failover_events_created_at ON failover_events(started_at DESC);

-- Insert default regions
INSERT INTO regions (id, name, endpoint, cdn_endpoint, priority, enabled, country, city, latitude, longitude, health_status, response_time_ms, uptime_percentage) VALUES
  ('us-east-1', 'US East (N. Virginia)', 'https://api-us-east.byebut.com', 'https://cdn-us-east.byebut.com', 1, true, 'US', 'Ashburn', 39.0437, -77.4875, 'healthy', 50, 99.9),
  ('us-west-2', 'US West (Oregon)', 'https://api-us-west.byebut.com', 'https://cdn-us-west.byebut.com', 2, true, 'US', 'Portland', 45.5152, -122.6784, 'healthy', 80, 99.8),
  ('eu-west-1', 'EU West (Ireland)', 'https://api-eu-west.byebut.com', 'https://cdn-eu-west.byebut.com', 3, true, 'IE', 'Dublin', 53.3498, -6.2603, 'healthy', 120, 99.7),
  ('ap-southeast-1', 'Asia Pacific (Singapore)', 'https://api-ap-southeast.byebut.com', 'https://cdn-ap-southeast.byebut.com', 4, true, 'SG', 'Singapore', 1.3521, 103.8198, 'healthy', 150, 99.6),
  ('sa-east-1', 'South America (São Paulo)', 'https://api-sa-east.byebut.com', 'https://cdn-sa-east.byebut.com', 5, true, 'BR', 'São Paulo', -23.5505, -46.6333, 'healthy', 180, 99.5)
ON CONFLICT (id) DO NOTHING;

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger for regions table
CREATE TRIGGER update_regions_updated_at
  BEFORE UPDATE ON regions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
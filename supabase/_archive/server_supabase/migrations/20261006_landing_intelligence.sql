-- Landing Intelligence - Universo 1: Conversión en Tiempo Real
-- COHESIÓN/DISREGACIÓN/INTUICIÓN
-- Aprende patrones de navegación en landing para predicción de conversión

-- Tabla de eventos de navegación
CREATE TABLE IF NOT EXISTS landing_navigation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  section TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('view', 'scroll', 'click', 'hover', 'form_submit', 'abandon')),
  duration_ms INTEGER,
  metadata JSONB DEFAULT '{}',
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de sesiones de landing
CREATE TABLE IF NOT EXISTS landing_sessions (
  session_id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_activity TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  sections_visited TEXT[] DEFAULT '{}',
  time_per_section JSONB DEFAULT '{}',
  scroll_depth INTEGER DEFAULT 0,
  clicks_count INTEGER DEFAULT 0,
  form_interactions INTEGER DEFAULT 0,
  predicted_segment TEXT CHECK (predicted_segment IN ('families', 'enterprise', 'schools', 'government', 'healthcare', 'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg', 'unknown')) DEFAULT 'unknown',
  segment_confidence NUMERIC(3,2) DEFAULT 0.00 CHECK (segment_confidence >= 0 AND segment_confidence <= 1),
  conversion_probability NUMERIC(3,2) DEFAULT 0.00 CHECK (conversion_probability >= 0 AND conversion_probability <= 1)
);

-- Tabla de segmentación de usuarios
CREATE TABLE IF NOT EXISTS user_segmentation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  predicted_segment TEXT NOT NULL CHECK (predicted_segment IN ('families', 'enterprise', 'schools', 'government', 'healthcare', 'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg', 'unknown')),
  segment_confidence NUMERIC(3,2) DEFAULT 0.00 CHECK (segment_confidence >= 0 AND segment_confidence <= 1),
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_landing_navigation_events_session_id ON landing_navigation_events(session_id);
CREATE INDEX IF NOT EXISTS idx_landing_navigation_events_user_id ON landing_navigation_events(user_id);
CREATE INDEX IF NOT EXISTS idx_landing_navigation_events_timestamp ON landing_navigation_events(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_landing_navigation_events_section ON landing_navigation_events(section);

CREATE INDEX IF NOT EXISTS idx_landing_sessions_user_id ON landing_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_landing_sessions_last_activity ON landing_sessions(last_activity DESC);
CREATE INDEX IF NOT EXISTS idx_landing_sessions_predicted_segment ON landing_sessions(predicted_segment);

CREATE INDEX IF NOT EXISTS idx_user_segmentation_user_id ON user_segmentation(user_id);
CREATE INDEX IF NOT EXISTS idx_user_segmentation_predicted_segment ON user_segmentation(predicted_segment);

-- RLS Policies
ALTER TABLE landing_navigation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE landing_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_segmentation ENABLE ROW LEVEL SECURITY;

-- Policy: Landing navigation events - insert para todos (público tracking)
CREATE POLICY "landing_navigation_events_insert_public"
ON landing_navigation_events FOR INSERT
WITH CHECK (true);

-- Policy: Landing navigation events - select para usuarios autenticados
CREATE POLICY "landing_navigation_events_select_auth"
ON landing_navigation_events FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Policy: Landing sessions - insert para todos
CREATE POLICY "landing_sessions_insert_public"
ON landing_sessions FOR INSERT
WITH CHECK (true);

-- Policy: Landing sessions - select para usuarios autenticados
CREATE POLICY "landing_sessions_select_auth"
ON landing_sessions FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Policy: User segmentation - insert/update solo para service role
CREATE POLICY "user_segmentation_service_role"
ON user_segmentation FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

-- Policy: User segmentation - select para usuarios autenticados (su propio segmento)
CREATE POLICY "user_segmentation_select_own"
ON user_segmentation FOR SELECT
USING (auth.uid() = user_id);

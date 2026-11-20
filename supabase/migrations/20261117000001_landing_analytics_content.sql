-- ============================================================================
-- MIGRATION: Landing Analytics + Content Store (2026-11-17)
-- ============================================================================
-- Purpose: Landing auto-actualizable — telemetría real + content store con
--          approval queue. Cierra el loop predict→execute→learn de la landing.
--
-- Tablas:
-- 1. landing_navigation_events — eventos de comportamiento (scroll/click/view)
--    Persiste lo que landingIntelligenceService.trackNavigationEvent() ya
--    intentaba guardar (la tabla nunca existió → persistEvent fallaba en silencio).
-- 2. user_segmentation — segmento predicho por sesión/usuario
--    (updateUserSegment() también fallaba: la migración 20261108 creó
--    user_segment_profiles, nombre distinto).
-- 3. landing_sessions — rollup por sesión para métricas agregadas.
-- 4. landing_content — content store: drafts de agentes → pending_approval →
--    live. El frontend lee solo status='live' vía API pública de Express.
-- 5. landing_ab_assignments — asignación server-side de variantes A/B.
-- ============================================================================

-- ============================================================================
-- 1. LANDING_NAVIGATION_EVENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.landing_navigation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  user_id UUID,
  section TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN (
    'view', 'scroll', 'click', 'hover', 'form_submit', 'abandon'
  )),
  duration_ms INTEGER,
  metadata JSONB DEFAULT '{}'::jsonb,
  segment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_landing_nav_events_session
  ON public.landing_navigation_events(session_id);
CREATE INDEX IF NOT EXISTS idx_landing_nav_events_created
  ON public.landing_navigation_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_landing_nav_events_section
  ON public.landing_navigation_events(section, action);
CREATE INDEX IF NOT EXISTS idx_landing_nav_events_segment
  ON public.landing_navigation_events(segment) WHERE segment IS NOT NULL;

COMMENT ON TABLE public.landing_navigation_events IS
  'Eventos de comportamiento anónimos de la landing (scroll depth, clicks, vistas por sección). Sin fingerprinting — session_id UUID por pestaña.';

-- ============================================================================
-- 2. USER_SEGMENTATION — segmento predicho por usuario
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_segmentation (
  user_id UUID PRIMARY KEY,
  predicted_segment TEXT NOT NULL DEFAULT 'unknown',
  segment_confidence DOUBLE PRECISION DEFAULT 0,
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

COMMENT ON TABLE public.user_segmentation IS
  'Segmento predicho por comportamiento de navegación. Distinto de user_segment_profiles (declarado en signup).';

-- ============================================================================
-- 3. LANDING_SESSIONS — rollup por sesión
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.landing_sessions (
  session_id UUID PRIMARY KEY,
  user_id UUID,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_activity TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  predicted_segment TEXT DEFAULT 'unknown',
  segment_confidence DOUBLE PRECISION DEFAULT 0,
  scroll_depth DOUBLE PRECISION DEFAULT 0,
  clicks_count INTEGER DEFAULT 0,
  sections_visited TEXT[] DEFAULT ARRAY[]::TEXT[],
  converted BOOLEAN DEFAULT FALSE,
  conversion_goal TEXT
);

CREATE INDEX IF NOT EXISTS idx_landing_sessions_started
  ON public.landing_sessions(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_landing_sessions_segment
  ON public.landing_sessions(predicted_segment);

COMMENT ON TABLE public.landing_sessions IS
  'Una fila por sesión de landing. Alimentada por el cliente vía /landing/intelligence/track (upsert por session_id).';

-- ============================================================================
-- 4. LANDING_CONTENT — content store con approval queue
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.landing_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id TEXT NOT NULL,
  segment TEXT NOT NULL DEFAULT '*',
  locale TEXT NOT NULL DEFAULT 'es',
  fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'pending_approval', 'live', 'archived'
  )),
  version INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'human',
  created_by TEXT,
  approved_by TEXT,
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Una sola versión 'live' por (section, segment, locale); drafts/pending ilimitados
CREATE UNIQUE INDEX IF NOT EXISTS idx_landing_content_live_unique
  ON public.landing_content(section_id, segment, locale)
  WHERE status = 'live';

CREATE INDEX IF NOT EXISTS idx_landing_content_status
  ON public.landing_content(status, section_id);
CREATE INDEX IF NOT EXISTS idx_landing_content_section_segment
  ON public.landing_content(section_id, segment, locale);

COMMENT ON TABLE public.landing_content IS
  'Contenido de secciones de la landing. Flujo: draft (agente/humano) → pending_approval → live (o archived). El frontend solo lee live; segment=''*'' = fallback global.';

-- Trigger: updated_at automático
CREATE OR REPLACE FUNCTION public.landing_content_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS landing_content_updated_at ON public.landing_content;
CREATE TRIGGER landing_content_updated_at
  BEFORE UPDATE ON public.landing_content
  FOR EACH ROW
  EXECUTE FUNCTION public.landing_content_touch_updated_at();

-- ============================================================================
-- 5. LANDING_AB_ASSIGNMENTS — A/B testing server-side
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.landing_ab_assignments (
  test_name TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  variant TEXT NOT NULL,
  conversions INTEGER NOT NULL DEFAULT 0,
  first_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (test_name, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_landing_ab_test
  ON public.landing_ab_assignments(test_name, variant);

COMMENT ON TABLE public.landing_ab_assignments IS
  'Asignación persistente de variantes A/B por sujeto anónimo (localStorage UUID). Hash determinista — el server decide, no el cliente.';

-- ============================================================================
-- 6. RLS + GRANTS
-- ============================================================================

ALTER TABLE public.landing_navigation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_segmentation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landing_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landing_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landing_ab_assignments ENABLE ROW LEVEL SECURITY;

-- Eventos y sesiones: solo service_role (Express pool escribe directo;
-- RLS no aplica a conexiones pg directas del owner, pero cubre PostgREST).
CREATE POLICY "service_role full access nav events"
  ON public.landing_navigation_events FOR ALL TO service_role
  USING (TRUE) WITH CHECK (TRUE);

CREATE POLICY "service_role full access user_segmentation"
  ON public.user_segmentation FOR ALL TO service_role
  USING (TRUE) WITH CHECK (TRUE);

CREATE POLICY "service_role full access landing_sessions"
  ON public.landing_sessions FOR ALL TO service_role
  USING (TRUE) WITH CHECK (TRUE);

CREATE POLICY "service_role full access landing_ab"
  ON public.landing_ab_assignments FOR ALL TO service_role
  USING (TRUE) WITH CHECK (TRUE);

-- Contenido: lectura pública SOLO de lo live (cualquier cliente puede leer
-- la landing; los drafts nunca salen por PostgREST anon).
CREATE POLICY "public read live landing content"
  ON public.landing_content FOR SELECT
  TO anon, authenticated
  USING (status = 'live');

CREATE POLICY "service_role full access landing_content"
  ON public.landing_content FOR ALL TO service_role
  USING (TRUE) WITH CHECK (TRUE);

REVOKE ALL ON public.landing_navigation_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.user_segmentation FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.landing_sessions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.landing_ab_assignments FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.landing_content TO anon, authenticated;
GRANT ALL ON public.landing_content TO service_role;
GRANT ALL ON public.landing_navigation_events TO service_role;
GRANT ALL ON public.user_segmentation TO service_role;
GRANT ALL ON public.landing_sessions TO service_role;
GRANT ALL ON public.landing_ab_assignments TO service_role;

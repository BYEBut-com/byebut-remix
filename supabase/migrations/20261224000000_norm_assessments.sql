-- Norms Layer — persistencia de evaluaciones de readiness (Vertical A).
--
-- POST /api/v1/norms/assess hoy es stateless: devuelve el reporte +
-- pack_hash pero no lo guarda. Esta tabla permite:
--   - historial de evaluaciones por org/estándar/país
--   - endpoint público GET /api/v1/norms/score/:pack_hash (verificación
--     del "imán gratis" del GTM: terceros verifican el reporte sin login)
--   - base para el dashboard de compliance cuando exista la vertical
--
-- pack_hash es UNIQUE: el mismo reporte canónico no se duplica.
-- El reporte completo queda en JSONB (clauses + checks + evidencia).

CREATE TABLE IF NOT EXISTS public.norm_assessments (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  standard_id       TEXT        NOT NULL,
  standard_name     TEXT        NOT NULL,
  standard_version  TEXT        NOT NULL,
  country           TEXT        NOT NULL,
  org_id            TEXT,
  readiness_score   INTEGER     NOT NULL,
  mandatory_score   INTEGER     NOT NULL,
  pack_hash         TEXT        NOT NULL,
  report            JSONB       NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_norm_assessments_pack_hash
  ON public.norm_assessments (pack_hash);

CREATE INDEX IF NOT EXISTS idx_norm_assessments_org
  ON public.norm_assessments (org_id, created_at DESC)
  WHERE org_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_norm_assessments_standard
  ON public.norm_assessments (standard_id, country, created_at DESC);

ALTER TABLE public.norm_assessments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_all_norm_assessments" ON public.norm_assessments;
CREATE POLICY "service_role_all_norm_assessments"
  ON public.norm_assessments FOR ALL TO service_role
  USING (true) WITH CHECK (true);

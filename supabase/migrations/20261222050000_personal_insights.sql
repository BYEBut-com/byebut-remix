-- Personal System Agent — insights destilados de telemetría self-mode.
-- El device-agent corre en modo "personal-only" (sin enrollment) en la
-- máquina del propio usuario; el destilador comprime los JSONL crudos
-- en insights canónicos que consume el prediction-sidecar/dashboards.
--
-- SIN user_id: en modo personal aún no hay cuenta asociada. Cuando el
-- device se enrola, se puede backfill por device_id/machine fingerprint.

CREATE TABLE IF NOT EXISTS public.personal_insights (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  generated_at  TIMESTAMPTZ NOT NULL,
  window_hours  INTEGER,
  modules       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  derived       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  source        TEXT        NOT NULL DEFAULT 'personal-system-agent',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_personal_insights_generated
  ON public.personal_insights (generated_at DESC);

-- RLS: solo service_role (el endpoint es loopback-only; los insights
-- se leen vía API autenticada en el futuro).
ALTER TABLE public.personal_insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_all_personal_insights" ON public.personal_insights;
CREATE POLICY "service_role_all_personal_insights"
  ON public.personal_insights FOR ALL TO service_role
  USING (true) WITH CHECK (true);

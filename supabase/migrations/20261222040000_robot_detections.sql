-- Robot Twin FPV — descriptores de detección on-device (spec:
-- docs/ROBOT_TWIN_FPV_SPEC.md §3.3 y §6). NUNCA se persisten frames
-- crudos: solo label/conf/bbox/track_id emitidos por el device-agent.
--
-- device_id referencia lógica a devices_unified.device_id (TEXT), igual
-- que device_telemetry_samples — sin FK con CASCADE para no perder
-- historial si se elimina el device.

CREATE TABLE IF NOT EXISTS public.robot_detections (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id    TEXT        NOT NULL,
  user_id      UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ts_ms        BIGINT      NOT NULL,
  seq          BIGINT      NOT NULL,
  label        TEXT        NOT NULL,
  conf         NUMERIC     NOT NULL,
  bbox         JSONB       NOT NULL DEFAULT '[]'::jsonb,
  track_id     INTEGER,
  model        TEXT        NOT NULL DEFAULT 'frame-diff-heuristic',
  thought_ref  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_robot_detections_device_ts
  ON public.robot_detections (device_id, ts_ms DESC);

CREATE INDEX IF NOT EXISTS idx_robot_detections_label_ts
  ON public.robot_detections (label, ts_ms DESC);

-- RLS: mismo patrón que device_telemetry_samples — service_role full
-- access (el backend usa supabaseAdmin); los usuarios leen solo lo suyo
-- vía API (el service verifica ownership antes de consultar).
ALTER TABLE public.robot_detections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_all_robot_detections" ON public.robot_detections;
CREATE POLICY "service_role_all_robot_detections"
  ON public.robot_detections FOR ALL TO service_role
  USING (true) WITH CHECK (true);

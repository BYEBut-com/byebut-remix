-- Wearable Bridge Fase A + Arita Fase 3 — tabla canónica de telemetría
-- de series temporales (contrato público ts/metric/value/unit).
--
-- Contexto: `device_telemetry` (existente) es un snapshot de salud del
-- dispositivo (cpu_usage/memory_usage/network_status) — NO es la tabla de
-- métricas. `device_telemetry` del staging_baseline local tenía el shape
-- correcto por accidente; remoto nunca lo tuvo. Esta tabla nueva unifica
-- ambos entornos con el contrato real que consume
-- server/services/deviceTelemetry.ts.
--
-- device_id referencia lógica a devices_unified.device_id (TEXT), igual
-- que device_telemetry original — no FK con CASCADE para no perder
-- historial si se elimina el device.

CREATE TABLE IF NOT EXISTS public.device_telemetry_samples (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id    TEXT        NOT NULL,
  user_id      UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  metric_type  TEXT        NOT NULL,
  metric_value NUMERIC     NOT NULL,
  unit         TEXT,
  metadata     JSONB       NOT NULL DEFAULT '{}'::jsonb,
  recorded_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_device_telemetry_samples_device_metric_ts
  ON public.device_telemetry_samples (device_id, metric_type, recorded_at DESC);

-- RLS: mismo patrón que device_telemetry/device_commands — service_role
-- full access (el backend usa supabaseAdmin); los usuarios leen solo lo
-- suyo vía API (el service verifica ownership antes de consultar).
ALTER TABLE public.device_telemetry_samples ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_all_device_telemetry_samples" ON public.device_telemetry_samples;
CREATE POLICY "service_role_all_device_telemetry_samples"
  ON public.device_telemetry_samples FOR ALL TO service_role
  USING (true) WITH CHECK (true);

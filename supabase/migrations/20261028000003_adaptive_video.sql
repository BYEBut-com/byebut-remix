-- Migración para Adaptive Video Generation (Jobs y Parámetros Predictivos)
CREATE TABLE IF NOT EXISTS public.adaptive_video_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  prompt TEXT NOT NULL,
  user_context TEXT,
  adapted_resolution TEXT,
  adapted_bitrate_kbps INTEGER,
  adapted_style TEXT,
  prediction_applied BOOLEAN DEFAULT false,
  adaptation_reason TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed')),
  estimated_duration_secs INTEGER,
  created_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.adaptive_video_jobs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'adaptive_video_jobs' AND policyname = 'own_adaptive_jobs'
  ) THEN
    CREATE POLICY "own_adaptive_jobs" ON public.adaptive_video_jobs
      FOR ALL USING (user_id = auth.uid()::text OR user_id IS NULL OR auth.role() = 'service_role');
  END IF;
END $$;


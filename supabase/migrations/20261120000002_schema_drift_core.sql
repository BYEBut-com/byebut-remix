-- 20261120000002_schema_drift_core.sql
-- Cierra drift de schema verificado en Fase 0 (E2E local 2026-11-20):
--   - public.users NO existe; el código fue refactorizado a public.profiles
--     (canónica desde 20261102000001). Acá se agregan las columnas que el
--     código legacy de `users` necesita y que profiles no tenía.
--   - Tablas ausentes en remoto que el backend consulta activamente:
--     family_state, child_profiles, screen_time_logs, device_rules, videos.
-- Evidencia: server/routes/{leaderboard,gamificationEvents,childProfiles,
-- metaverse,deviceRules,video}.ts, server/services/{aiML,retention,upsell}.

-- ─── 1. profiles: columnas que el código (antes `users`) requiere ──────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS age_verified boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS parental_consent_status text,
  ADD COLUMN IF NOT EXISTS last_active timestamptz,
  ADD COLUMN IF NOT EXISTS company_name text,
  ADD COLUMN IF NOT EXISTS industry text,
  ADD COLUMN IF NOT EXISTS company_size text,
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_profiles_last_active ON public.profiles(last_active);

-- ─── 2. family_state (leaderboard + gamificationEvents) ────────────────
CREATE TABLE IF NOT EXISTS public.family_state (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_xp integer NOT NULL DEFAULT 0,
  kid_coins integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.family_state ENABLE ROW LEVEL SECURITY;

-- ─── 3. child_profiles (childProfiles.ts + metaverse.ts) ───────────────
-- Schema unión: childProfiles.ts escribe child_id/display_name/avatar_emoji;
-- metaverse.ts lee id/name/avatar_url/metadata. Ambas conviven.
CREATE TABLE IF NOT EXISTS public.child_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id text,
  parent_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text,
  display_name text,
  avatar_url text,
  avatar_emoji text,
  theme_color text,
  birth_date date,
  grade_level text,
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  notification_preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_child_profiles_parent ON public.child_profiles(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_child_profiles_child_id ON public.child_profiles(child_id);

ALTER TABLE public.child_profiles ENABLE ROW LEVEL SECURITY;

-- ─── 4. screen_time_logs (metaverse.ts) ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.screen_time_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  date date NOT NULL,
  minutes integer NOT NULL DEFAULT 0,
  app_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_screen_time_logs_user_date ON public.screen_time_logs(user_id, date);

ALTER TABLE public.screen_time_logs ENABLE ROW LEVEL SECURITY;

-- ─── 5. device_rules (deviceRules.ts + metaverse.ts) ───────────────────
CREATE TABLE IF NOT EXISTS public.device_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_device_id uuid NOT NULL,
  rule_type text NOT NULL,
  rule_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  priority integer NOT NULL DEFAULT 50,
  schedule jsonb NOT NULL DEFAULT '{}'::jsonb,
  exceptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  is_enforced boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_device_rules_device ON public.device_rules(child_device_id);

-- NOTA: en remoto `child_devices` es una VIEW (sobre devices_unified), no una
-- tabla — no se puede crear FK. La integridad la valida la route
-- (deviceRules.ts chequea parent_user_id antes de insertar).

ALTER TABLE public.device_rules ENABLE ROW LEVEL SECURITY;

-- ─── 6. videos (server/routes/video.ts — pg pool, DATABASE_URL) ────────
-- Columnas derivadas de server/schemas/video.ts (VideoResponseSchema).
CREATE TABLE IF NOT EXISTS public.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  storage_url text NOT NULL,
  thumbnail_url text,
  duration_seconds integer,
  bitrate_kbps integer,
  resolution text,
  file_size_bytes bigint,
  scheduled_at timestamptz,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','scheduled','published','failed','archived')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_videos_user ON public.videos(user_id);

ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;

-- ─── 7. FK devices.user_id → profiles (habilita embed `devices(*)`) ────
-- Solo si devices es tabla real (en remoto es VIEW → se omite).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
             WHERE table_schema='public' AND table_name='devices'
               AND table_type='BASE TABLE')
     AND NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'devices_user_id_profiles_fkey'
  ) THEN
    ALTER TABLE public.devices
      ADD CONSTRAINT devices_user_id_profiles_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) NOT VALID;
  END IF;
END $$;

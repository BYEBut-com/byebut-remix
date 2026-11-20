-- ============================================================================
-- MIGRATION: Studio Gallery — opt-in public showcase for generated apps
-- ============================================================================
-- Purpose: Persist generated apps in generated_apps (writes were never wired —
--          the table was read-only until now) and add gallery opt-in columns.
--
-- is_public=true  → aparece en GET /api/v1/studio/gallery (vitrina pública).
-- gallery_description → texto corto que muestra la vitrina.
-- domain          → blueprint.domain para filtrar el gallery (?domain=).
-- ============================================================================

ALTER TABLE generated_apps
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS gallery_description TEXT,
  ADD COLUMN IF NOT EXISTS domain TEXT,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_generated_apps_public
  ON generated_apps (is_public, published_at DESC)
  WHERE is_public = true;

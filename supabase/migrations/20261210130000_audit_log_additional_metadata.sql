-- Drift fix (GLYPH_E2E_ANALYSIS_2026-12-10 §2.3): audit_log.additional_metadata
-- existe en supabase/migrations/20261124000000_ghost_tables_restore.sql pero el
-- CREATE TABLE IF NOT EXISTS no agrega columnas a tablas preexistentes — la
-- tabla audit_log ya existía (20260802 consolidated schema) sin la columna y
-- el schema cache remoto nunca la expuso. auditLogger cae al fallback
-- "legacy row" y descarta todo el metadata rico (incluido glyph consume).
alter table public.audit_log
  add column if not exists additional_metadata jsonb;

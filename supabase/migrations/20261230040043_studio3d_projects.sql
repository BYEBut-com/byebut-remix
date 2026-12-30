-- ============================================================================
-- Migration: Studio 3D Projects
-- Created: 2026-12-30 01:00:43 UYT
-- Purpose: Tabla de persistencia para proyectos/escenas del Studio 3D Editor
-- ============================================================================

-- Crear tabla studio3d_projects
CREATE TABLE IF NOT EXISTS studio3d_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  scene_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  thumbnail_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_studio3d_projects_user_id 
  ON studio3d_projects(user_id);

CREATE INDEX IF NOT EXISTS idx_studio3d_projects_updated_at 
  ON studio3d_projects(updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_studio3d_projects_user_updated 
  ON studio3d_projects(user_id, updated_at DESC);

-- Índice GIN para búsqueda en scene_data (opcional, útil para queries complejas)
CREATE INDEX IF NOT EXISTS idx_studio3d_projects_scene_data 
  ON studio3d_projects USING GIN (scene_data);

-- RLS (Row Level Security) — usuarios solo ven sus propios proyectos
ALTER TABLE studio3d_projects ENABLE ROW LEVEL SECURITY;

-- Policy: SELECT — usuarios autenticados ven solo sus proyectos
CREATE POLICY studio3d_projects_select_own 
  ON studio3d_projects 
  FOR SELECT 
  USING (auth.uid() = user_id);

-- Policy: INSERT — usuarios autenticados pueden crear proyectos propios
CREATE POLICY studio3d_projects_insert_own 
  ON studio3d_projects 
  FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

-- Policy: UPDATE — usuarios pueden actualizar solo sus proyectos
CREATE POLICY studio3d_projects_update_own 
  ON studio3d_projects 
  FOR UPDATE 
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: DELETE — usuarios pueden eliminar solo sus proyectos
CREATE POLICY studio3d_projects_delete_own 
  ON studio3d_projects 
  FOR DELETE 
  USING (auth.uid() = user_id);

-- Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_studio3d_projects_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_studio3d_projects_updated_at
  BEFORE UPDATE ON studio3d_projects
  FOR EACH ROW
  EXECUTE FUNCTION update_studio3d_projects_updated_at();

-- Comentarios para documentación
COMMENT ON TABLE studio3d_projects IS 'Proyectos/escenas del Studio 3D Editor — persistencia de EditorState completo';
COMMENT ON COLUMN studio3d_projects.scene_data IS 'Serialización JSONB del EditorState: sceneObjects[], animations[], grid settings, etc.';
COMMENT ON COLUMN studio3d_projects.thumbnail_url IS 'URL opcional de thumbnail/preview (puede ser Cloudflare R2 o data URL)';

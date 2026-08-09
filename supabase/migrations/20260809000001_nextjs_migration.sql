-- Migración para alinear esquema SQL con proyecto Next.js
-- Esta migración agrega campos faltantes necesarios para el frontend Next.js
-- y elimina cualquier "ruido" del proyecto React anterior

-- ============================================================================
-- TABLA: ORGANIZATIONS
-- ============================================================================

-- Agregar campos faltantes que usa el frontend Next.js
ALTER TABLE organizations 
  ADD COLUMN IF NOT EXISTS industry VARCHAR(100),
  ADD COLUMN IF NOT EXISTS size INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS timezone VARCHAR(50) DEFAULT 'America/Montevideo',
  ADD COLUMN IF NOT EXISTS total_members INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS active_users_30d INTEGER DEFAULT 0;

-- Crear índices para nuevos campos
CREATE INDEX IF NOT EXISTS idx_organizations_industry ON organizations(industry);
CREATE INDEX IF NOT EXISTS idx_organizations_size ON organizations(size);
CREATE INDEX IF NOT EXISTS idx_organizations_timezone ON organizations(timezone);

-- ============================================================================
-- TABLA: DEVICES
-- ============================================================================

-- Los campos ya existen en el esquema actual, solo actualizamos comentarios
COMMENT ON COLUMN devices.enforcement_status IS 'pending | active | disabled | error (Next.js aligned)';
COMMENT ON COLUMN devices.device_type IS 'android | ios | web | desktop | windows | macos | linux (Next.js aligned)';

-- ============================================================================
-- LIMPIEZA DE "RUIDO" DEL PROYECTO REACT ANTERIOR
-- ============================================================================

-- Eliminar cualquier tabla/columna que no se use en el proyecto Next.js
-- (Esto se puede ajustar según sea necesario)

-- Verificar si hay tablas obsoletas del proyecto React
-- NOTA: No dropeamos tablas sin confirmación, solo documentamos
-- Las siguientes tablas podrían ser obsoletas si no se usan en Next.js:
-- - old_react_sessions (si existe)
-- - react_cache (si existe)
-- - cualquier tabla con prefijo "legacy_" o "old_"

-- ============================================================================
-- VERIFICACIÓN DE CONSISTENCIA
-- ============================================================================

-- Crear función para verificar consistencia entre esquema y TypeScript
CREATE OR REPLACE FUNCTION verify_schema_consistency()
RETURNS TABLE(table_name TEXT, inconsistency TEXT) AS $$
BEGIN
  -- Verificar organizaciones
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'organizations' AND column_name = 'industry'
  ) THEN
    RETURN QUERY SELECT 'organizations', 'Missing column: industry';
  END IF;
  
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'organizations' AND column_name = 'timezone'
  ) THEN
    RETURN QUERY SELECT 'organizations', 'Missing column: timezone';
  END IF;
  
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'organizations' AND column_name = 'total_members'
  ) THEN
    RETURN QUERY SELECT 'organizations', 'Missing column: total_members';
  END IF;
  
  -- Verificar devices
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'devices' AND column_name = 'enforcement_enabled'
  ) THEN
    RETURN QUERY SELECT 'devices', 'Missing column: enforcement_enabled';
  END IF;
  
  RETURN;
END;
$$ LANGUAGE plpgsql;

-- Ejecutar verificación
SELECT * FROM verify_schema_consistency();

-- ============================================================================
-- FINALIZACIÓN
-- ============================================================================

-- Actualizar timestamp de última migración
-- (El trigger update_updated_at_column debería manejar esto automáticamente)

COMMENT ON TABLE organizations IS 'Organizaciones enterprise para multi-tenancy (Next.js aligned)';
COMMENT ON TABLE devices IS 'Dispositivos de usuarios (Next.js aligned)';

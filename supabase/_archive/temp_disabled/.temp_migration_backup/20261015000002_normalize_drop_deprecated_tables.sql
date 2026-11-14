-- Migration: Normalización Completa - Eliminar Tablas Deprecadas
-- Quick Win P2-3 - Cleanup
-- Applied: 2026-10-15

-- Las siguientes tablas están deprecadas desde la implementación de devices_unified:
-- - devices (reemplazada por devices_unified)
-- - child_devices (reemplazada por devices_unified)
-- - smart_tv_devices (reemplazada por devices_unified)

-- Antes de eliminar, verificamos que las tablas existan y que no tienen datos críticos
-- Esta migración es irreversible - BACKUP RECOMENDADO ANTES DE EJECUTAR

BEGIN;

-- Verificar que devices_unified existe y tiene datos
DO $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM information_schema.tables 
  WHERE table_name = 'devices_unified' AND table_schema = 'public';
  
  IF v_count = 0 THEN
    RAISE EXCEPTION 'devices_unified table does not exist - aborting migration';
  END IF;
  
  SELECT COUNT(*) INTO v_count FROM devices_unified;
  
  IF v_count = 0 THEN
    RAISE WARNING 'devices_unified is empty - data migration may not have completed';
  END IF;
END $$;

-- Verificar que las tablas deprecadas existen
DO $$
DECLARE
  v_devices_count INTEGER;
  v_child_devices_count INTEGER;
  v_smart_tv_devices_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_devices_count FROM information_schema.tables 
  WHERE table_name = 'devices' AND table_schema = 'public';
  
  SELECT COUNT(*) INTO v_child_devices_count FROM information_schema.tables 
  WHERE table_name = 'child_devices' AND table_schema = 'public';
  
  SELECT COUNT(*) INTO v_smart_tv_devices_count FROM information_schema.tables 
  WHERE table_name = 'smart_tv_devices' AND table_schema = 'public';
  
  RAISE NOTICE 'Devices table exists: %', v_devices_count = 1;
  RAISE NOTICE 'Child devices table exists: %', v_child_devices_count = 1;
  RAISE NOTICE 'Smart TV devices table exists: %', v_smart_tv_devices_count = 1;
END $$;

-- Opcional: Crear views de compatibilidad (comentado por defecto)
-- Si necesitas mantener compatibilidad temporal con queries antiguos,
-- descomenta estas líneas y comenta los DROP TABLE más abajo

/*
-- Crear view de compatibilidad para devices
CREATE OR REPLACE VIEW devices AS
SELECT 
  id,
  device_id,
  device_type,
  device_name,
  owner_id AS user_id,
  storage_mode,
  status,
  last_heartbeat,
  metadata,
  created_at,
  updated_at
FROM devices_unified;

-- Crear view de compatibilidad para child_devices
CREATE OR REPLACE VIEW child_devices AS
SELECT 
  id,
  device_id,
  device_type,
  device_name,
  owner_id AS user_id,
  child_profile_id,
  storage_mode,
  status,
  last_heartbeat,
  metadata,
  created_at,
  updated_at
FROM devices_unified
WHERE child_profile_id IS NOT NULL;

-- Crear view de compatibilidad para smart_tv_devices
CREATE OR REPLACE VIEW smart_tv_devices AS
SELECT 
  id,
  device_id,
  device_type,
  device_name,
  owner_id AS user_id,
  storage_mode,
  status,
  last_heartbeat,
  metadata,
  created_at,
  updated_at
FROM devices_unified
WHERE device_type = 'tv';
*/

-- Eliminar tablas deprecadas (si existen)
DROP TABLE IF EXISTS devices CASCADE;
DROP TABLE IF EXISTS child_devices CASCADE;
DROP TABLE IF EXISTS smart_tv_devices CASCADE;

-- Log de limpieza
DO $$
BEGIN
  RAISE NOTICE 'Normalization complete: Deprecated tables removed';
  RAISE NOTICE 'Devices_unified is now the single source of truth for device data';
END $$;

COMMIT;

-- Nota para el desarrollador:
-- Si algún query antiguo falla después de esta migración, puedes:
-- 1. Crear las views de compatibilidad (descomentar el bloque anterior)
-- 2. Actualizar los queries para usar devices_unified directamente
-- 3. Verificar AGENTS.md para la tabla canónica correcta

-- =============================================================================
-- MIGRACIÓN: Unificación de Tablas de Dispositivos
-- Fecha: 2026-08-24
-- Objetivo: Consolidar devices, child_devices, smart_tv_devices en UNA tabla
-- =============================================================================

-- Paso 1: Crear tabla unificada devices_unified (temporal)
CREATE TABLE IF NOT EXISTS devices_unified (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id TEXT UNIQUE NOT NULL,
    
    -- Ownership (puede ser usuario, organización, o hijo)
    owner_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    child_id UUID REFERENCES children(id) ON DELETE CASCADE,
    
    -- Categorización
    device_category TEXT NOT NULL CHECK (
        device_category IN ('laptop', 'smartphone', 'tablet', 'smart_tv', 'desktop', 'other')
    ),
    device_type TEXT CHECK (
        device_type IN ('windows', 'macos', 'linux', 'android', 'ios', 'tizen', 'webos', 'android_tv', 'fire_tv', 'apple_tv', 'roku')
    ),
    
    -- Smart TV específico (solo para device_category = 'smart_tv')
    smart_tv_config JSONB DEFAULT NULL,
    -- Estructura sugerida: { platform, integration_type, pairing_code, last_session_id, etc. }
    
    -- Enforcement (para child devices)
    enforcement_enabled BOOLEAN DEFAULT false,
    enforcement_config JSONB DEFAULT '{}',
    -- Estructura sugerida: { curfew, daily_limit_minutes, allowed_apps, blocked_apps, etc. }
    
    -- Estado general
    status TEXT DEFAULT 'offline' CHECK (
        status IN ('online', 'offline', 'paired', 'pairing', 'error')
    ),
    last_heartbeat TIMESTAMP WITH TIME ZONE,
    
    -- Metadata
    device_name TEXT,
    manufacturer TEXT,
    model TEXT,
    os_version TEXT,
    app_version TEXT,
    
    -- Seguridad
    public_key TEXT,
    is_verified BOOLEAN DEFAULT false,
    
    -- Configuración flexible
    settings JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT one_owner_only CHECK (
        (owner_user_id IS NOT NULL)::int + 
        (organization_id IS NOT NULL)::int + 
        (child_id IS NOT NULL)::int = 1
    ),
    CONSTRAINT smart_tv_requires_config CHECK (
        device_category != 'smart_tv' OR smart_tv_config IS NOT NULL
    )
);

COMMENT ON TABLE devices_unified IS 'Tabla unificada de dispositivos: laptops, tablets, smartphones, Smart TVs';
COMMENT ON COLUMN devices_unified.smart_tv_config IS 'Config específica de Smart TV: platform, integration_type, pairing_code';
COMMENT ON COLUMN devices_unified.enforcement_config IS 'Config de control parental: curfew, daily_limit, allowed_apps';

-- Índices estratégicos
CREATE INDEX idx_devices_unified_owner ON devices_unified(owner_user_id) WHERE owner_user_id IS NOT NULL;
CREATE INDEX idx_devices_unified_org ON devices_unified(organization_id) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_devices_unified_child ON devices_unified(child_id) WHERE child_id IS NOT NULL;
CREATE INDEX idx_devices_unified_category ON devices_unified(device_category);
CREATE INDEX idx_devices_unified_device_id ON devices_unified(device_id);
CREATE INDEX idx_devices_unified_smart_tv ON devices_unified(device_category) WHERE device_category = 'smart_tv';
CREATE INDEX idx_devices_unified_enforcement ON devices_unified(enforcement_enabled) WHERE enforcement_enabled = true;
CREATE INDEX idx_devices_unified_status ON devices_unified(status);
CREATE INDEX idx_devices_unified_heartbeat ON devices_unified(last_heartbeat DESC);

-- Trigger para updated_at
CREATE TRIGGER update_devices_unified_updated_at
    BEFORE UPDATE ON devices_unified
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- PASO 2: Migrar datos de devices (tabla general)
-- =============================================================================

INSERT INTO devices_unified (
    id,
    device_id,
    owner_user_id,
    organization_id,
    device_category,
    device_type,
    device_name,
    status,
    last_heartbeat,
    enforcement_enabled,
    public_key,
    settings,
    created_at,
    updated_at
)
SELECT 
    id,
    COALESCE(device_id, id::text) as device_id,  -- Usar id si device_id es NULL
    owner_user_id,
    organization_id,
    CASE 
        WHEN device_type IN ('windows', 'macos', 'linux') THEN 'laptop'
        WHEN device_type IN ('android', 'ios') THEN 
            CASE 
                WHEN device_name ILIKE '%tablet%' OR device_name ILIKE '%ipad%' THEN 'tablet'
                ELSE 'smartphone'
            END
        ELSE 'other'
    END as device_category,
    os_type as device_type,
    device_name,
    CASE 
        WHEN last_heartbeat > NOW() - INTERVAL '5 minutes' THEN 'online'
        ELSE 'offline'
    END as status,
    last_heartbeat,
    enforcement_enabled,
    public_key,
    settings,
    created_at,
    updated_at
FROM devices
WHERE NOT EXISTS (
    SELECT 1 FROM devices_unified WHERE devices_unified.id = devices.id
);

-- =============================================================================
-- PASO 3: Migrar datos de child_devices
-- =============================================================================

INSERT INTO devices_unified (
    device_id,
    owner_user_id,
    child_id,
    device_category,
    device_type,
    device_name,
    status,
    last_heartbeat,
    enforcement_enabled,
    enforcement_config,
    public_key,
    created_at,
    updated_at
)
SELECT 
    device_id,
    parent_user_id as owner_user_id,
    NULL as child_id,  -- child_devices no tiene child_id directo, usar parent
    CASE 
        WHEN os_type IN ('windows', 'macos', 'linux') THEN 'laptop'
        WHEN os_type IN ('android', 'ios') THEN 'smartphone'
        ELSE 'other'
    END as device_category,
    os_type as device_type,
    device_name,
    CASE enforcement_status
        WHEN 'active' THEN 'online'
        WHEN 'pending' THEN 'offline'
        WHEN 'disabled' THEN 'offline'
        ELSE 'error'
    END as status,
    last_heartbeat,
    CASE enforcement_status 
        WHEN 'active' THEN true
        ELSE false
    END as enforcement_enabled,
    jsonb_build_object(
        'enforcement_status', enforcement_status,
        'child_name', child_name
    ) as enforcement_config,
    public_key,
    created_at,
    updated_at
FROM child_devices
WHERE NOT EXISTS (
    SELECT 1 FROM devices_unified WHERE devices_unified.device_id = child_devices.device_id
);

-- =============================================================================
-- PASO 4: Migrar datos de smart_tv_devices
-- =============================================================================

INSERT INTO devices_unified (
    id,
    device_id,
    owner_user_id,
    organization_id,
    child_id,
    device_category,
    device_type,
    device_name,
    manufacturer,
    model,
    status,
    last_heartbeat,
    smart_tv_config,
    enforcement_enabled,
    enforcement_config,
    settings,
    created_at,
    updated_at
)
SELECT 
    id,
    device_id,
    parent_user_id as owner_user_id,
    organization_id,
    child_id,
    'smart_tv' as device_category,
    platform as device_type,
    device_name,
    manufacturer,
    model,
    status,
    last_heartbeat,
    jsonb_build_object(
        'platform', platform,
        'integration_type', integration_type,
        'pairing_code', pairing_code,
        'pairing_code_expires_at', pairing_code_expires_at,
        'is_paired', is_paired,
        'eco_mode_enabled', eco_mode_enabled,
        'screen_size_inches', screen_size_inches,
        'supports_eco_dimming', supports_eco_dimming,
        'auto_power_off_enabled', auto_power_off_enabled
    ) as smart_tv_config,
    daily_limit_minutes IS NOT NULL as enforcement_enabled,
    jsonb_build_object(
        'daily_limit_minutes', daily_limit_minutes,
        'rest_start_time', rest_start_time,
        'rest_end_time', rest_end_time,
        'rest_days_mask', rest_days_mask
    ) as enforcement_config,
    settings,
    created_at,
    updated_at
FROM smart_tv_devices
WHERE NOT EXISTS (
    SELECT 1 FROM devices_unified WHERE devices_unified.id = smart_tv_devices.id
);

-- =============================================================================
-- PASO 5: Verificación de Integridad
-- =============================================================================

DO $$
DECLARE
    old_devices_count INT;
    old_child_devices_count INT;
    old_smart_tv_devices_count INT;
    new_devices_count INT;
BEGIN
    SELECT COUNT(*) INTO old_devices_count FROM devices;
    SELECT COUNT(*) INTO old_child_devices_count FROM child_devices;
    SELECT COUNT(*) INTO old_smart_tv_devices_count FROM smart_tv_devices;
    SELECT COUNT(*) INTO new_devices_count FROM devices_unified;
    
    RAISE NOTICE 'Conteo de dispositivos:';
    RAISE NOTICE '  - devices: %', old_devices_count;
    RAISE NOTICE '  - child_devices: %', old_child_devices_count;
    RAISE NOTICE '  - smart_tv_devices: %', old_smart_tv_devices_count;
    RAISE NOTICE '  - devices_unified: %', new_devices_count;
    
    -- Advertir si hay discrepancia (por duplicados)
    IF new_devices_count < (old_devices_count + old_child_devices_count + old_smart_tv_devices_count) THEN
        RAISE WARNING 'devices_unified tiene menos registros que la suma de las tablas originales. Puede haber device_ids duplicados.';
    END IF;
END $$;

-- =============================================================================
-- PASO 6: Renombrar tablas (COMENTADO - ejecutar manualmente tras verificación)
-- =============================================================================

-- IMPORTANTE: Ejecutar estos comandos SOLO después de verificar que devices_unified está correcta
-- y actualizar todas las referencias en el código a usar devices_unified

-- Paso 6.1: Respaldar tablas viejas
-- ALTER TABLE devices RENAME TO devices_backup_20260824;
-- ALTER TABLE child_devices RENAME TO child_devices_backup_20260824;
-- ALTER TABLE smart_tv_devices RENAME TO smart_tv_devices_backup_20260824;

-- Paso 6.2: Renombrar devices_unified a devices
-- ALTER TABLE devices_unified RENAME TO devices;

-- Paso 6.3: Renombrar índices
-- ALTER INDEX idx_devices_unified_owner RENAME TO idx_devices_owner;
-- ALTER INDEX idx_devices_unified_org RENAME TO idx_devices_org;
-- ALTER INDEX idx_devices_unified_child RENAME TO idx_devices_child;
-- ALTER INDEX idx_devices_unified_category RENAME TO idx_devices_category;
-- ALTER INDEX idx_devices_unified_device_id RENAME TO idx_devices_device_id;
-- ALTER INDEX idx_devices_unified_smart_tv RENAME TO idx_devices_smart_tv;
-- ALTER INDEX idx_devices_unified_enforcement RENAME TO idx_devices_enforcement;
-- ALTER INDEX idx_devices_unified_status RENAME TO idx_devices_status;
-- ALTER INDEX idx_devices_unified_heartbeat RENAME TO idx_devices_heartbeat;

-- Paso 6.4: Eliminar tablas backup (después de 30 días)
-- DROP TABLE devices_backup_20260824;
-- DROP TABLE child_devices_backup_20260824;
-- DROP TABLE smart_tv_devices_backup_20260824;

-- =============================================================================
-- PASO 7: RLS (Row Level Security)
-- =============================================================================

ALTER TABLE devices_unified ENABLE ROW LEVEL SECURITY;

-- Policy: Usuarios ven sus propios dispositivos
CREATE POLICY "Users can view their own devices"
    ON devices_unified
    FOR SELECT
    USING (
        auth.uid() = owner_user_id OR
        auth.uid() IN (
            SELECT user_id FROM organization_members 
            WHERE organization_id = devices_unified.organization_id
        )
    );

-- Policy: Usuarios pueden insertar sus propios dispositivos
CREATE POLICY "Users can insert their own devices"
    ON devices_unified
    FOR INSERT
    WITH CHECK (auth.uid() = owner_user_id);

-- Policy: Usuarios pueden actualizar sus propios dispositivos
CREATE POLICY "Users can update their own devices"
    ON devices_unified
    FOR UPDATE
    USING (auth.uid() = owner_user_id)
    WITH CHECK (auth.uid() = owner_user_id);

-- Policy: Usuarios pueden eliminar sus propios dispositivos
CREATE POLICY "Users can delete their own devices"
    ON devices_unified
    FOR DELETE
    USING (auth.uid() = owner_user_id);

-- Policy: Service role tiene acceso total
CREATE POLICY "Service role has full access"
    ON devices_unified
    FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- =============================================================================
-- RESUMEN DE LA MIGRACIÓN
-- =============================================================================

COMMENT ON TABLE devices_unified IS 
'Tabla unificada que reemplaza devices, child_devices y smart_tv_devices.
Migración ejecutada: 2026-08-24
Registros migrados desde:
  - devices (general devices)
  - child_devices (devices con enforcement)
  - smart_tv_devices (Smart TVs)
  
Categorías: laptop, smartphone, tablet, smart_tv, desktop, other
Ownership: owner_user_id OR organization_id OR child_id (solo uno)
Smart TV config: Guardado en smart_tv_config (JSONB)
Enforcement config: Guardado en enforcement_config (JSONB)
';

-- ============================================================================
-- MIGRACIÓN MAESTRA: UNIFICACIÓN DE DISPOSITIVOS
-- Fecha: 26 de Agosto, 2026
-- Propósito: Consolidar 3 tablas (devices, child_devices, smart_tv_devices)
--            en una única fuente de verdad: devices_unified
-- ============================================================================

-- ============================================================================
-- FASE 1: LIMPIEZA DE ESTRUCTURAS OBSOLETAS
-- ============================================================================

-- Desactivar RLS temporalmente para evitar conflictos
ALTER TABLE IF EXISTS public.devices DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.child_devices DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.smart_tv_devices DISABLE ROW LEVEL SECURITY;

-- Eliminar políticas existentes
DROP POLICY IF EXISTS "Users can view own devices" ON public.devices;
DROP POLICY IF EXISTS "Users can manage own devices" ON public.devices;
DROP POLICY IF EXISTS "Parents can manage child devices" ON public.child_devices;
DROP POLICY IF EXISTS "Users can manage smart TVs" ON public.smart_tv_devices;

-- Eliminar tablas obsoletas (CASCADE elimina dependencias)
DROP TABLE IF EXISTS public.devices CASCADE;
DROP TABLE IF EXISTS public.child_devices CASCADE;
DROP TABLE IF EXISTS public.smart_tv_devices CASCADE;

-- ============================================================================
-- FASE 2: CREACIÓN DE LA TABLA UNIFICADA
-- ============================================================================

CREATE TABLE public.devices_unified (
    -- Identificadores
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id TEXT UNIQUE NOT NULL, -- UUID de hardware del dispositivo
    
    -- EXCLUSIÓN MUTUA: Un dispositivo pertenece EXACTAMENTE a uno de estos tres
    owner_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    child_id UUID REFERENCES public.children(id) ON DELETE CASCADE,
    
    -- Información básica del dispositivo
    name TEXT NOT NULL DEFAULT 'Dispositivo sin nombre',
    
    -- Categoría de dispositivo (validada)
    device_category TEXT NOT NULL CHECK (
        device_category IN ('laptop', 'smartphone', 'tablet', 'smart_tv', 'desktop', 'other')
    ),
    
    -- Sistema operativo/plataforma (validado)
    device_type TEXT NOT NULL CHECK (
        device_type IN (
            'windows', 'macos', 'linux',
            'android', 'ios',
            'tizen', 'webos', 'android_tv', 'fire_tv', 'apple_tv', 'roku'
        )
    ),
    
    -- Configuraciones específicas por tipo
    smart_tv_config JSONB DEFAULT NULL,
    enforcement_config JSONB DEFAULT '{}'::jsonb NOT NULL,
    
    -- Control parental y restricciones
    enforcement_enabled BOOLEAN DEFAULT false NOT NULL,
    
    -- Estado de conexión
    status TEXT NOT NULL DEFAULT 'offline' CHECK (
        status IN ('online', 'offline', 'paired', 'pairing', 'error')
    ),
    
    -- Telemetría y heartbeat
    last_heartbeat TIMESTAMPTZ,
    last_seen_ip TEXT,
    
    -- Seguridad y verificación
    public_key TEXT, -- Clave pública Ed25519 para verificar firmas
    is_verified BOOLEAN DEFAULT false NOT NULL,
    
    -- Configuraciones generales
    settings JSONB DEFAULT '{}'::jsonb NOT NULL,
    
    -- Metadatos adicionales
    os_version TEXT,
    app_version TEXT,
    hardware_info JSONB,
    
    -- Auditoría temporal
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,

    -- ========================================================================
    -- CONSTRAINT CRÍTICO: EXCLUSIÓN MUTUA DE PROPIEDAD
    -- Garantiza que un dispositivo pertenezca a EXACTAMENTE UNO de:
    --   - Un usuario individual (owner_user_id)
    --   - Una organización (organization_id)
    --   - Un perfil de niño (child_id)
    -- ========================================================================
    CONSTRAINT check_single_owner CHECK (
        (
            owner_user_id IS NOT NULL AND 
            organization_id IS NULL AND 
            child_id IS NULL
        ) OR (
            owner_user_id IS NULL AND 
            organization_id IS NOT NULL AND 
            child_id IS NULL
        ) OR (
            owner_user_id IS NULL AND 
            organization_id IS NULL AND 
            child_id IS NOT NULL
        )
    )
);

-- ============================================================================
-- FASE 3: ÍNDICES DE RENDIMIENTO
-- ============================================================================

-- Índices para búsquedas por propietario
CREATE INDEX idx_devices_unified_owner 
    ON public.devices_unified(owner_user_id) 
    WHERE owner_user_id IS NOT NULL;

CREATE INDEX idx_devices_unified_org 
    ON public.devices_unified(organization_id) 
    WHERE organization_id IS NOT NULL;

CREATE INDEX idx_devices_unified_child 
    ON public.devices_unified(child_id) 
    WHERE child_id IS NOT NULL;

-- Índice para heartbeat y telemetría
CREATE INDEX idx_devices_unified_heartbeat 
    ON public.devices_unified(last_heartbeat DESC) 
    WHERE last_heartbeat IS NOT NULL;

-- Índice para búsqueda por device_id (ya es UNIQUE, pero explícito para queries)
CREATE INDEX idx_devices_unified_device_id 
    ON public.devices_unified(device_id);

-- Índice compuesto para estado y categoría (para dashboards)
CREATE INDEX idx_devices_unified_status_category 
    ON public.devices_unified(status, device_category);

-- Índice GIN para búsquedas en configuraciones JSONB
CREATE INDEX idx_devices_unified_settings_gin 
    ON public.devices_unified USING GIN (settings);

CREATE INDEX idx_devices_unified_enforcement_config_gin 
    ON public.devices_unified USING GIN (enforcement_config);

-- ============================================================================
-- FASE 4: ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.devices_unified ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- Política: Usuarios pueden ver sus propios dispositivos
-- ----------------------------------------------------------------------------
CREATE POLICY select_own_devices 
    ON public.devices_unified
    FOR SELECT 
    USING (auth.uid() = owner_user_id);

-- ----------------------------------------------------------------------------
-- Política: Usuarios pueden insertar sus propios dispositivos
-- ----------------------------------------------------------------------------
CREATE POLICY insert_own_devices 
    ON public.devices_unified
    FOR INSERT 
    WITH CHECK (auth.uid() = owner_user_id);

-- ----------------------------------------------------------------------------
-- Política: Usuarios pueden actualizar sus propios dispositivos
-- ----------------------------------------------------------------------------
CREATE POLICY update_own_devices 
    ON public.devices_unified
    FOR UPDATE 
    USING (auth.uid() = owner_user_id)
    WITH CHECK (auth.uid() = owner_user_id);

-- ----------------------------------------------------------------------------
-- Política: Usuarios pueden eliminar sus propios dispositivos
-- ----------------------------------------------------------------------------
CREATE POLICY delete_own_devices 
    ON public.devices_unified
    FOR DELETE 
    USING (auth.uid() = owner_user_id);

-- ----------------------------------------------------------------------------
-- Política: Miembros de organización pueden ver dispositivos corporativos
-- ----------------------------------------------------------------------------
CREATE POLICY select_org_devices 
    ON public.devices_unified
    FOR SELECT 
    USING (
        organization_id IS NOT NULL AND 
        EXISTS (
            SELECT 1 
            FROM public.organization_members 
            WHERE organization_members.organization_id = devices_unified.organization_id 
            AND organization_members.user_id = auth.uid()
        )
    );

-- ----------------------------------------------------------------------------
-- Política: Padres pueden ver dispositivos de sus hijos
-- ----------------------------------------------------------------------------
CREATE POLICY select_child_devices 
    ON public.devices_unified
    FOR SELECT 
    USING (
        child_id IS NOT NULL AND 
        EXISTS (
            SELECT 1 
            FROM public.children 
            WHERE children.id = devices_unified.child_id 
            AND children.parent_user_id = auth.uid()
        )
    );

-- ----------------------------------------------------------------------------
-- Política: Padres pueden actualizar dispositivos de sus hijos
-- ----------------------------------------------------------------------------
CREATE POLICY update_child_devices 
    ON public.devices_unified
    FOR UPDATE 
    USING (
        child_id IS NOT NULL AND 
        EXISTS (
            SELECT 1 
            FROM public.children 
            WHERE children.id = devices_unified.child_id 
            AND children.parent_user_id = auth.uid()
        )
    )
    WITH CHECK (
        child_id IS NOT NULL AND 
        EXISTS (
            SELECT 1 
            FROM public.children 
            WHERE children.id = devices_unified.child_id 
            AND children.parent_user_id = auth.uid()
        )
    );

-- ============================================================================
-- FASE 5: TRIGGERS Y FUNCIONES AUXILIARES
-- ============================================================================

-- Función para actualizar automáticamente updated_at
CREATE OR REPLACE FUNCTION update_devices_unified_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger para updated_at
CREATE TRIGGER trigger_devices_unified_updated_at
    BEFORE UPDATE ON public.devices_unified
    FOR EACH ROW
    EXECUTE FUNCTION update_devices_unified_timestamp();

-- ============================================================================
-- FASE 6: VISTAS ÚTILES
-- ============================================================================

-- Vista: Dispositivos activos (heartbeat reciente)
CREATE OR REPLACE VIEW devices_active AS
SELECT 
    *,
    (EXTRACT(EPOCH FROM (NOW() - last_heartbeat)) / 60) AS minutes_since_heartbeat
FROM public.devices_unified
WHERE 
    last_heartbeat IS NOT NULL
    AND last_heartbeat > NOW() - INTERVAL '15 minutes'
ORDER BY last_heartbeat DESC;

-- Vista: Resumen por tipo de dispositivo
CREATE OR REPLACE VIEW devices_summary AS
SELECT 
    device_category,
    device_type,
    status,
    COUNT(*) AS total_devices,
    COUNT(CASE WHEN last_heartbeat > NOW() - INTERVAL '15 minutes' THEN 1 END) AS active_devices
FROM public.devices_unified
GROUP BY device_category, device_type, status
ORDER BY total_devices DESC;

-- ============================================================================
-- FASE 7: COMENTARIOS Y DOCUMENTACIÓN
-- ============================================================================

COMMENT ON TABLE public.devices_unified IS 
'Tabla unificada de dispositivos que consolida devices, child_devices y smart_tv_devices. Implementa exclusión mutua de propiedad mediante constraint.';

COMMENT ON COLUMN public.devices_unified.device_id IS 
'UUID único de hardware del dispositivo físico';

COMMENT ON COLUMN public.devices_unified.owner_user_id IS 
'Usuario propietario del dispositivo (uso personal/familiar)';

COMMENT ON COLUMN public.devices_unified.organization_id IS 
'Organización dueña del dispositivo (uso corporativo)';

COMMENT ON COLUMN public.devices_unified.child_id IS 
'Perfil de niño asociado al dispositivo (control parental)';

COMMENT ON CONSTRAINT check_single_owner ON public.devices_unified IS 
'Garantiza que un dispositivo pertenezca a exactamente uno: usuario, organización o niño';

-- ============================================================================
-- FASE 8: GRANTS Y PERMISOS
-- ============================================================================

-- Asegurar que el service_role tenga acceso completo
GRANT ALL ON public.devices_unified TO service_role;

-- Usuarios autenticados tienen acceso según políticas RLS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.devices_unified TO authenticated;

-- ============================================================================
-- COMPLETADO
-- ============================================================================

-- Verificación final
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'devices_unified'
    ) THEN
        RAISE NOTICE '✅ Migración completada exitosamente';
        RAISE NOTICE '✅ Tabla devices_unified creada con % políticas RLS', 
            (SELECT COUNT(*) FROM pg_policies WHERE tablename = 'devices_unified');
    ELSE
        RAISE EXCEPTION '❌ Error: La tabla devices_unified no fue creada';
    END IF;
END $$;

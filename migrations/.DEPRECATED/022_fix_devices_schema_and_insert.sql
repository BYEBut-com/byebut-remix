-- =====================================================
-- Insertar dispositivo de prueba con estructura correcta
-- =====================================================

-- Estructura de devices:
-- id: uuid (auto)
-- owner_id: uuid (NOT NULL)
-- device_id: character varying (NOT NULL) - ESTE ES REQUERIDO
-- device_name: character varying (nullable)
-- device_type: character varying (nullable)
-- last_seen_at: timestamp with time zone (nullable)
-- ip_address: inet (nullable)
-- user_agent: text (nullable)
-- registered_at: timestamp with time zone (default now())
-- is_active: boolean (default true)
-- organization_id: uuid (nullable)
-- child_id: uuid (nullable)

INSERT INTO devices (owner_id, device_id, device_name, device_type, is_active)
VALUES (
    'bffbf87a-b609-4db8-809f-71dae2761882',
    'ipad-mateo-001',
    'iPad de Mateo',
    'ios',
    true
);

-- Verificar la inserción
SELECT 
    id,
    owner_id,
    device_id,
    device_name,
    device_type,
    is_active,
    registered_at
FROM devices 
WHERE owner_id = 'bffbf87a-b609-4db8-809f-71dae2761882';
